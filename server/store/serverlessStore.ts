import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AgentId,
  AgentLogRecord,
  AgentProfile,
  CompanyStats,
  DocumentPreview,
  OutputFormat,
  ReferenceRecord,
  TaskDetailPayload,
  TaskDocumentRecord,
  TaskRecord,
  TaskRevisionRecord,
  TaskStatus,
} from '../../src/types/company.js';
import {
  INITIAL_AGENTS,
  type CreateTaskInput,
  type DataStore,
  type PersistenceMode,
  type StoredTask,
  type StoredUser,
} from './types.js';

interface EphemeralState {
  users: StoredUser[];
  tasks: StoredTask[];
  logs: AgentLogRecord[];
  references: ReferenceRecord[];
  revisions: TaskRevisionRecord[];
  documents: Array<TaskDocumentRecord & { file_path: string }>;
  agents: AgentProfile[];
  logSeq: number;
  revSeq: number;
}

const STATE_DIR = path.join(os.tmpdir(), 'azriel-startup-tmp');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const MAX_EPHEMERAL_TASKS = 50;

function createInitialState(): EphemeralState {
  const now = new Date().toISOString();
  return {
    users: [],
    tasks: [],
    logs: [],
    references: [],
    revisions: [],
    documents: [],
    agents: INITIAL_AGENTS.map((a) => ({
      agent_id: a.agent_id,
      name: a.name,
      role: a.role,
      description: a.description,
      room: a.room,
      roomLabel: a.room_label,
      status: 'idle',
      activity: a.activity,
      current_task_id: null,
      current_task_title: null,
      progress: 0,
      screenText: 'Standby',
      updated_at: now,
    })),
    logSeq: 1,
    revSeq: 1,
  };
}

/**
 * Modular temporary storage adapter (memory + os.tmpdir()).
 * Prepared so a permanent database & object storage adapter can replace it later
 * through DataStore without changing routes or AI agent modules.
 */
export class ServerlessTmpStore implements DataStore {
  public readonly mode: PersistenceMode;
  private memoryState: EphemeralState | null = null;
  private documentBuffers = new Map<string, Buffer>();

  constructor(mode: PersistenceMode = 'serverless-ephemeral') {
    this.mode = mode;
  }

  private loadState(): EphemeralState {
    if (this.memoryState) {
      return this.memoryState;
    }

    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      if (fs.existsSync(STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as EphemeralState;
        this.memoryState = parsed;
        return parsed;
      }
    } catch {
      // Fall back to fresh in-memory state if /tmp is unavailable
    }

    const initial = createInitialState();
    this.memoryState = initial;
    this.persistBestEffort(initial);
    return initial;
  }

  private persistBestEffort(state: EphemeralState): void {
    // Keep ephemeral footprint bounded
    if (state.tasks.length > MAX_EPHEMERAL_TASKS) {
      const keepIds = new Set(state.tasks.slice(0, MAX_EPHEMERAL_TASKS).map((t) => t.id));
      state.tasks = state.tasks.slice(0, MAX_EPHEMERAL_TASKS);
      state.logs = state.logs.filter((l) => keepIds.has(l.task_id));
      state.references = state.references.filter((r) => keepIds.has(r.task_id));
      state.revisions = state.revisions.filter((rv) => keepIds.has(rv.task_id));
      state.documents = state.documents.filter((d) => {
        const keep = keepIds.has(d.task_id);
        if (!keep) this.documentBuffers.delete(d.id);
        return keep;
      });
    }

    this.memoryState = state;
    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(state));
    } catch {
      // Best-effort tmp persistence; memory cache remains active
    }
  }

  async createUser(user: StoredUser): Promise<void> {
    const state = this.loadState();
    if (!state.users.some((u) => u.id === user.id)) {
      state.users.push(user);
      if (state.users.length > 200) {
        state.users = state.users.slice(-200);
      }
      this.persistBestEffort(state);
    }
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    return this.loadState().users.find((u) => u.id === id) ?? null;
  }

  async createTask(input: CreateTaskInput): Promise<void> {
    const state = this.loadState();
    state.tasks.unshift({
      ...input,
      status: 'pending',
      current_agent: null,
      progress: 0,
      error_message: null,
      started_at: null,
      completed_at: null,
      pipeline_state_json: null,
    });
    this.persistBestEffort(state);
  }

  async restoreTaskSnapshot(snapshot: {
    task: StoredTask;
    logs: AgentLogRecord[];
    references: ReferenceRecord[];
    revisions: TaskRevisionRecord[];
  }): Promise<void> {
    const state = this.loadState();
    if (state.tasks.some((t) => t.id === snapshot.task.id)) {
      return;
    }
    state.tasks.unshift(snapshot.task);
    for (const log of snapshot.logs) {
      state.logs.push({ ...log, id: state.logSeq++ });
    }
    for (const ref of snapshot.references) {
      state.references.push(ref);
    }
    for (const rev of snapshot.revisions) {
      state.revisions.push({ ...rev, id: state.revSeq++ });
    }
    this.persistBestEffort(state);
  }

  async getTaskById(taskId: string, userId: string): Promise<StoredTask | null> {
    return (
      this.loadState().tasks.find((t) => t.id === taskId && t.user_id === userId) ?? null
    );
  }

  async getUserTasks(userId: string): Promise<TaskRecord[]> {
    return this.loadState()
      .tasks.filter((t) => t.user_id === userId)
      .slice(0, MAX_EPHEMERAL_TASKS);
  }

  async getUserStats(userId: string): Promise<CompanyStats> {
    const tasks = await this.getUserTasks(userId);
    const runningSet = new Set([
      'pending',
      'assigned',
      'analyzing',
      'researching',
      'processing',
      'document_creation',
      'quality_check',
      'revision',
    ]);
    return {
      totalTasks: tasks.length,
      runningTasks: tasks.filter((t) => runningSet.has(t.status)).length,
      completedTasks: tasks.filter((t) => t.status === 'completed').length,
      failedTasks: tasks.filter((t) => t.status === 'failed').length,
    };
  }

  async updateTaskState(
    taskId: string,
    status: TaskStatus,
    currentAgent: AgentId | null,
    progress: number,
    extra?: {
      startedAt?: string;
      completedAt?: string;
      errorMessage?: string | null;
      pipelineStateJson?: string | null;
    },
  ): Promise<void> {
    const state = this.loadState();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.status = status;
    task.current_agent = currentAgent;
    task.progress = progress;
    if (extra?.startedAt !== undefined) task.started_at = extra.startedAt;
    if (extra?.completedAt !== undefined) task.completed_at = extra.completedAt;
    if (extra?.errorMessage !== undefined) task.error_message = extra.errorMessage;
    if (extra?.pipelineStateJson !== undefined) task.pipeline_state_json = extra.pipelineStateJson;
    this.persistBestEffort(state);
  }

  async appendLog(entry: {
    task_id: string;
    agent_id: AgentId | 'system';
    agent_name: string;
    stage: TaskStatus;
    message: string;
    level?: 'info' | 'success' | 'warning' | 'error';
  }): Promise<AgentLogRecord> {
    const state = this.loadState();
    const log: AgentLogRecord = {
      id: state.logSeq++,
      task_id: entry.task_id,
      agent_id: entry.agent_id,
      agent_name: entry.agent_name,
      stage: entry.stage,
      message: entry.message,
      level: entry.level ?? 'info',
      created_at: new Date().toISOString(),
    };
    state.logs.push(log);
    this.persistBestEffort(state);
    return log;
  }

  async insertReference(
    ref: Omit<ReferenceRecord, 'created_at'> & { created_at: string },
  ): Promise<void> {
    const state = this.loadState();
    state.references.push(ref);
    this.persistBestEffort(state);
  }

  async insertRevision(rev: {
    task_id: string;
    revision_number: number;
    requested_by: AgentId;
    issues: string[];
    notes: string;
    status: string;
    created_at: string;
  }): Promise<void> {
    const state = this.loadState();
    state.revisions.push({
      id: state.revSeq++,
      task_id: rev.task_id,
      revision_number: rev.revision_number,
      requested_by: rev.requested_by,
      issues: rev.issues,
      notes: rev.notes,
      status: rev.status,
      created_at: rev.created_at,
    });
    this.persistBestEffort(state);
  }

  async saveDocument(params: {
    id: string;
    task_id: string;
    user_id: string;
    filename: string;
    format: OutputFormat;
    mime_type: string;
    buffer: Buffer;
    preview: DocumentPreview;
    version: number;
  }): Promise<TaskDocumentRecord> {
    this.documentBuffers.set(params.id, params.buffer);

    let filePath = '';
    try {
      const docsRoot = path.join(STATE_DIR, 'docs', params.user_id, params.task_id);
      fs.mkdirSync(docsRoot, { recursive: true });
      const resolved = path.resolve(docsRoot, path.basename(params.filename));
      if (!resolved.startsWith(docsRoot + path.sep)) {
        throw new Error('Invalid document path.');
      }
      fs.writeFileSync(resolved, params.buffer);
      filePath = resolved;
    } catch {
      // In-memory buffer still serves immediate download if /tmp write fails
    }

    const record: TaskDocumentRecord & { file_path: string } = {
      id: params.id,
      task_id: params.task_id,
      user_id: params.user_id,
      filename: params.filename,
      format: params.format,
      file_path: filePath,
      mime_type: params.mime_type,
      size_bytes: params.buffer.byteLength,
      preview: params.preview,
      version: params.version,
      created_at: new Date().toISOString(),
    };

    const state = this.loadState();
    state.documents.unshift(record);
    this.persistBestEffort(state);
    const { file_path: _omit, ...pub } = record;
    return pub;
  }

  async getDocumentForDownload(
    docId: string,
    taskId: string,
    userId: string,
  ): Promise<{ filename: string; mimeType: string; buffer: Buffer } | null> {
    const doc = this.loadState().documents.find(
      (d) => d.id === docId && d.task_id === taskId && d.user_id === userId,
    );
    if (!doc) return null;

    const cachedBuffer = this.documentBuffers.get(doc.id);
    if (cachedBuffer) {
      return {
        filename: path.basename(doc.filename),
        mimeType: doc.mime_type,
        buffer: cachedBuffer,
      };
    }

    if (doc.file_path) {
      const resolved = path.resolve(doc.file_path);
      const root = path.join(STATE_DIR, 'docs');
      if (resolved.startsWith(root + path.sep) && fs.existsSync(resolved)) {
        return {
          filename: path.basename(doc.filename),
          mimeType: doc.mime_type,
          buffer: fs.readFileSync(resolved),
        };
      }
    }
    return null;
  }

  async getTaskDetailForUser(taskId: string, userId: string): Promise<TaskDetailPayload | null> {
    const state = this.loadState();
    const task = state.tasks.find((t) => t.id === taskId && t.user_id === userId);
    if (!task) return null;
    return {
      task,
      logs: state.logs.filter((l) => l.task_id === taskId),
      references: state.references.filter((r) => r.task_id === taskId),
      documents: state.documents
        .filter((d) => d.task_id === taskId && d.user_id === userId)
        .map(({ file_path: _omit, ...pub }) => pub),
      revisions: state.revisions.filter((rv) => rv.task_id === taskId),
    };
  }

  async getAgents(): Promise<AgentProfile[]> {
    return this.loadState().agents;
  }

  async updateAgentStatus(
    agentId: AgentId,
    patch: Partial<{
      status: AgentProfile['status'];
      activity: string;
      current_task_id: string | null;
      progress: number;
      screen_text: string;
    }>,
  ): Promise<void> {
    const state = this.loadState();
    const ag = state.agents.find((a) => a.agent_id === agentId);
    if (!ag) return;
    if (patch.status !== undefined) ag.status = patch.status;
    if (patch.activity !== undefined) ag.activity = patch.activity;
    if (patch.current_task_id !== undefined) ag.current_task_id = patch.current_task_id;
    if (patch.progress !== undefined) ag.progress = patch.progress;
    if (patch.screen_text !== undefined) ag.screenText = patch.screen_text;
    ag.updated_at = new Date().toISOString();
    this.persistBestEffort(state);
  }

  async resetAllAgentsIdle(): Promise<void> {
    const state = this.loadState();
    const ts = new Date().toISOString();
    for (const base of INITIAL_AGENTS) {
      const ag = state.agents.find((a) => a.agent_id === base.agent_id);
      if (ag) {
        ag.status = 'idle';
        ag.activity = base.activity;
        ag.current_task_id = null;
        ag.progress = 0;
        ag.screenText = 'Standby';
        ag.updated_at = ts;
      }
    }
    this.persistBestEffort(state);
  }
}

import type {
  AgentId,
  AgentLogRecord,
  AgentProfile,
  CitationStyle,
  CompanyStats,
  DocumentPreview,
  JobType,
  OutputFormat,
  ReferenceRecord,
  TaskDetailPayload,
  TaskDocumentRecord,
  TaskRecord,
  TaskRevisionRecord,
  TaskStatus,
} from '../../src/types/company.js';

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: 'guest';
  created_at: string;
}

export interface StoredTask extends TaskRecord {
  template_text: string | null;
  reference_text: string | null;
  pipeline_state_json?: string | null;
}

export interface CreateTaskInput {
  id: string;
  user_id: string;
  title: string;
  job_type: JobType;
  description: string;
  instructions: string;
  output_format: OutputFormat;
  citation_style: CitationStyle;
  template_filename: string | null;
  template_text: string | null;
  reference_filename: string | null;
  reference_text: string | null;
  created_at: string;
}

export type PersistenceMode = 'memory-ephemeral' | 'serverless-ephemeral';

export interface DataStore {
  mode: PersistenceMode;
  createUser(user: StoredUser): Promise<void>;
  findUserById(id: string): Promise<StoredUser | null>;

  createTask(input: CreateTaskInput): Promise<void>;
  restoreTaskSnapshot(snapshot: {
    task: StoredTask;
    logs: AgentLogRecord[];
    references: ReferenceRecord[];
    revisions: TaskRevisionRecord[];
  }): Promise<void>;
  getTaskById(taskId: string, userId: string): Promise<StoredTask | null>;
  getUserTasks(userId: string): Promise<TaskRecord[]>;
  getUserStats(userId: string): Promise<CompanyStats>;
  updateTaskState(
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
  ): Promise<void>;

  appendLog(entry: {
    task_id: string;
    agent_id: AgentId | 'system';
    agent_name: string;
    stage: TaskStatus;
    message: string;
    level?: 'info' | 'success' | 'warning' | 'error';
  }): Promise<AgentLogRecord>;

  insertReference(ref: Omit<ReferenceRecord, 'created_at'> & { created_at: string }): Promise<void>;

  insertRevision(rev: {
    task_id: string;
    revision_number: number;
    requested_by: AgentId;
    issues: string[];
    notes: string;
    status: string;
    created_at: string;
  }): Promise<void>;

  saveDocument(params: {
    id: string;
    task_id: string;
    user_id: string;
    filename: string;
    format: OutputFormat;
    mime_type: string;
    buffer: Buffer;
    preview: DocumentPreview;
    version: number;
  }): Promise<TaskDocumentRecord>;

  getDocumentForDownload(
    docId: string,
    taskId: string,
    userId: string,
  ): Promise<{ filename: string; mimeType: string; buffer: Buffer } | null>;

  getTaskDetailForUser(taskId: string, userId: string): Promise<TaskDetailPayload | null>;

  getAgents(): Promise<AgentProfile[]>;
  updateAgentStatus(
    agentId: AgentId,
    patch: Partial<{
      status: AgentProfile['status'];
      activity: string;
      current_task_id: string | null;
      progress: number;
      screen_text: string;
    }>,
  ): Promise<void>;
  resetAllAgentsIdle(): Promise<void>;
}

export const INITIAL_AGENTS: Array<{
  agent_id: AgentId;
  name: string;
  role: string;
  description: string;
  room: AgentProfile['room'];
  room_label: string;
  activity: string;
}> = [
  {
    agent_id: 'azril_al',
    name: 'AZRIL AL',
    role: 'Administrator Agent',
    description:
      'Menerima tugas pengguna, membaca template, menganalisis instruksi, mengidentifikasi format output, dan menyusun brief terstruktur untuk tim riset.',
    room: 'admin',
    room_label: 'Administration Room',
    activity: 'Menunggu instruksi tugas baru di ruang administrasi.',
  },
  {
    agent_id: 'mansuer',
    name: 'MANSUER',
    role: 'Research & Processing Agent',
    description:
      'Menganalisis masalah secara mendalam via Gemini AI, mengolah referensi pengguna, menyusun data komparatif, dan menyiapkan draf materi.',
    room: 'research',
    room_label: 'Research Room',
    activity: 'Siap melakukan riset terstruktur dan analisis data.',
  },
  {
    agent_id: 'andik',
    name: 'ANDIK',
    role: 'Document Production Agent',
    description:
      'Menyusun struktur dokumen profesional, mengatur tata letak, tabel, daftar isi, dan menghasilkan file DOCX, PDF, PPTX, XLSX, atau TXT.',
    room: 'production',
    room_label: 'Document Production Room',
    activity: 'Menyiapkan perangkat tata letak dan produksi dokumen.',
  },
  {
    agent_id: 'azril_muz',
    name: 'AZRIL MUZ',
    role: 'Quality Control Agent',
    description:
      'Memeriksa kelengkapan struktur, tata bahasa, konsistensi format sitasi, kesesuaian instruksi, dan menyetujui dokumen final.',
    room: 'qc',
    room_label: 'Quality Control Room',
    activity: 'Siap melakukan pemeriksaan kualitas dokumen akhir.',
  },
];

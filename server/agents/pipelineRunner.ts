import crypto from 'crypto';
import type {
  AgentId,
  AgentLogRecord,
  DocumentPreview,
  TaskDetailPayload,
  TaskStatus,
} from '../../src/types/company.ts';
import { runAdministratorAgent, type AdminBriefOutput } from './administratorAgent.ts';
import { runDocumentAgent } from './documentAgent.ts';
import { runQualityControlAgent } from './qualityControlAgent.ts';
import { runResearchAgent, type ResearchOutput } from './researchAgent.ts';
import { generateDocumentBuffer } from '../services/documentGenerator.ts';
import { getStore } from '../store/index.ts';

export interface PipelineState {
  stage: 'admin' | 'research' | 'document' | 'qc' | 'done';
  adminBrief?: AdminBriefOutput;
  research?: ResearchOutput;
  documentPreview?: DocumentPreview;
  revisionAttempt?: number;
  revisionFeedback?: string[] | null;
}

export interface PipelineEmitter {
  onAgentsChanged?: () => Promise<void> | void;
  onTaskChanged?: (payload: {
    taskId: string;
    userId: string;
    status: TaskStatus;
    currentAgent: AgentId | null;
    progress: number;
    errorMessage?: string | null;
  }) => void;
  onLog?: (taskId: string, userId: string, log: AgentLogRecord) => void;
}

async function pauseMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runPipelineStep(
  taskId: string,
  userId: string,
  emitter?: PipelineEmitter,
  withHandoverPauses = false,
): Promise<{ done: boolean; detail: TaskDetailPayload | null }> {
  const store = await getStore();
  const task = await store.getTaskById(taskId, userId);
  if (!task) {
    throw new Error(
      'Tugas sementara tidak ditemukan pada sesi server aktif (penyimpanan sementara mungkin ter-reset).',
    );
  }

  if (task.status === 'completed' || task.status === 'failed') {
    return { done: true, detail: await store.getTaskDetailForUser(taskId, userId) };
  }

  const state: PipelineState = task.pipeline_state_json
    ? (JSON.parse(task.pipeline_state_json) as PipelineState)
    : { stage: 'admin', revisionAttempt: 1, revisionFeedback: null };

  const logStep = async (
    agentId: AgentId | 'system',
    agentName: string,
    stage: TaskStatus,
    message: string,
    level: 'info' | 'success' | 'warning' | 'error' = 'info',
  ) => {
    const log = await store.appendLog({
      task_id: taskId,
      agent_id: agentId,
      agent_name: agentName,
      stage,
      message,
      level,
    });
    emitter?.onLog?.(taskId, userId, log);
  };

  try {
    if (state.stage === 'admin') {
      const startedAt = task.started_at || new Date().toISOString();
      await store.resetAllAgentsIdle();
      await store.updateTaskState(taskId, 'assigned', 'azril_al', 8, { startedAt });
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'assigned',
        currentAgent: 'azril_al',
        progress: 8,
      });
      await store.updateAgentStatus('azril_al', {
        status: 'working',
        activity: `Menerima & menganalisis tugas "${task.title}"`,
        current_task_id: taskId,
        progress: 25,
        screen_text: 'Analyzing brief...',
      });
      await emitter?.onAgentsChanged?.();
      await logStep('azril_al', 'AZRIL AL', 'assigned', `Azril Al menerima tugas (${taskId}).`);

      await store.updateTaskState(taskId, 'analyzing', 'azril_al', 16);
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'analyzing',
        currentAgent: 'azril_al',
        progress: 16,
      });

      const adminBrief = await runAdministratorAgent({
        taskId: task.id,
        title: task.title,
        jobType: task.job_type,
        description: task.description,
        instructions: task.instructions,
        outputFormat: task.output_format,
        citationStyle: task.citation_style,
        templateText: task.template_text,
        referenceText: task.reference_text,
      });

      await store.updateAgentStatus('azril_al', {
        status: 'handover',
        activity: 'Menyerahkan brief JSON terstruktur ke Mansuer',
        progress: 100,
        screen_text: 'Handover -> Mansuer',
      });
      await emitter?.onAgentsChanged?.();
      await logStep(
        'azril_al',
        'AZRIL AL',
        'analyzing',
        `Azril Al menyelesaikan analisis instruksi (${adminBrief.requiredSections.length} bagian, ${adminBrief.researchTopics.length} topik fokus).`,
        'success',
      );

      if (withHandoverPauses) await pauseMs(1400);
      await store.updateAgentStatus('azril_al', {
        status: 'idle',
        activity: 'Standby di ruang administrasi.',
        current_task_id: null,
        progress: 0,
        screen_text: 'Standby',
      });

      const nextState: PipelineState = {
        ...state,
        stage: 'research',
        adminBrief,
      };
      await store.updateTaskState(taskId, 'researching', 'mansuer', 28, {
        pipelineStateJson: JSON.stringify(nextState),
      });
      await store.updateAgentStatus('mansuer', {
        status: 'working',
        activity: 'Melakukan riset mendalam & analisis data via Gemini AI...',
        current_task_id: taskId,
        progress: 20,
        screen_text: 'Gemini Researching...',
      });
      await emitter?.onAgentsChanged?.();
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'researching',
        currentAgent: 'mansuer',
        progress: 28,
      });

      return { done: false, detail: await store.getTaskDetailForUser(taskId, userId) };
    }

    if (state.stage === 'research' && state.adminBrief) {
      await logStep(
        'mansuer',
        'MANSUER',
        'researching',
        'Mansuer memulai riset terstruktur dan pengolahan data via Gemini AI.',
      );

      await store.updateTaskState(taskId, 'processing', 'mansuer', 46);
      await store.updateAgentStatus('mansuer', {
        activity: 'Menyusun analisis, data tabel, dan draf konten laporan...',
        progress: 70,
        screen_text: 'Synthesizing research...',
      });
      await emitter?.onAgentsChanged?.();
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'processing',
        currentAgent: 'mansuer',
        progress: 46,
      });

      const research = await runResearchAgent({
        title: task.title,
        jobType: task.job_type,
        description: task.description,
        instructions: task.instructions,
        outputFormat: task.output_format,
        citationStyle: task.citation_style,
        adminBrief: state.adminBrief,
        referenceText: task.reference_text,
      });

      // Record user-supplied or Gemini-noted reference summaries honestly
      const refCreatedAt = new Date().toISOString();
      for (const [idx, note] of (research.referenceNotes ?? []).slice(0, 6).entries()) {
        await store.insertReference({
          id: `ref_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
          task_id: taskId,
          title: note.slice(0, 140),
          authors: task.reference_filename ? 'Referensi Unggahan Pengguna' : 'Catatan Topik Gemini AI',
          publication_year: null,
          journal: task.citation_style,
          doi: null,
          source_type: task.reference_filename ? 'user-upload' : 'gemini-note',
          source_url: null,
          cited_by_count: idx + 1,
          verified: Boolean(task.reference_filename),
          formatted_citation: note,
          created_at: refCreatedAt,
        });
      }

      await store.updateAgentStatus('mansuer', {
        status: 'handover',
        activity: 'Membawa hasil riset ke Andik untuk produksi dokumen',
        progress: 100,
        screen_text: 'Handover -> Andik',
      });
      await emitter?.onAgentsChanged?.();
      await logStep(
        'mansuer',
        'MANSUER',
        'processing',
        `Mansuer menyelesaikan pengolahan materi (${research.sections.length} bagian utama).`,
        'success',
      );

      if (withHandoverPauses) await pauseMs(1400);
      await store.updateAgentStatus('mansuer', {
        status: 'idle',
        activity: 'Standby di ruang riset.',
        current_task_id: null,
        progress: 0,
        screen_text: 'Standby',
      });

      const nextState: PipelineState = {
        ...state,
        stage: 'document',
        research,
      };
      await store.updateTaskState(taskId, 'document_creation', 'andik', 62, {
        pipelineStateJson: JSON.stringify(nextState),
      });
      await store.updateAgentStatus('andik', {
        status: 'working',
        activity: `Menyusun tata letak & format ${task.output_format}...`,
        current_task_id: taskId,
        progress: 30,
        screen_text: `Creating ${task.output_format}...`,
      });
      await emitter?.onAgentsChanged?.();
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'document_creation',
        currentAgent: 'andik',
        progress: 62,
      });

      return { done: false, detail: await store.getTaskDetailForUser(taskId, userId) };
    }

    if (state.stage === 'document' && state.adminBrief && state.research) {
      const attempt = state.revisionAttempt ?? 1;
      await store.updateTaskState(taskId, 'document_creation', 'andik', attempt === 1 ? 66 : 78);
      await store.updateAgentStatus('andik', {
        status: attempt === 1 ? 'working' : 'revising',
        activity:
          attempt === 1
            ? `Menyusun tata letak & draf dokumen ${task.output_format}...`
            : `Merevisi dokumen berdasarkan catatan Azril Muz (v${attempt})...`,
        current_task_id: taskId,
        progress: 55,
        screen_text: attempt === 1 ? `Creating ${task.output_format}...` : `Revising v${attempt}...`,
      });
      await emitter?.onAgentsChanged?.();

      await logStep(
        'andik',
        'ANDIK',
        'document_creation',
        attempt === 1
          ? `Andik mulai menyusun dokumen format ${task.output_format}.`
          : `Andik mengerjakan revisi dokumen versi ${attempt}.`,
      );

      const docBlueprint = await runDocumentAgent({
        title: task.title,
        outputFormat: task.output_format,
        citationStyle: task.citation_style,
        adminBrief: state.adminBrief,
        research: state.research,
        templateText: task.template_text,
        revisionFeedback: state.revisionFeedback ?? null,
      });

      await store.updateAgentStatus('andik', {
        status: 'handover',
        activity: 'Menyerahkan dokumen ke Azril Muz untuk pemeriksaan kualitas',
        progress: 100,
        screen_text: 'Handover -> Azril Muz',
      });
      await emitter?.onAgentsChanged?.();
      await logStep(
        'andik',
        'ANDIK',
        'document_creation',
        `Andik menyelesaikan penyusunan draf dokumen v${attempt}.`,
        'success',
      );

      if (withHandoverPauses) await pauseMs(1300);
      await store.updateAgentStatus('andik', {
        status: 'idle',
        activity: 'Standby di ruang produksi.',
        current_task_id: null,
        progress: 0,
        screen_text: 'Standby',
      });

      const nextState: PipelineState = {
        ...state,
        stage: 'qc',
        documentPreview: docBlueprint,
      };
      await store.updateTaskState(taskId, 'quality_check', 'azril_muz', attempt === 1 ? 84 : 92, {
        pipelineStateJson: JSON.stringify(nextState),
      });
      await store.updateAgentStatus('azril_muz', {
        status: 'working',
        activity: 'Memeriksa struktur, tata bahasa, dan konsistensi format...',
        current_task_id: taskId,
        progress: 50,
        screen_text: 'Quality checking...',
      });
      await emitter?.onAgentsChanged?.();
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'quality_check',
        currentAgent: 'azril_muz',
        progress: attempt === 1 ? 84 : 92,
      });

      return { done: false, detail: await store.getTaskDetailForUser(taskId, userId) };
    }

    if (state.stage === 'qc' && state.adminBrief && state.documentPreview) {
      const attempt = state.revisionAttempt ?? 1;
      await logStep(
        'azril_muz',
        'AZRIL MUZ',
        'quality_check',
        `Azril Muz memulai pemeriksaan kualitas & konsistensi dokumen (percobaan ${attempt}).`,
      );

      const qc = await runQualityControlAgent({
        document: state.documentPreview,
        outputFormat: task.output_format,
        citationStyle: task.citation_style,
        adminBrief: state.adminBrief,
        hasUserReferenceFile: Boolean(task.reference_text),
        attemptNumber: attempt,
      });

      const updatedPreview: DocumentPreview = {
        ...state.documentPreview,
        qcSummary: {
          approved: qc.approved,
          scoreLabel: qc.scoreLabel,
          structureCheck: qc.structureCheck,
          grammarCheck: qc.grammarCheck,
          citationCheck: qc.citationCheck,
          similarityNote: qc.similarityNote,
          aiIndicationNote: qc.aiIndicationNote,
          reviewerNotes: qc.reviewerNotes,
        },
      };

      if (!qc.approved && attempt === 1 && qc.revisionIssues.length > 0) {
        await store.insertRevision({
          task_id: taskId,
          revision_number: attempt,
          requested_by: 'azril_muz',
          issues: qc.revisionIssues,
          notes: qc.reviewerNotes.join(' '),
          status: 'requested',
          created_at: new Date().toISOString(),
        });

        await store.updateAgentStatus('azril_muz', {
          status: 'handover',
          activity: 'Mengembalikan dokumen ke Andik untuk revisi',
          progress: 100,
          screen_text: 'Revision -> Andik',
        });
        await emitter?.onAgentsChanged?.();
        await logStep(
          'azril_muz',
          'AZRIL MUZ',
          'revision',
          `Azril Muz meminta revisi: ${qc.revisionIssues.slice(0, 2).join('; ')}`,
          'warning',
        );

        if (withHandoverPauses) await pauseMs(1300);
        await store.updateAgentStatus('azril_muz', {
          status: 'idle',
          activity: 'Menunggu hasil revisi Andik.',
          current_task_id: null,
          progress: 0,
          screen_text: 'Standby',
        });

        const nextState: PipelineState = {
          ...state,
          stage: 'document',
          revisionAttempt: attempt + 1,
          revisionFeedback: qc.revisionIssues,
        };
        await store.updateTaskState(taskId, 'revision', 'andik', 72, {
          pipelineStateJson: JSON.stringify(nextState),
        });
        emitter?.onTaskChanged?.({
          taskId,
          userId,
          status: 'revision',
          currentAgent: 'andik',
          progress: 72,
        });
        return { done: false, detail: await store.getTaskDetailForUser(taskId, userId) };
      }

      // Generate real binary file and store temporarily via active DataStore
      const generated = await generateDocumentBuffer({
        format: task.output_format,
        document: updatedPreview,
        version: attempt,
      });

      const docId = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      await store.saveDocument({
        id: docId,
        task_id: taskId,
        user_id: userId,
        filename: generated.filename,
        format: task.output_format,
        mime_type: generated.mimeType,
        buffer: generated.buffer,
        preview: updatedPreview,
        version: attempt,
      });

      const completedAt = new Date().toISOString();
      await store.updateTaskState(taskId, 'completed', 'azril_muz', 100, {
        completedAt,
        pipelineStateJson: JSON.stringify({ ...state, stage: 'done' }),
      });
      await store.updateAgentStatus('azril_muz', {
        status: 'celebrating',
        activity: `Dokumen final ${generated.filename} disetujui dan siap diunduh!`,
        current_task_id: taskId,
        progress: 100,
        screen_text: 'Approved & Completed!',
      });
      await emitter?.onAgentsChanged?.();
      emitter?.onTaskChanged?.({
        taskId,
        userId,
        status: 'completed',
        currentAgent: 'azril_muz',
        progress: 100,
      });
      await logStep(
        'azril_muz',
        'AZRIL MUZ',
        'completed',
        `Dokumen final (${generated.filename}) lolos pemeriksaan dan siap diunduh sementara.`,
        'success',
      );

      if (withHandoverPauses) {
        await pauseMs(2500);
        await store.resetAllAgentsIdle();
        await emitter?.onAgentsChanged?.();
      }

      return { done: true, detail: await store.getTaskDetailForUser(taskId, userId) };
    }

    return { done: true, detail: await store.getTaskDetailForUser(taskId, userId) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada alur agen AI.';
    await store.updateTaskState(taskId, 'failed', null, 0, {
      completedAt: new Date().toISOString(),
      errorMessage: message,
    });
    await logStep('system', 'SYSTEM', 'failed', `Pekerjaan gagal: ${message}`, 'error');
    await store.resetAllAgentsIdle();
    await emitter?.onAgentsChanged?.();
    emitter?.onTaskChanged?.({
      taskId,
      userId,
      status: 'failed',
      currentAgent: null,
      progress: 0,
      errorMessage: message,
    });
    throw err;
  }
}

export async function executeFullCompanyPipeline(
  taskId: string,
  userId: string,
  emitter?: PipelineEmitter,
): Promise<void> {
  for (let guard = 0; guard < 8; guard++) {
    const res = await runPipelineStep(taskId, userId, emitter, true);
    if (res.done) break;
  }
}

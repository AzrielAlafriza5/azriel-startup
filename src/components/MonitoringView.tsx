import React from 'react';
import { ArrowRight, CheckCircle2, Clock, FileText, X, XCircle } from 'lucide-react';
import type {
  AgentProfile,
  CompanyStats,
  TaskDetailPayload,
  TaskRecord,
} from '../types/company';

interface MonitoringViewProps {
  stats: CompanyStats;
  agents: AgentProfile[];
  tasks: TaskRecord[];
  selectedDetail: TaskDetailPayload | null;
  onSelectTask: (taskId: string) => void;
  onOpenDocument: (taskId: string) => void;
  onCreateNewTask: () => void;
  onClose: () => void;
}

const WORKFLOW_STAGES = [
  { id: 'azril_al', label: 'Azril Al', sub: 'Analisis Instruksi' },
  { id: 'mansuer', label: 'Mansuer', sub: 'Riset & Analisis' },
  { id: 'andik', label: 'Andik', sub: 'Produksi Dokumen' },
  { id: 'azril_muz', label: 'Azril Muz', sub: 'Quality Control' },
];

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  stats,
  agents,
  tasks,
  selectedDetail,
  onSelectTask,
  onOpenDocument,
  onCreateNewTask,
  onClose,
}) => {
  const formatClock = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Company Operations · Live Pipeline</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
            Dashboard Monitoring Perusahaan
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCreateNewTask}
            className="rounded-lg bg-[#A3E635] px-4 py-2 text-xs font-semibold text-[#090D14] hover:bg-[#bef264] cursor-pointer"
          >
            New Task
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman monitoring"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#182231] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-white/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Pekerjaan', value: stats.totalTasks, accent: 'text-[#F8FAFC]' },
          { label: 'Pekerjaan Berjalan', value: stats.runningTasks, accent: 'text-[#22D3EE]' },
          { label: 'Pekerjaan Selesai', value: stats.completedTasks, accent: 'text-[#A3E635]' },
          { label: 'Pekerjaan Gagal', value: stats.failedTasks, accent: 'text-red-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-white/10 bg-[#111827] px-5 py-4"
          >
            <p className="text-xs text-[#94A3B8]">{kpi.label}</p>
            <p className={`mt-2 font-mono text-2xl font-bold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* 4 AI Agents Live Grid */}
      <div>
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Aktivitas Empat Agen AI
        </h2>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {agents.map((ag) => (
            <div
              key={ag.agent_id}
              className="rounded-xl border border-white/10 bg-[#111827] p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-[#F8FAFC]">{ag.name}</span>
                  <span
                    className={`font-mono text-[11px] uppercase ${
                      ag.status === 'idle'
                        ? 'text-[#94A3B8]'
                        : ag.status === 'celebrating'
                          ? 'text-[#A3E635]'
                          : 'text-[#22D3EE]'
                    }`}
                  >
                    {ag.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  {ag.role} <span aria-hidden="true">·</span> {ag.roomLabel}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">{ag.activity}</p>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span className="font-mono">{ag.screenText}</span>
                  <span className="font-mono tabular-nums text-[#F8FAFC]">{ag.progress}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#182231]">
                  <div
                    className="h-full bg-[#A3E635] transition-all duration-300"
                    style={{ width: `${ag.progress}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Active / Selected Job Detail & Chronological Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Jobs Selector */}
        <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Antrean &amp; Tugas Terbaru
          </h2>
          {tasks.length === 0 ? (
            <div className="mt-6 py-8 text-center">
              <p className="text-sm text-[#94A3B8]">Belum ada pekerjaan yang dikirim.</p>
              <button
                type="button"
                onClick={onCreateNewTask}
                className="mt-3 rounded-lg bg-[#A3E635] px-4 py-2 text-xs font-semibold text-[#090D14] cursor-pointer"
              >
                Kirim Tugas Pertama
              </button>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-white/10">
              {tasks.slice(0, 8).map((t) => {
                const isSelected = selectedDetail?.task.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className={`w-full py-3 px-2.5 text-left transition-colors rounded-lg cursor-pointer ${
                      isSelected ? 'bg-[#182231]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#F8FAFC] truncate">{t.title}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[#22D3EE] shrink-0">
                        {t.progress}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[#94A3B8]">
                      <span className="font-mono">{t.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.output_format}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          t.status === 'completed'
                            ? 'text-[#A3E635]'
                            : t.status === 'failed'
                              ? 'text-red-400'
                              : 'text-[#22D3EE]'
                        }
                      >
                        {t.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Task Workflow & Chronological Logs */}
        <div className="lg:col-span-2 rounded-xl border border-white/10 bg-[#111827] p-5">
          {selectedDetail ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <p className="font-mono text-xs text-[#22D3EE]">
                    {selectedDetail.task.id} <span aria-hidden="true">·</span>{' '}
                    {selectedDetail.task.job_type} <span aria-hidden="true">·</span>{' '}
                    {selectedDetail.task.output_format}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-[#F8FAFC]">
                    {selectedDetail.task.title}
                  </h3>
                </div>
                {selectedDetail.task.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => onOpenDocument(selectedDetail.task.id)}
                    className="flex items-center gap-2 rounded-lg bg-[#A3E635] px-4 py-2 text-xs font-semibold text-[#090D14] hover:bg-[#bef264] cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    Preview &amp; Download
                  </button>
                )}
              </div>

              {/* Workflow Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {WORKFLOW_STAGES.map((st, idx) => {
                  const stageOrder = ['azril_al', 'mansuer', 'andik', 'azril_muz'];
                  const isFailedTask = selectedDetail.task.status === 'failed';
                  const lastAgentLog = [...selectedDetail.logs]
                    .reverse()
                    .find((l) => l.agent_id !== 'system');
                  const failedAgentId = isFailedTask
                    ? selectedDetail.task.current_agent || lastAgentLog?.agent_id || 'azril_al'
                    : null;

                  const activeAgentId = isFailedTask
                    ? failedAgentId
                    : selectedDetail.task.current_agent;
                  const currentIdx = activeAgentId ? stageOrder.indexOf(activeAgentId) : -1;

                  const isCurrent = !isFailedTask && selectedDetail.task.current_agent === st.id;
                  const isFailedStage = isFailedTask && failedAgentId === st.id;
                  const isDone =
                    selectedDetail.task.status === 'completed' || currentIdx > idx;

                  return (
                    <div
                      key={st.id}
                      className={`rounded-lg border p-3 ${
                        isFailedStage
                          ? 'border-red-500/50 bg-red-950/25'
                          : isCurrent
                            ? 'border-[#22D3EE] bg-[#182231]'
                            : isDone
                              ? 'border-[#A3E635]/40 bg-[#182231]/60'
                              : 'border-white/10 bg-[#090D14]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F8FAFC]">{st.label}</span>
                        {isFailedStage ? (
                          <XCircle className="w-3.5 h-3.5 text-red-400" />
                        ) : isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#A3E635]" />
                        ) : isCurrent ? (
                          <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#94A3B8]">{st.sub}</p>
                    </div>
                  );
                })}
              </div>

              {selectedDetail.task.error_message && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/30 p-3.5 text-xs text-red-200">
                  <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{selectedDetail.task.error_message}</span>
                </div>
              )}

              {/* Chronological Agent Log */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Log Aktivitas Kronologis
                </h4>
                <div className="mt-3 max-h-72 overflow-y-auto space-y-2 pr-1">
                  {selectedDetail.logs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-3 rounded-lg bg-[#090D14]/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-mono tabular-nums text-[#94A3B8] shrink-0">
                        {formatClock(log.created_at)}
                      </span>
                      <span className="font-semibold text-[#22D3EE] shrink-0">{log.agent_name}</span>
                      <span
                        className={
                          log.level === 'error'
                            ? 'text-red-300'
                            : log.level === 'warning'
                              ? 'text-amber-200'
                              : log.level === 'success'
                                ? 'text-[#A3E635]'
                                : 'text-[#E2E8F0]'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verified References Snapshot */}
              {selectedDetail.references.length > 0 && (
                <div className="border-t border-white/10 pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Catatan Sumber &amp; Referensi ({selectedDetail.references.length})
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-xs text-[#CBD5E1]">
                    {selectedDetail.references.slice(0, 4).map((ref) => (
                      <li key={ref.id} className="truncate">
                        {ref.source_url ? (
                          <a
                            href={ref.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#22D3EE] hover:underline"
                          >
                            {ref.title}
                          </a>
                        ) : (
                          ref.title
                        )}{' '}
                        <span className="text-[#94A3B8]">
                          ({ref.publication_year ?? 'n.d.'} · {ref.journal})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="py-16 text-center text-sm text-[#94A3B8]">
              Pilih pekerjaan di sebelah kiri atau buat tugas baru untuk melihat log alur kerja agen secara real-time.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

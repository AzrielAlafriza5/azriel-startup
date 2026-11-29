import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileText, X } from 'lucide-react';
import { DocumentDetailView } from './components/DocumentDetailView';
import { HistoryView } from './components/HistoryView';
import { MonitoringView } from './components/MonitoringView';
import { NewTaskView } from './components/NewTaskView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SettingsView } from './components/SettingsView';
import { TopBar, type AppPage } from './components/TopBar';
import { VirtualOfficeView } from './components/VirtualOfficeView';
import {
  createGuestSession,
  fetchCompanyStatus,
  fetchTaskDetail,
  fetchTasks,
  getApiBaseUrl,
  setAuthToken,
  stepTaskPipeline,
} from './services/api';
import type {
  AgentProfile,
  CitationStyle,
  CompanyStats,
  GraphicsQuality,
  TaskDetailPayload,
  TaskRecord,
  TaskStatus,
  UserSession,
} from './types/company';

interface CompletionNotification {
  taskId: string;
  title: string;
  outputFormat: string;
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('office');
  const [session, setSession] = useState<UserSession | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [stats, setStats] = useState<CompanyStats>({
    totalTasks: 0,
    runningTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
  });
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);
  const [executionMode, setExecutionMode] = useState<'queue' | 'stepped'>('queue');
  const [persistenceMode, setPersistenceMode] = useState<string>('memory-ephemeral');
  const [selectedDetail, setSelectedDetail] = useState<TaskDetailPayload | null>(null);

  const [quality, setQuality] = useState<GraphicsQuality>('MEDIUM');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('APA 7');

  const selectedTaskIdRef = useRef<string | null>(null);
  selectedTaskIdRef.current = selectedDetail?.task.id ?? null;

  const steppedRunIdRef = useRef<number>(0);
  const hasHydratedTasksRef = useRef<boolean>(false);
  const knownTaskStatusesRef = useRef<Map<string, TaskStatus> | null>(null);
  const [completionNotices, setCompletionNotices] = useState<CompletionNotification[]>([]);

  const refreshAll = useCallback(async () => {
    try {
      const [statusRes, tasksRes] = await Promise.all([fetchCompanyStatus(), fetchTasks()]);
      setAgents(statusRes.agents);
      setGeminiConfigured(statusRes.geminiConfigured);
      if (statusRes.executionMode) setExecutionMode(statusRes.executionMode);
      if (statusRes.persistenceMode) setPersistenceMode(statusRes.persistenceMode);
      if (!hasHydratedTasksRef.current) {
        hasHydratedTasksRef.current = true;
        knownTaskStatusesRef.current = new Map(tasksRes.tasks.map((t) => [t.id, t.status]));
      }
      setTasks(tasksRes.tasks);
      setStats(tasksRes.stats);

      const targetId = selectedTaskIdRef.current || tasksRes.tasks[0]?.id;
      if (targetId) {
        const detail = await fetchTaskDetail(targetId).catch(() => null);
        if (detail) {
          setSelectedDetail(detail);
        } else {
          const matched = tasksRes.tasks.find((t) => t.id === targetId);
          if (matched) {
            setSelectedDetail((prev) =>
              prev && prev.task.id === targetId ? { ...prev, task: matched } : prev,
            );
          }
        }
      } else {
        setSelectedDetail(null);
      }
    } catch (err) {
      console.error('Failed to sync workspace data:', err);
    }
  }, []);

  // Initialize guest workspace on boot
  useEffect(() => {
    let active = true;
    createGuestSession()
      .then((s) => {
        if (!active) return;
        setSession(s);
      })
      .catch((err) => {
        if (!active) return;
        setBootError(err instanceof Error ? err.message : 'Gagal menghubungkan ke server.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch initial state whenever session changes
  useEffect(() => {
    if (!session) return;
    steppedRunIdRef.current += 1;
    setAuthToken(session.token);
    void refreshAll();
  }, [session, refreshAll]);

  // Connect real-time SSE stream when running against persistent queue backend
  useEffect(() => {
    if (!session || executionMode !== 'queue') return;

    const apiBase = getApiBaseUrl();
    const es = new EventSource(
      `${apiBase}/api/company/stream?token=${encodeURIComponent(session.token)}`,
    );

    es.addEventListener('connected', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { agents?: AgentProfile[] };
        if (data.agents) setAgents(data.agents);
      } catch {
        // ignore
      }
    });

    es.addEventListener('agent_update', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { agents?: AgentProfile[] };
        if (data.agents) setAgents(data.agents);
      } catch {
        // ignore
      }
    });

    es.addEventListener('task_update', () => {
      void refreshAll();
    });

    es.addEventListener('task_log', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { taskId: string };
        if (data.taskId === selectedTaskIdRef.current) {
          void fetchTaskDetail(data.taskId).then(setSelectedDetail).catch(() => {});
        }
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
    };
  }, [session, executionMode, refreshAll]);

  const driveSteppedPipeline = useCallback(
    async (taskId: string, initialStateToken?: string) => {
      const runToken = ++steppedRunIdRef.current;
      let currentStateToken = initialStateToken;

      const applyFailureFallback = (errMsg: string) => {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, status: 'failed', current_agent: null, progress: 0, error_message: errMsg }
              : t,
          ),
        );
        setSelectedDetail((prev) => {
          if (!prev || prev.task.id !== taskId) return prev;
          return {
            ...prev,
            task: {
              ...prev.task,
              status: 'failed',
              current_agent: null,
              progress: 0,
              error_message: errMsg,
            },
            logs: [
              ...prev.logs,
              {
                id: Date.now(),
                task_id: taskId,
                agent_id: 'system',
                agent_name: 'SYSTEM',
                stage: 'failed',
                message: `Pekerjaan gagal: ${errMsg}`,
                level: 'error',
                created_at: new Date().toISOString(),
              },
            ],
          };
        });
      };

      for (let guard = 0; guard < 8; guard++) {
        if (steppedRunIdRef.current !== runToken) return;
        try {
          const stepRes = await stepTaskPipeline(taskId, currentStateToken);
          if (steppedRunIdRef.current !== runToken) return;

          if (stepRes.stateToken) {
            currentStateToken = stepRes.stateToken;
          }
          if (stepRes.agents && stepRes.agents.length > 0) {
            setAgents(stepRes.agents);
          }
          if (stepRes.detail) {
            setSelectedDetail(stepRes.detail);
            setTasks((prev) =>
              prev.map((t) => (t.id === stepRes.detail!.task.id ? stepRes.detail!.task : t)),
            );
          } else if (stepRes.error) {
            applyFailureFallback(stepRes.error);
          }

          void fetchTasks()
            .then((r) => {
              if (steppedRunIdRef.current === runToken) {
                setTasks((prev) => (r.tasks.length > 0 ? r.tasks : prev));
                if (r.tasks.length > 0) setStats(r.stats);
              }
            })
            .catch(() => {});

          if (stepRes.done || stepRes.error) break;
          await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (err) {
          console.error('Stepped pipeline error:', err);
          applyFailureFallback(
            err instanceof Error ? err.message : 'Koneksi ke server terputus saat memproses tahap agen.',
          );
          void refreshAll();
          break;
        }
      }
    },
    [refreshAll],
  );

  const activeTask = useMemo(() => {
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
    return tasks.find((t) => runningSet.has(t.status)) ?? null;
  }, [tasks]);

  const handleOpenTaskDetail = async (taskId: string, goTo: AppPage) => {
    try {
      const detail = await fetchTaskDetail(taskId);
      setSelectedDetail(detail);
      setActivePage(goTo);
    } catch {
      setActivePage(goTo);
    }
  };

  const handleTaskCreated = (
    detail: TaskDetailPayload & { executionMode?: 'queue' | 'stepped'; stateToken?: string },
  ) => {
    const mode = detail.executionMode ?? executionMode;
    if (detail.executionMode) setExecutionMode(detail.executionMode);
    if (!hasHydratedTasksRef.current || knownTaskStatusesRef.current === null) {
      knownTaskStatusesRef.current = new Map();
    }
    knownTaskStatusesRef.current.set(detail.task.id, detail.task.status);
    hasHydratedTasksRef.current = true;
    setSelectedDetail(detail);
    setTasks((prev) => [detail.task, ...prev]);
    setActivePage('office');

    if (mode === 'stepped') {
      void driveSteppedPipeline(detail.task.id, detail.stateToken);
    }
  };

  // Notify client whenever a task finishes (transitions to 'completed')
  useEffect(() => {
    if (!session || !hasHydratedTasksRef.current || knownTaskStatusesRef.current === null) return;

    const prevMap = knownTaskStatusesRef.current;
    const newlyCompleted: CompletionNotification[] = [];

    for (const t of tasks) {
      const prevStatus = prevMap.get(t.id);
      if (t.status === 'completed' && prevStatus !== 'completed') {
        newlyCompleted.push({
          taskId: t.id,
          title: t.title,
          outputFormat: t.output_format,
        });
      }
      prevMap.set(t.id, t.status);
    }

    if (newlyCompleted.length > 0) {
      setCompletionNotices((prev) => {
        const existingIds = new Set(prev.map((n) => n.taskId));
        const additions = newlyCompleted.filter((n) => !existingIds.has(n.taskId));
        return [...additions, ...prev].slice(0, 4);
      });
    }
  }, [tasks, session]);

  const dismissNotice = (taskId: string) => {
    setCompletionNotices((prev) => prev.filter((n) => n.taskId !== taskId));
  };

  const handleNewGuestWorkspace = async () => {
    const next = await createGuestSession();
    hasHydratedTasksRef.current = false;
    knownTaskStatusesRef.current = null;
    setCompletionNotices([]);
    setSelectedDetail(null);
    setTasks([]);
    setSession(next);
  };

  if (bootError) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#090D14] p-6 text-center">
        <div className="max-w-md rounded-xl border border-red-500/30 bg-[#111827] p-6">
          <h1 className="font-display text-xl font-bold text-[#F8FAFC]">AZRIEL STARTUP</h1>
          <p className="mt-2 text-sm text-red-300">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#090D14] text-sm text-[#94A3B8]">
        Menghubungkan ke kantor virtual AZRIEL STARTUP...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090D14] text-[#F8FAFC]">
      <TopBar activePage={activePage} onNavigate={setActivePage} />

      <main
        className={`relative flex-1 ${
          activePage === 'office' ? 'overflow-hidden overscroll-none' : 'overflow-y-auto'
        }`}
      >
        {activePage === 'office' && (
          <VirtualOfficeView
            agents={agents}
            activeTask={activeTask}
            quality={quality}
            geminiConfigured={geminiConfigured}
            onOpenNewTask={() => setActivePage('new_task')}
            onOpenMonitoring={() => setActivePage('monitoring')}
          />
        )}

        {activePage === 'new_task' && (
          <NewTaskView
            defaultCitationStyle={citationStyle}
            onTaskCreated={handleTaskCreated}
            onCancel={() => setActivePage('office')}
          />
        )}

        {activePage === 'monitoring' && (
          <MonitoringView
            stats={stats}
            agents={agents}
            tasks={tasks}
            selectedDetail={selectedDetail}
            onSelectTask={(id) => void handleOpenTaskDetail(id, 'monitoring')}
            onOpenDocument={(id) => void handleOpenTaskDetail(id, 'detail')}
            onCreateNewTask={() => setActivePage('new_task')}
            onClose={() => setActivePage('office')}
          />
        )}

        {activePage === 'history' && (
          <HistoryView
            tasks={tasks}
            onOpenDetail={(id) => void handleOpenTaskDetail(id, 'detail')}
            onCreateNewTask={() => setActivePage('new_task')}
            onClose={() => setActivePage('office')}
          />
        )}

        {activePage === 'detail' && (
          <DocumentDetailView
            detail={selectedDetail}
            onBack={() => setActivePage('history')}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView
            session={session}
            quality={quality}
            citationStyle={citationStyle}
            geminiConfigured={geminiConfigured}
            executionMode={executionMode}
            persistenceMode={persistenceMode}
            onChangeQuality={setQuality}
            onChangeCitationStyle={setCitationStyle}
            onNewGuestWorkspace={handleNewGuestWorkspace}
          />
        )}
      </main>

      {/* Client Task Completion Toast Notifications */}
      {completionNotices.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed top-16 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
        >
          {completionNotices.map((notice) => (
            <div
              key={notice.taskId}
              role="status"
              className="pointer-events-auto rounded-xl border border-[#A3E635]/40 bg-[#111827]/95 p-4 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-[#A3E635] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#A3E635]">
                      Tugas Client Selesai ({notice.outputFormat})
                    </p>
                    <p className="mt-0.5 truncate text-sm font-medium text-[#F8FAFC]">
                      {notice.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#94A3B8]">
                      {notice.taskId}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotice(notice.taskId)}
                  aria-label="Tutup notifikasi"
                  className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => dismissNotice(notice.taskId)}
                  className="rounded-lg border border-white/10 bg-[#182231] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissNotice(notice.taskId);
                    void handleOpenTaskDetail(notice.taskId, 'detail');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3E635] px-3 py-1.5 text-xs font-semibold text-[#090D14] hover:bg-[#bef264] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Lihat &amp; Unduh
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

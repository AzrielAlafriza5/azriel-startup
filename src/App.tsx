import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentDetailView } from './components/DocumentDetailView';
import { HistoryView } from './components/HistoryView';
import { MonitoringView } from './components/MonitoringView';
import { NewTaskView } from './components/NewTaskView';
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
  UserSession,
} from './types/company';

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

  const refreshAll = useCallback(async () => {
    try {
      const [statusRes, tasksRes] = await Promise.all([fetchCompanyStatus(), fetchTasks()]);
      setAgents(statusRes.agents);
      setGeminiConfigured(statusRes.geminiConfigured);
      if (statusRes.executionMode) setExecutionMode(statusRes.executionMode);
      if (statusRes.persistenceMode) setPersistenceMode(statusRes.persistenceMode);
      setTasks(tasksRes.tasks);
      setStats(tasksRes.stats);

      const targetId = selectedTaskIdRef.current || tasksRes.tasks[0]?.id;
      if (targetId) {
        const detail = await fetchTaskDetail(targetId).catch(() => null);
        if (detail) setSelectedDetail(detail);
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
    async (taskId: string) => {
      const runToken = ++steppedRunIdRef.current;
      for (let guard = 0; guard < 8; guard++) {
        if (steppedRunIdRef.current !== runToken) return;
        try {
          const stepRes = await stepTaskPipeline(taskId);
          if (steppedRunIdRef.current !== runToken) return;

          if (stepRes.agents && stepRes.agents.length > 0) {
            setAgents(stepRes.agents);
          }
          if (stepRes.detail) {
            setSelectedDetail(stepRes.detail);
            setTasks((prev) =>
              prev.map((t) => (t.id === stepRes.detail!.task.id ? stepRes.detail!.task : t)),
            );
          }
          void fetchTasks()
            .then((r) => {
              if (steppedRunIdRef.current === runToken) {
                setTasks(r.tasks);
                setStats(r.stats);
              }
            })
            .catch(() => {});

          if (stepRes.done) break;
          await new Promise((resolve) => setTimeout(resolve, 1200));
        } catch (err) {
          console.error('Stepped pipeline error:', err);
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

  const handleTaskCreated = (detail: TaskDetailPayload & { executionMode?: 'queue' | 'stepped' }) => {
    const mode = detail.executionMode ?? executionMode;
    if (detail.executionMode) setExecutionMode(detail.executionMode);
    setSelectedDetail(detail);
    setTasks((prev) => [detail.task, ...prev]);
    setActivePage('office');

    if (mode === 'stepped') {
      void driveSteppedPipeline(detail.task.id);
    }
  };

  const handleNewGuestWorkspace = async () => {
    const next = await createGuestSession();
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

      <main className="relative flex-1 overflow-y-auto">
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
          />
        )}

        {activePage === 'history' && (
          <HistoryView
            tasks={tasks}
            onOpenDetail={(id) => void handleOpenTaskDetail(id, 'detail')}
            onCreateNewTask={() => setActivePage('new_task')}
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
    </div>
  );
}

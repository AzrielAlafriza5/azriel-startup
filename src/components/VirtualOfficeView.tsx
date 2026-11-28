import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Server,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { OfficeSceneController } from '../three/OfficeScene';
import type {
  AgentId,
  AgentProfile,
  GraphicsQuality,
  RoomId,
  ServerRackTelemetry,
  TaskRecord,
} from '../types/company';

interface VirtualOfficeViewProps {
  agents: AgentProfile[];
  activeTask: TaskRecord | null;
  quality: GraphicsQuality;
  geminiConfigured: boolean;
  onOpenNewTask: () => void;
  onOpenMonitoring: () => void;
}

const ROOM_BUTTONS: Array<{ id: RoomId; label: string }> = [
  { id: 'admin', label: 'Admin' },
  { id: 'research', label: 'Research' },
  { id: 'production', label: 'Production' },
  { id: 'qc', label: 'QC' },
  { id: 'meeting', label: 'Meeting' },
  { id: 'break', label: 'Break' },
];

export const VirtualOfficeView: React.FC<VirtualOfficeViewProps> = ({
  agents,
  activeTask,
  quality,
  geminiConfigured,
  onOpenNewTask,
  onOpenMonitoring,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OfficeSceneController | null>(null);
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);

  const [selectedAgentId, setSelectedAgentId] = useState<AgentId | null>(null);
  const [selectedServer, setSelectedServer] = useState<ServerRackTelemetry | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hideAllUi, setHideAllUi] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomId | null>(null);

  // Mount Three.js OfficeScene once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const controller = new OfficeSceneController(el, quality, {
      onSelectCharacter: (agentId) => {
        setSelectedAgentId(agentId);
        if (agentId) setSelectedServer(null);
      },
      onSelectServer: (telemetry) => {
        setSelectedServer(telemetry);
        if (telemetry) setSelectedAgentId(null);
      },
      onFocusRoom: (roomId) => setActiveRoom(roomId),
      onWebglError: (msg) => setWebglError(msg),
    });
    sceneRef.current = controller;

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Poll live simulated server rack telemetry while drawer is open
  const selectedServerId = selectedServer?.id ?? null;
  useEffect(() => {
    if (!selectedServerId) return;
    const timer = window.setInterval(() => {
      const next = sceneRef.current?.getServerTelemetry(selectedServerId);
      if (next) setSelectedServer(next);
    }, 500);
    return () => window.clearInterval(timer);
  }, [selectedServerId]);

  // Update graphics quality cleanly without tearing down scene
  useEffect(() => {
    sceneRef.current?.setQuality(quality);
  }, [quality]);

  // Sync live backend agent statuses & monitor screens to 3D characters
  useEffect(() => {
    sceneRef.current?.syncAgents(agents, activeTask?.status ?? null);
  }, [agents, activeTask?.status]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await viewportWrapRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  };

  const selectedAgent = agents.find((a) => a.agent_id === selectedAgentId) ?? null;

  return (
    <div
      ref={viewportWrapRef}
      className="relative w-full h-full overflow-hidden overscroll-none bg-[#090D14] select-none"
    >
      {/* WebGL Canvas Mount */}
      <div ref={containerRef} className="w-full h-full touch-none overscroll-none select-none" />

      {/* WebGL Fallback View */}
      {webglError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090D14] p-6 text-center">
          <div className="max-w-2xl w-full rounded-xl border border-white/10 bg-[#111827] p-8">
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
              AZRIEL STARTUP — 2D Floorplan Fallback
            </h2>
            <p className="mt-2 text-sm text-[#94A3B8]">
              {webglError} Anda tetap dapat memantau seluruh agen AI dan mengirim tugas baru.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
              {agents.map((ag) => (
                <div
                  key={ag.agent_id}
                  className="rounded-lg border border-white/10 bg-[#182231] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-[#F8FAFC]">{ag.name}</span>
                    <span className="font-mono text-xs text-[#A3E635]">{ag.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#22D3EE]">{ag.roomLabel}</p>
                  <p className="mt-2 text-xs text-[#94A3B8]">{ag.activity}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-center gap-4">
              <button
                type="button"
                onClick={onOpenNewTask}
                className="rounded-lg bg-[#A3E635] px-5 py-2.5 text-sm font-semibold text-[#090D14] cursor-pointer"
              >
                New Task
              </button>
              <button
                type="button"
                onClick={onOpenMonitoring}
                className="rounded-lg border border-white/15 bg-[#182231] px-5 py-2.5 text-sm font-medium text-[#F8FAFC] cursor-pointer"
              >
                Monitoring
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Company Status Summary (Non-occluding) */}
      {!hideAllUi && (
        <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-2 max-w-sm">
          <div className="pointer-events-auto rounded-xl border border-white/10 bg-[#111827]/90 px-4 py-3">
            <p className="text-xs text-[#94A3B8]">
              Virtual AI Company <span aria-hidden="true">·</span>{' '}
              <span className="text-[#A3E635]">Your AI Workforce, Working For You</span>
            </p>
            {activeTask ? (
              <div className="mt-2">
                <div className="flex items-center justify-between gap-4 text-xs">
                  <span className="font-medium text-[#F8FAFC] truncate">{activeTask.title}</span>
                  <span className="font-mono tabular-nums text-[#22D3EE] shrink-0">
                    {activeTask.progress}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#182231]">
                  <div
                    className="h-full bg-[#A3E635] transition-all duration-300"
                    style={{ width: `${activeTask.progress}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span className="font-mono">{activeTask.status}</span>
                  <button
                    type="button"
                    onClick={onOpenMonitoring}
                    className="text-[#22D3EE] hover:underline cursor-pointer"
                  >
                    View Live Log
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#94A3B8]">
                Click any agent or server rack to inspect · Double-click any room to focus camera.
              </p>
            )}
          </div>

          {!geminiConfigured && (
            <div className="pointer-events-auto rounded-xl border border-amber-400/30 bg-[#111827]/92 px-4 py-2.5 text-xs text-amber-200">
              Konfigurasi AI server belum terdeteksi. Pastikan secret API AI sudah terpasang di environment deployment.
            </div>
          )}
        </div>
      )}

      {/* Selected Character Detail Drawer (Appears on click) */}
      <AnimatePresence>
        {!hideAllUi && selectedAgent && (
          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.18 }}
            className="absolute top-4 right-4 z-20 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#111827]/94 p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#22D3EE]">{selectedAgent.roomLabel}</p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#F8FAFC]">
                  {selectedAgent.name}
                </h3>
                <p className="text-xs text-[#94A3B8]">{selectedAgent.role}</p>
              </div>
              <button
                type="button"
                onClick={() => sceneRef.current?.selectCharacter(null, false)}
                aria-label="Close character panel"
                className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">
              {selectedAgent.description}
            </p>

            <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Status</span>
                <span className="font-mono font-medium text-[#A3E635] uppercase">
                  {selectedAgent.status}
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8]">Aktivitas Saat Ini</span>
                <p className="mt-0.5 text-[#F8FAFC]">{selectedAgent.activity}</p>
              </div>
              <div>
                <span className="text-[#94A3B8]">Tugas Aktif</span>
                <p className="mt-0.5 text-[#F8FAFC]">
                  {selectedAgent.current_task_title || 'Tidak ada tugas aktif'}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Progres Tahap</span>
                  <span className="font-mono tabular-nums text-[#22D3EE]">
                    {selectedAgent.progress}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#182231]">
                  <div
                    className="h-full bg-[#22D3EE] transition-all duration-300"
                    style={{ width: `${selectedAgent.progress}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => sceneRef.current?.selectCharacter(selectedAgent.agent_id, true)}
                className="flex-1 rounded-lg bg-[#182231] border border-white/10 px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#A3E635]/50 cursor-pointer transition-colors"
              >
                Focus Agent
              </button>
              <button
                type="button"
                onClick={() => sceneRef.current?.focusRoom(selectedAgent.room)}
                className="flex-1 rounded-lg bg-[#182231] border border-white/10 px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#22D3EE]/50 cursor-pointer transition-colors"
              >
                Focus Room
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Selected Server Rack Monitoring Drawer (Appears on rack click) */}
      <AnimatePresence>
        {!hideAllUi && selectedServer && (
          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.18 }}
            className="absolute top-4 right-4 z-20 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#111827]/94 p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#94A3B8]">
                  {selectedServer.bayLabel} <span aria-hidden="true">·</span>{' '}
                  <span className="font-mono text-[#22D3EE]">DEMO SIMULATION</span>
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#F8FAFC]">
                  {selectedServer.id}
                </h3>
                <p className="text-xs text-[#CBD5E1]">{selectedServer.label}</p>
              </div>
              <button
                type="button"
                onClick={() => sceneRef.current?.selectServer(null, false)}
                aria-label="Close server panel"
                className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Status</span>
                <span
                  className={`font-mono font-semibold ${
                    selectedServer.status === 'Warning'
                      ? 'text-red-400'
                      : selectedServer.status === 'Processing'
                        ? 'text-[#38BDF8]'
                        : selectedServer.status === 'Idle'
                          ? 'text-amber-300'
                          : selectedServer.status === 'Offline'
                            ? 'text-slate-400'
                            : 'text-[#A3E635]'
                  }`}
                >
                  {selectedServer.status}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">CPU Usage</span>
                  <span className="font-mono tabular-nums text-[#F8FAFC]">
                    {selectedServer.cpuUsage}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#182231]">
                  <div
                    className={`h-full transition-all duration-300 ${
                      selectedServer.cpuUsage >= 80 ? 'bg-amber-400' : 'bg-[#22D3EE]'
                    }`}
                    style={{ width: `${selectedServer.cpuUsage}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">RAM Usage</span>
                  <span className="font-mono tabular-nums text-[#F8FAFC]">
                    {selectedServer.ramUsage}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#182231]">
                  <div
                    className="h-full bg-[#A3E635] transition-all duration-300"
                    style={{ width: `${selectedServer.ramUsage}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Network Traffic</span>
                <span className="font-mono tabular-nums text-[#22D3EE]">
                  {selectedServer.networkTrafficMbps} Mbps
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Temperature</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    selectedServer.temperatureC >= 75
                      ? 'text-red-400'
                      : selectedServer.temperatureC >= 58
                        ? 'text-amber-300'
                        : 'text-[#A3E635]'
                  }`}
                >
                  {selectedServer.temperatureC.toFixed(1)} °C
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Uptime</span>
                <span className="font-mono tabular-nums text-[#F8FAFC]">
                  {selectedServer.uptime}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Cooling Status</span>
                <span
                  className={`font-mono font-medium ${
                    selectedServer.coolingStatus === 'Water Mist Active'
                      ? 'text-[#22D3EE]'
                      : selectedServer.coolingStatus === 'High RPM Fan'
                        ? 'text-amber-300'
                        : 'text-[#CBD5E1]'
                  }`}
                >
                  {selectedServer.coolingStatus}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">AI Agent Link</span>
                <button
                  type="button"
                  onClick={() => sceneRef.current?.selectCharacter(selectedServer.assignedAgentId, true)}
                  className="font-medium text-[#A3E635] hover:underline cursor-pointer"
                >
                  {selectedServer.assignedAgentName}
                </button>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => sceneRef.current?.selectServer(selectedServer.id, true)}
                className="flex-1 rounded-lg bg-[#182231] border border-white/10 px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#A3E635]/50 cursor-pointer transition-colors"
              >
                Focus Server
              </button>
              <button
                type="button"
                onClick={() => sceneRef.current?.focusServers()}
                className="flex-1 rounded-lg bg-[#182231] border border-white/10 px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#22D3EE]/50 cursor-pointer transition-colors"
              >
                All Servers
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Restore UI button when all HUD is hidden */}
      {hideAllUi && (
        <button
          type="button"
          onClick={() => setHideAllUi(false)}
          className="absolute bottom-5 right-5 z-20 flex items-center gap-2 rounded-lg border border-white/15 bg-[#111827]/92 px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#A3E635]/60 cursor-pointer"
        >
          <Eye className="w-4 h-4 text-[#A3E635]" />
          Show UI
        </button>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      {!hideAllUi && (
        <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 w-[min(960px,95vw)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/10 bg-[#111827]/92 px-3 py-1 text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Collapse Controls
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full rounded-xl border border-white/10 bg-[#111827]/92 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              {/* Camera Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    sceneRef.current?.resetCamera();
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:text-[#A3E635] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Camera
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    sceneRef.current?.focusBuilding();
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:text-[#22D3EE] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Focus Building
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    sceneRef.current?.focusServers();
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:text-[#22D3EE] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  Servers
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="flex items-center gap-1.5 rounded-lg bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:text-[#A3E635] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                </button>
                <button
                  type="button"
                  onClick={() => setHideAllUi(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Hide UI
                </button>
              </div>

              {/* Room Focus Controls */}
              <div className="flex items-center gap-1 rounded-lg bg-[#090D14]/80 p-1 overflow-x-auto max-w-full">
                {ROOM_BUTTONS.map((rb) => (
                  <button
                    key={rb.id}
                    type="button"
                    onClick={() => {
                      setActiveRoom(rb.id);
                      sceneRef.current?.focusRoom(rb.id);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      activeRoom === rb.id
                        ? 'bg-[#22D3EE] text-[#090D14]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {rb.label}
                  </button>
                ))}
              </div>

              {/* Quick Agent Select */}
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                {agents.map((ag) => {
                  const isSelected = selectedAgentId === ag.agent_id;
                  const isBusy = ag.status !== 'idle';
                  return (
                    <button
                      key={ag.agent_id}
                      type="button"
                      onClick={() => sceneRef.current?.selectCharacter(ag.agent_id, true)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[#A3E635] bg-[#A3E635]/15 text-[#A3E635]'
                          : isBusy
                            ? 'border-[#22D3EE]/50 bg-[#182231] text-[#22D3EE]'
                            : 'border-white/10 bg-[#182231] text-[#CBD5E1] hover:border-white/25'
                      }`}
                    >
                      {ag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

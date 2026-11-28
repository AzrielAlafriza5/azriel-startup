import React, { useMemo, useState } from 'react';
import { AlertTriangle, Eye, Search, X } from 'lucide-react';
import type { TaskRecord, TaskStatus } from '../types/company';

interface HistoryViewProps {
  tasks: TaskRecord[];
  onOpenDetail: (taskId: string) => void;
  onCreateNewTask: () => void;
  onClose: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  tasks,
  onOpenDetail,
  onCreateNewTask,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'completed' | 'failed'>(
    'all',
  );

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const matchesQuery =
        !query.trim() ||
        t.title.toLowerCase().includes(query.toLowerCase()) ||
        t.id.toLowerCase().includes(query.toLowerCase()) ||
        t.job_type.toLowerCase().includes(query.toLowerCase());
      if (!matchesQuery) return false;
      if (statusFilter === 'completed') return t.status === 'completed';
      if (statusFilter === 'failed') return t.status === 'failed';
      if (statusFilter === 'running') {
        const runningSet = new Set<TaskStatus>([
          'pending',
          'assigned',
          'analyzing',
          'researching',
          'processing',
          'document_creation',
          'quality_check',
          'revision',
        ]);
        return runningSet.has(t.status);
      }
      return true;
    });
  }, [tasks, query, statusFilter]);

  const formatTime = (iso: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Temporary Session Archive</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
            Riwayat Pekerjaan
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
            aria-label="Tutup halaman riwayat"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#182231] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-white/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* Honest Temporary Storage Warning */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-950/20 px-4 py-3 text-xs text-amber-200/90">
        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-amber-200">Penyimpanan Sementara Aktif:</span>{' '}
          Riwayat pekerjaan dan file dokumen disimpan secara sementara tanpa database permanen.
          Data dapat hilang apabila sesi berakhir atau instance server/serverless dimulai ulang.
          Segera unduh dokumen yang telah selesai.
        </p>
      </div>

      {/* Search & Segmented Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari Job ID, judul, atau jenis..."
            className="w-full rounded-lg border border-white/10 bg-[#111827] pl-9 pr-3 py-2 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#22D3EE] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#111827] p-1 border border-white/10">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'running', label: 'Berjalan' },
              { id: 'completed', label: 'Selesai' },
              { id: 'failed', label: 'Gagal' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#182231] text-[#A3E635]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* History Table */}
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111827]">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#94A3B8]">
            Tidak ada riwayat pekerjaan yang cocok dengan filter saat ini.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-[#182231]/60 text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3 font-medium">Job ID</th>
                <th className="px-4 py-3 font-medium">Nama Tugas</th>
                <th className="px-4 py-3 font-medium">Jenis</th>
                <th className="px-4 py-3 font-medium">Format</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Dibuat</th>
                <th className="px-4 py-3 font-medium">Selesai</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-[#22D3EE] whitespace-nowrap">{t.id}</td>
                  <td className="px-4 py-3 font-medium text-[#F8FAFC] max-w-xs truncate">
                    {t.title}
                  </td>
                  <td className="px-4 py-3 text-[#CBD5E1] whitespace-nowrap">{t.job_type}</td>
                  <td className="px-4 py-3 font-mono text-[#CBD5E1] whitespace-nowrap">
                    {t.output_format}
                  </td>
                  <td className="px-4 py-3 font-mono whitespace-nowrap">
                    <span
                      className={
                        t.status === 'completed'
                          ? 'text-[#A3E635]'
                          : t.status === 'failed'
                            ? 'text-red-400'
                            : 'text-[#22D3EE]'
                      }
                    >
                      {t.status} ({t.progress}%)
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                    {formatTime(t.created_at)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                    {formatTime(t.completed_at)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(t.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#182231] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#A3E635]/50 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#A3E635]" />
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

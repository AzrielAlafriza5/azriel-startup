import React, { useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import type { CitationStyle, GraphicsQuality, UserSession } from '../types/company';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  session: UserSession;
  quality: GraphicsQuality;
  citationStyle: CitationStyle;
  geminiConfigured: boolean;
  executionMode: 'queue' | 'stepped';
  persistenceMode: string;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeCitationStyle: (cs: CitationStyle) => void;
  onNewGuestWorkspace: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  session,
  quality,
  citationStyle,
  geminiConfigured,
  executionMode,
  persistenceMode,
  onChangeQuality,
  onChangeCitationStyle,
  onNewGuestWorkspace,
}) => {
  const [rotating, setRotating] = useState(false);

  const handleResetWorkspace = async () => {
    setRotating(true);
    try {
      await onNewGuestWorkspace();
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 space-y-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs text-[#22D3EE]">Workspace &amp; Engine Preferences</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">Pengaturan</h1>
      </div>

      {/* Graphics Quality & Citation Style */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Kualitas Grafis 3D
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Sesuaikan resolusi bayangan, anti-aliasing, dan kepadatan partikel pada gedung 3D.
          </p>
          <div className="flex gap-2 pt-1">
            {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeQuality(q)}
                className={`flex-1 rounded-lg border py-2 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                  quality === q
                    ? 'border-[#A3E635] bg-[#A3E635]/15 text-[#A3E635]'
                    : 'border-white/10 bg-[#182231] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Gaya Sitasi Default
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Digunakan secara otomatis oleh Mansuer, Andik, dan Azril Muz untuk format daftar pustaka.
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {(['APA 7', 'IEEE', 'Harvard', 'Vancouver'] as CitationStyle[]).map((cs) => (
              <button
                key={cs}
                type="button"
                onClick={() => onChangeCitationStyle(cs)}
                className={`rounded-lg border py-2 text-xs font-medium cursor-pointer transition-colors ${
                  citationStyle === cs
                    ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                    : 'border-white/10 bg-[#182231] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {cs}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Install to Mobile Home Screen */}
      <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Aplikasi Mobile &amp; Layar Beranda
        </h2>
        <PWAInstallButton variant="card" />
      </div>

      {/* Temporary Workspace & Honest Architecture Disclosure */}
      <div className="rounded-xl border border-white/10 bg-[#111827] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Workspace Sementara &amp; Isolasi Sesi
            </h2>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Aktif sebagai <span className="text-[#F8FAFC] font-medium">{session.name}</span> · ID:{' '}
              <span className="font-mono text-[#22D3EE]">{session.id}</span> · Mode:{' '}
              <span className="font-mono text-[#A3E635]">temporary-guest</span>
            </p>
          </div>
          <button
            type="button"
            disabled={rotating}
            onClick={() => void handleResetWorkspace()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#182231] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
            {rotating ? 'Membuat...' : 'Buat Workspace Sementara Baru'}
          </button>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-amber-400/25 bg-amber-950/20 p-4 text-xs text-amber-200/90">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-1.5 leading-relaxed">
            <p className="font-semibold text-amber-200">
              Keterbatasan Penyimpanan &amp; Autentikasi Sementara
            </p>
            <p>
              Sistem saat ini beroperasi hanya menggunakan Google Gemini API dan Vercel tanpa
              database permanen. Token sesi bertanda tangan HMAC dibuat sementara di sisi server
              untuk mengisolasi riwayat tugas antar-sesi, namun riwayat pekerjaan dan file dokumen
              tidak disimpan permanen dan dapat hilang saat proses atau instance serverless berakhir.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-white/10 bg-[#090D14]/60 p-4 text-xs text-[#CBD5E1]">
          <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Arsitektur penyimpanan (<span className="font-mono text-[#22D3EE]">DataStore</span>) dan
            autentikasi server sudah dibuat modular sehingga database permanen serta akun pengguna
            persisten dapat ditambahkan pada tahap berikutnya tanpa mengubah workflow agen AI.
          </p>
        </div>

        <div className="border-t border-white/10 pt-4 space-y-1.5 text-xs text-[#94A3B8]">
          <div>
            Status AI Backend:{' '}
            <span className={geminiConfigured ? 'text-[#A3E635]' : 'text-amber-300'}>
              {geminiConfigured
                ? 'Server-side Gemini API aktif & terhubung (4 Agent)'
                : 'Konfigurasi API AI belum aktif di environment server'}
            </span>
          </div>
          <div>
            Mode Eksekusi &amp; Penyimpanan:{' '}
            <span className="font-mono text-[#22D3EE]">
              {executionMode === 'queue' ? 'Persistent Queue + SSE' : 'Serverless Stepped'}
            </span>{' '}
            ·{' '}
            <span className="font-mono text-[#CBD5E1]">
              {persistenceMode === 'serverless-ephemeral'
                ? 'Temporary Serverless (/tmp + Memory)'
                : 'Temporary Memory + Tmp'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

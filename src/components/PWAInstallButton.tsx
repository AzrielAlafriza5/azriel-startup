import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'menu-item' | 'card';
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'topbar',
  onActionComplete,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const closeGuide = () => {
    setShowGuide(false);
    onActionComplete?.();
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      onActionComplete?.();
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={closeGuide}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#111827] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="AZRIEL STARTUP"
              className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/15"
            />
            <div>
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                Tambahkan ke Beranda
              </h3>
              <p className="text-xs text-[#94A3B8]">AZRIEL STARTUP App</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeGuide}
            aria-label="Tutup panduan"
            className="rounded-lg p-1 text-[#94A3B8] hover:bg-white/10 hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-[#090D14]/70 p-3.5 text-xs text-[#CBD5E1]">
            <li className="flex items-start gap-2">
              <span className="font-mono font-semibold text-[#A3E635]">1.</span>
              <span>
                Ketuk tombol <strong className="inline-flex items-center gap-1 text-[#F8FAFC]">Bagikan <Share className="inline h-3.5 w-3.5 text-[#22D3EE]" /></strong> di bilah Safari.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-mono font-semibold text-[#A3E635]">2.</span>
              <span>
                Gulir ke bawah lalu ketuk <strong className="text-[#F8FAFC]">Tambah ke Layar Utama</strong> (Add to Home Screen).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-mono font-semibold text-[#A3E635]">3.</span>
              <span>Ketuk <strong className="text-[#F8FAFC]">Tambah</strong> di kanan atas.</span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-[#090D14]/70 p-3.5 text-xs text-[#CBD5E1]">
            <li className="flex items-start gap-2">
              <span className="font-mono font-semibold text-[#A3E635]">1.</span>
              <span>
                Buka menu browser (<strong className="text-[#F8FAFC]">⋮</strong> di Chrome/Edge Android).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-mono font-semibold text-[#A3E635]">2.</span>
              <span>
                Pilih <strong className="text-[#F8FAFC]">Tambahkan ke layar utama</strong> atau <strong className="text-[#F8FAFC]">Instal aplikasi</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={closeGuide}
          className="mt-4 w-full rounded-lg bg-[#A3E635] py-2 text-xs font-semibold text-[#090D14] hover:bg-[#bef264] cursor-pointer transition-colors"
        >
          Mengerti
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    if (isInstalled) {
      return (
        <div className="flex items-center gap-3 rounded-xl border border-[#A3E635]/30 bg-[#A3E635]/10 p-4 text-xs text-[#A3E635]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Aplikasi AZRIEL STARTUP sudah terpasang dan berjalan dari beranda perangkat.</span>
        </div>
      );
    }

    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#090D14]/60 p-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/pwa-192x192.png"
              alt="AZRIEL STARTUP App Icon"
              className="h-12 w-12 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
            />
            <div>
              <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Pasang di Beranda Handphone
              </h3>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Akses AZRIEL STARTUP langsung dari layar utama seperti aplikasi native.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#090D14] hover:bg-[#67e8f9] cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            {isInstallable ? 'Pasang Aplikasi' : 'Cara Tambah ke Beranda'}
          </button>
        </div>
        {guideModal}
      </>
    );
  }

  // Topbar and mobile dropdown hide automatically if already installed
  if (isInstalled) {
    return null;
  }

  // Only show in TopBar when directly installable or on iOS Safari
  if (variant === 'topbar') {
    if (!isInstallable && !isIOS) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-3 py-1.5 text-xs font-medium text-[#22D3EE] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#22D3EE]/20 transition-colors"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Pasang App</span>
        </button>
        {guideModal}
      </>
    );
  }

  // Mobile dropdown menu-item (always available on mobile web if not yet installed)
  return (
    <>
      <div className="my-1 border-t border-white/10" />
      <button
        type="button"
        role="menuitem"
        onClick={() => void handleInstallClick()}
        className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#22D3EE] hover:bg-[#22D3EE]/10 cursor-pointer transition-colors"
      >
        <span>{isInstallable ? 'Pasang ke Beranda' : 'Tambah ke Beranda'}</span>
        <Download className="h-3.5 w-3.5 shrink-0" />
      </button>
      {guideModal}
    </>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type AppPage = 'office' | 'new_task' | 'monitoring' | 'history' | 'detail' | 'settings';

interface TopBarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ activePage, onNavigate }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const navItems: Array<{ id: AppPage; label: string }> = [
    { id: 'office', label: 'Virtual Office' },
    { id: 'monitoring', label: 'Monitoring' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  const activeNavItem = navItems.find(
    (item) => activePage === item.id || (activePage === 'detail' && item.id === 'history'),
  );

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSelectPage = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  return (
    <header className="relative z-30 flex items-center justify-between gap-2 sm:gap-8 border-b border-white/10 bg-[#090D14]/95 px-3 sm:px-6 py-3 sm:py-3.5">
      <button
        type="button"
        onClick={() => handleSelectPage('office')}
        className="flex items-center gap-1.5 sm:gap-3 font-display text-xs sm:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#A3E635] transition-colors"
      >
        <img
          src="/pwa-192x192.png"
          alt="AZRIEL STARTUP Logo"
          className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
        />
        <span>AZRIEL STARTUP</span>
      </button>

      {/* Desktop Navigation */}
      <nav className="hidden md:flex items-center gap-6">
        {navItems.map((item) => {
          const isActive =
            activePage === item.id || (activePage === 'detail' && item.id === 'history');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPage(item.id)}
              className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'text-[#A3E635]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#A3E635]" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Mobile Dropdown Navigation */}
        <div ref={dropdownRef} className="relative md:hidden">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#121824] px-2 py-1.5 text-[11px] font-medium text-[#F8FAFC] whitespace-nowrap cursor-pointer hover:border-[#A3E635]/50 transition-colors focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
          >
            <span className={activeNavItem ? 'text-[#A3E635]' : 'text-[#F8FAFC]'}>
              {activeNavItem ? activeNavItem.label : 'Menu'}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 ${
                mobileMenuOpen ? 'rotate-180 text-[#A3E635]' : ''
              }`}
            />
          </button>

          {mobileMenuOpen && (
            <div
              role="menu"
              aria-label="Navigasi Halaman"
              className="absolute right-0 mt-2 w-48 overflow-hidden rounded-xl border border-white/15 bg-[#0F1520]/98 p-1.5 shadow-2xl shadow-black/70 backdrop-blur-md z-50"
            >
              {navItems.map((item) => {
                const isActive =
                  activePage === item.id || (activePage === 'detail' && item.id === 'history');
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelectPage(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#A3E635]/15 text-[#A3E635]'
                        : 'text-[#CBD5E1] hover:bg-white/5 hover:text-[#F8FAFC]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && <Check className="h-3.5 w-3.5 text-[#A3E635]" />}
                  </button>
                );
              })}
              <PWAInstallButton
                variant="menu-item"
                onActionComplete={() => setMobileMenuOpen(false)}
              />
            </div>
          )}
        </div>

        <PWAInstallButton variant="topbar" />

        <button
          type="button"
          onClick={() => handleSelectPage('new_task')}
          className="rounded-lg bg-[#A3E635] px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-[#090D14] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#bef264] transition-colors focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
        >
          New Task
        </button>
      </div>
    </header>
  );
};


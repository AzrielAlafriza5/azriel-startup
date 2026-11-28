import React from 'react';

export type AppPage = 'office' | 'new_task' | 'monitoring' | 'history' | 'detail' | 'settings';

interface TopBarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ activePage, onNavigate }) => {
  const navItems: Array<{ id: AppPage; label: string }> = [
    { id: 'office', label: 'Virtual Office' },
    { id: 'monitoring', label: 'Monitoring' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <header className="relative z-30 flex items-center justify-between gap-8 border-b border-white/10 bg-[#090D14]/95 px-6 py-3.5">
      <button
        type="button"
        onClick={() => onNavigate('office')}
        className="flex items-center gap-3 font-display text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#A3E635] transition-colors"
      >
        <img
          src="/assets/aistudio/Premium_Floral_A_App_Icon_f70dbcee.png"
          alt="AZRIEL STARTUP Logo"
          className="h-8 w-8 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
        />
        <span>AZRIEL STARTUP</span>
      </button>

      <nav className="flex items-center gap-6 overflow-x-auto">
        {navItems.map((item) => {
          const isActive =
            activePage === item.id || (activePage === 'detail' && item.id === 'history');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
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

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => onNavigate('new_task')}
          className="rounded-lg bg-[#A3E635] px-4 py-2 text-xs font-semibold text-[#090D14] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#bef264] transition-colors focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
        >
          New Task
        </button>
      </div>
    </header>
  );
};

import { Menu, Plus } from 'lucide-react';
import { AppView } from '../types/interview';

interface TopBarProps {
  activeView: AppView;
  onStartNewSession: () => void;
  onOpenMobileMenu: () => void;
}

const VIEW_TITLES: Record<AppView, string> = {
  overview: 'Overview',
  studio: 'Mock Studio',
  history: 'Session History',
  competencies: 'Skill Breakdown',
};

export function TopBar({ activeView, onStartNewSession, onOpenMobileMenu }: TopBarProps) {
  return (
    <header className="h-16 px-4 sm:px-8 flex items-center justify-between gap-8 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 lg:hidden cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap">PrepBench</span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
            {VIEW_TITLES[activeView]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onStartNewSession}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Mock Interview</span>
        </button>
      </div>
    </header>
  );
}

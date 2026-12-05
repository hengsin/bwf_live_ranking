import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemePreference } from '../lib/theme';
import type { ThemePreference } from '../lib/theme';

const OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  icon: typeof Monitor;
}> = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

export function ThemeSelector() {
  const { preference, setPreference } = useThemePreference();

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#f8fafc] dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f]"
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isActive = preference === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setPreference(opt.value)}
            className={`min-h-[38px] lg:min-h-[30px] px-1.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
              isActive
                ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/30 dark:ring-indigo-400/35 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[#eef2ff]/60 dark:hover:bg-[#1a2236]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

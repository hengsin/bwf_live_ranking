import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemePreference } from '../lib/theme';
import type { ThemePreference } from '../lib/theme';
import { useI18n, type TranslationKey } from '../lib/i18n';

const OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  labelKey: TranslationKey;
  icon: typeof Monitor;
}> = [
  { value: 'system', labelKey: 'theme.system', icon: Monitor },
  { value: 'light', labelKey: 'theme.light', icon: Sun },
  { value: 'dark', labelKey: 'theme.dark', icon: Moon },
];

export function ThemeSelector() {
  const { preference, setPreference } = useThemePreference();
  const { t } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-label={t('theme.ariaLabel')}
      className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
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
            className={`min-h-[38px] lg:min-h-[32px] px-2 py-1 rounded-md text-label font-semibold inline-flex items-center justify-center gap-1 transition-[background-color,color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
              isActive
                ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t(opt.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}

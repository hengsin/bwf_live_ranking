import { LOCALE_OPTIONS, useI18n } from '../lib/i18n';

export function LanguageSelector() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-label={t('lang.ariaLabel')}
      className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
    >
      {LOCALE_OPTIONS.map((opt) => {
        const isActive = locale === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={opt.nativeName}
            title={opt.nativeName}
            onClick={() => setLocale(opt.value)}
            className={`min-h-[38px] lg:min-h-[32px] px-1.5 py-1 rounded-md text-label font-semibold inline-flex items-center justify-center transition-[background-color,color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
              isActive
                ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <span>{opt.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

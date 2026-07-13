import type { ReactElement } from 'react';

export interface OrnateDividerProps {
  label?: string;
}

/**
 * Divisor ornamental: linha dourada com losango central e, opcionalmente,
 * um label em caixa alta (Cinzel) ladeado por losangos. Componente estático
 * (sem interatividade/animação), portanto Server Component.
 */
export function OrnateDivider({ label }: OrnateDividerProps): ReactElement {
  return (
    <div
      role="separator"
      aria-label={label}
      data-testid="ornate-divider"
      className="flex items-center gap-3 py-2"
    >
      <span className="h-px flex-1 bg-hextech-gold/60" />
      <span
        aria-hidden="true"
        className="h-2 w-2 rotate-45 border border-hextech-gold bg-hextech-gold/40"
      />
      {label ? (
        <span className="whitespace-nowrap font-display text-xs uppercase tracking-[0.25em] text-hextech-gold">
          {label}
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className="h-2 w-2 rotate-45 border border-hextech-gold bg-hextech-gold/40"
      />
      <span className="h-px flex-1 bg-hextech-gold/60" />
    </div>
  );
}

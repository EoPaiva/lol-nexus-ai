import Image from 'next/image';
import Link from 'next/link';
import type { ReactElement } from 'react';

import type { DashboardMatchItemDto } from '@/lib/api-types';
import { championIconUrl } from '@/lib/ddragon';
import { formatDuration, formatKda, formatRelativeDate } from '@/lib/format';

export interface MatchCardProps {
  match: DashboardMatchItemDto;
}

interface ResultStyle {
  label: string;
  borderColorClass: string;
  ringColorClass: string;
  textColorClass: string;
  glowClass: string;
}

const RESULT_STYLES: Record<'win' | 'loss', ResultStyle> = {
  win: {
    label: 'Vitória',
    borderColorClass: 'border-l-hextech-gold',
    ringColorClass: 'ring-hextech-gold',
    textColorClass: 'text-hextech-gold',
    glowClass: 'hover:shadow-[0_0_18px_var(--color-hextech-gold)]',
  },
  loss: {
    label: 'Derrota',
    borderColorClass: 'border-l-blood',
    ringColorClass: 'ring-blood',
    textColorClass: 'text-blood-bright',
    glowClass: 'hover:shadow-[0_0_18px_var(--color-blood)]',
  },
};

/**
 * Card de uma partida no histórico: link inteiro para o detalhe
 * (`/partida/{matchId}`). Borda esquerda de 3px indica vitória (dourado) ou
 * derrota (carmesim); mesma cor no anel do ícone do campeão. Composto
 * manualmente (em vez de `HextechFrame`) para poder dar largura diferente à
 * borda esquerda sem depender da ordem de geração das classes do Tailwind.
 */
export function MatchCard({ match }: MatchCardProps): ReactElement {
  const style = RESULT_STYLES[match.win ? 'win' : 'loss'];

  return (
    <Link
      href={`/partida/${match.matchId}`}
      data-testid="match-card"
      className={`relative clip-hex block border-y border-r border-l-[3px] border-y-steel/20 border-r-steel/20 bg-panel p-4 transition-all duration-200 hover:-translate-y-0.5 ${style.borderColorClass} ${style.glowClass}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 bg-hextech-gold"
        style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
      />

      <div className="flex items-center gap-4">
        <Image
          src={championIconUrl(match.championName)}
          alt={match.championName}
          width={48}
          height={48}
          className={`rounded-full ring-2 ${style.ringColorClass}`}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-display text-base text-parchment">
              {match.championName}
            </span>
            <span
              className={`shrink-0 font-display text-xs uppercase tracking-[0.15em] ${style.textColorClass}`}
            >
              {style.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-steel">
            <span>
              <span className="text-parchment">
                {formatKda(match.kills, match.deaths, match.assists)}
              </span>{' '}
              <span className="tabular-nums">({match.kda.toFixed(2)})</span>
            </span>
            <span className="tabular-nums">{match.csPerMin.toFixed(1)} CS/min</span>
            <span>{match.queueLabel}</span>
            <span>{formatRelativeDate(match.gameCreation)}</span>
            <span className="tabular-nums">{formatDuration(match.gameDurationSeconds)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

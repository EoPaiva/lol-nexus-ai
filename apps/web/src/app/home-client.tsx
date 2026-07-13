'use client';

import Image from 'next/image';
import { useCallback, useEffect, useState, type ReactElement } from 'react';

import { ApiError, fetchSummary } from '@/lib/api';
import type {
  DashboardRankedDto,
  DashboardSummaryDto,
  PostGameReportDto,
} from '@/lib/api-types';
import { RequireAccount, useAccount, type StoredAccount } from '@/lib/account-context';
import { championIconUrl, katarinaSplashUrl } from '@/lib/ddragon';
import { formatKda, formatPct } from '@/lib/format';
import { Nav } from '@/components/nav';
import { PageTransition } from '@/components/effects/page-transition';
import { KenBurnsSplash } from '@/components/effects/ken-burns-splash';
import { EmberParticles } from '@/components/effects/ember-particles';
import { LoadingDagger } from '@/components/effects/loading-dagger';
import { HextechFrame } from '@/components/hextech/hextech-frame';
import { HextechButton } from '@/components/hextech/hextech-button';
import { OrnateDivider } from '@/components/hextech/ornate-divider';
import { WinrateRing } from '@/components/stats/winrate-ring';
import { RadialGauge } from '@/components/stats/radial-gauge';
import { TrendBadge } from '@/components/stats/trend-badge';
import { AnimatedCounter } from '@/components/stats/animated-counter';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; summary: DashboardSummaryDto };

// Mesma mensagem usada nos dois frames (Performance e Consistência) quando
// `performance` é `null` — ver nota do brief da Task 12: a Consistência
// reaproveita "o mesmo estado vazio do item acima" nesse caso, reservando
// "Dados insuficientes" só para quando `performance` existe mas
// `consistency.hasEnoughData` é `false`.
const NO_PERFORMANCE_MESSAGE = 'Sem dados de performance ainda.';

/**
 * Home do dashboard (`/`): hero com splash da Katarina + winrate, fila de
 * stats (partidas/performance/consistência), última partida e entradas
 * ranqueadas. Protegida por `RequireAccount` — só busca o resumo depois que
 * uma conta está selecionada.
 */
export function HomeClient(): ReactElement {
  return (
    <RequireAccount>
      <HomeContent />
    </RequireAccount>
  );
}

function HomeContent(): ReactElement {
  const { account, clear } = useAccount();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const accountId = account?.id;

  const load = useCallback(() => {
    if (!accountId) {
      return;
    }
    setState({ status: 'loading' });
    fetchSummary(accountId)
      .then((summary) => {
        setState({ status: 'success', summary });
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError
            ? `Não foi possível buscar o resumo (erro ${error.status}).`
            : 'Não foi possível buscar o resumo.';
        setState({ status: 'error', message });
      });
  }, [accountId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!account) {
    // RequireAccount só renderiza este componente depois de hidratar com uma
    // conta selecionada; este branch é só para manter o TypeScript honesto
    // (o tipo de `account` continua `StoredAccount | null`) sem quebrar caso
    // a conta suma entre renders (ex.: logo após `clear()`).
    return <LoadingDagger label="Carregando resumo..." />;
  }

  return (
    <PageTransition>
      <main className="min-h-screen pb-16">
        <Nav />

        {state.status === 'loading' ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <LoadingDagger label="Carregando resumo..." />
          </div>
        ) : null}

        {state.status === 'error' ? (
          <div className="mx-auto flex min-h-[60vh] max-w-[1200px] items-center justify-center px-6">
            <HextechFrame tone="blood" className="max-w-md p-6 text-center">
              <p className="mb-4 text-sm text-parchment">{state.message}</p>
              <HextechButton tone="blood" onClick={load}>
                Tentar novamente
              </HextechButton>
            </HextechFrame>
          </div>
        ) : null}

        {state.status === 'success' ? (
          <div className="flex flex-col gap-10">
            <HeroSection account={account} summary={state.summary} onSwitchAccount={clear} />

            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-6">
              <StatsRow summary={state.summary} />

              <div>
                <OrnateDivider label="Última partida" />
                <LastMatchSection lastMatch={state.summary.lastMatch} />
              </div>

              <div>
                <OrnateDivider label="Ranqueada" />
                <RankedSection ranked={state.summary.ranked} />
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </PageTransition>
  );
}

interface HeroSectionProps {
  account: StoredAccount;
  summary: DashboardSummaryDto;
  onSwitchAccount: () => void;
}

function HeroSection({ account, summary, onSwitchAccount }: HeroSectionProps): ReactElement {
  return (
    <div className="relative h-[380px] w-full overflow-hidden">
      <div className="absolute inset-0">
        <KenBurnsSplash src={katarinaSplashUrl(1)} alt="Katarina" focusY="30%" />
      </div>
      <EmberParticles />

      <div className="relative z-10 mx-auto flex h-full max-w-[1200px] items-center justify-between px-6">
        <div>
          <h1 className="font-display text-[48px] leading-tight text-hextech-gold">
            {account.gameName}
            <span className="text-steel">#{account.tagLine}</span>
          </h1>
          <p className="mt-1 text-sm uppercase tracking-[0.2em] text-steel">{account.region}</p>
          <div className="mt-4">
            <HextechButton href="/login" onClick={onSwitchAccount} tone="blood">
              Trocar conta
            </HextechButton>
          </div>
        </div>

        <WinrateRing winratePct={summary.winratePct} matches={summary.matchesPlayed} />
      </div>
    </div>
  );
}

// Mesma classe usada pelo label interno do RadialGauge (radial-gauge.tsx),
// copiada aqui para os estados "sem dado" dos frames de Performance e
// Consistência: quando o gauge não é renderizado, esse rótulo fixo assume o
// papel que o label interno do gauge teria, mantendo os dois frames
// visualmente distinguíveis (finding do reviewer da Task 12).
function FrameLabel({ children }: { children: string }): ReactElement {
  return (
    <span className="text-center text-[0.65rem] uppercase tracking-[0.15em] text-steel">
      {children}
    </span>
  );
}

function StatsRow({ summary }: { summary: DashboardSummaryDto }): ReactElement {
  const { matchesPlayed, performance } = summary;

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
      <HextechFrame className="flex flex-col items-center justify-center gap-2 p-6">
        <span className="font-display text-4xl text-hextech-gold">
          <AnimatedCounter value={matchesPlayed} />
        </span>
        <span className="text-xs uppercase tracking-[0.2em] text-steel">Partidas</span>
      </HextechFrame>

      <HextechFrame className="flex flex-col items-center justify-center gap-3 p-6">
        {performance ? (
          <>
            <RadialGauge value={performance.avgScore} label="Performance" />
            <TrendBadge
              classification={performance.trend.classification}
              delta={performance.trend.delta}
            />
          </>
        ) : (
          <>
            <FrameLabel>Performance</FrameLabel>
            <p className="text-center text-sm text-steel">{NO_PERFORMANCE_MESSAGE}</p>
          </>
        )}
      </HextechFrame>

      <HextechFrame className="flex flex-col items-center justify-center gap-3 p-6">
        {!performance ? (
          <>
            <FrameLabel>Consistência</FrameLabel>
            <p className="text-center text-sm text-steel">{NO_PERFORMANCE_MESSAGE}</p>
          </>
        ) : performance.consistency.hasEnoughData && performance.consistency.index !== null ? (
          <RadialGauge value={performance.consistency.index} label="Consistência" />
        ) : (
          <>
            <FrameLabel>Consistência</FrameLabel>
            <p className="text-center text-sm text-steel">Dados insuficientes</p>
          </>
        )}
      </HextechFrame>
    </div>
  );
}

function LastMatchSection({ lastMatch }: { lastMatch: PostGameReportDto | null }): ReactElement {
  if (!lastMatch) {
    return (
      <HextechFrame tone="steel" className="p-8 text-center">
        <p className="text-sm text-steel">Nenhuma partida registrada ainda.</p>
      </HextechFrame>
    );
  }

  const tone = lastMatch.win ? 'gold' : 'blood';

  return (
    <HextechFrame tone={tone} glow className="p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Image
            src={championIconUrl(lastMatch.championName)}
            alt={lastMatch.championName}
            width={64}
            height={64}
            className="rounded-full"
          />
          <div>
            <p
              className={`font-display text-2xl ${
                lastMatch.win ? 'text-hextech-gold' : 'text-blood-bright'
              }`}
            >
              {lastMatch.win ? 'Vitória' : 'Derrota'}
            </p>
            <p className="text-parchment">{lastMatch.championName}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase tracking-[0.15em] text-steel">KDA</dt>
            <dd>
              <span className="font-display text-parchment">{lastMatch.kda.toFixed(2)}</span>
              <span className="block text-xs text-steel">
                {formatKda(lastMatch.kills, lastMatch.deaths, lastMatch.assists)}
              </span>
            </dd>
          </div>
          <StatPair label="CS/min" value={lastMatch.csPerMin.toFixed(1)} />
          <StatPair label="Ouro/min" value={lastMatch.goldPerMin.toFixed(0)} />
          <StatPair label="Visão" value={`${lastMatch.visionScore}`} />
          <StatPair label="Participação" value={formatPct(lastMatch.killParticipation * 100)} />
          <StatPair label="Kill streak" value={`${lastMatch.largestKillingSpree}x`} />
        </dl>
      </div>

      <div className="mt-6 flex justify-end">
        <HextechButton
          href={`/partida/${lastMatch.matchId}`}
          tone={tone === 'blood' ? 'blood' : 'gold'}
        >
          Ver detalhes
        </HextechButton>
      </div>
    </HextechFrame>
  );
}

function StatPair({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <div>
      <dt className="text-xs uppercase tracking-[0.15em] text-steel">{label}</dt>
      <dd className="font-display text-parchment">{value}</dd>
    </div>
  );
}

function RankedSection({ ranked }: { ranked: DashboardRankedDto[] }): ReactElement {
  if (ranked.length === 0) {
    return (
      <HextechFrame tone="steel" className="p-6 text-center">
        <p className="text-sm text-steel">Sem entradas ranqueadas.</p>
      </HextechFrame>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {ranked.map((entry) => (
        <HextechFrame key={entry.queueType} className="p-6">
          <p className="text-xs uppercase tracking-[0.2em] text-steel">{entry.queueType}</p>
          <p className="font-display text-xl text-hextech-gold">
            {entry.tier} {entry.rank}
          </p>
          <p className="text-sm text-parchment">{entry.leaguePoints} PDL</p>
          <p className="text-sm text-steel">
            {entry.wins}V - {entry.losses}D
          </p>
        </HextechFrame>
      ))}
    </div>
  );
}

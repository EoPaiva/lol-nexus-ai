'use client';

import Image from 'next/image';
import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';

import { ApiError, fetchMatchDetail } from '@/lib/api';
import type {
  DashboardMatchDetailDto,
  DashboardTimelineDto,
  PostGameReportDto,
  Trend,
} from '@/lib/api-types';
import { RequireAccount, useAccount } from '@/lib/account-context';
import { championIconUrl, katarinaSplashUrl } from '@/lib/ddragon';
import { formatDuration, formatKda, formatRelativeDate } from '@/lib/format';
import { Nav } from '@/components/nav';
import { PageTransition } from '@/components/effects/page-transition';
import { KenBurnsSplash } from '@/components/effects/ken-burns-splash';
import { EmberParticles } from '@/components/effects/ember-particles';
import { LoadingDagger } from '@/components/effects/loading-dagger';
import { HextechFrame } from '@/components/hextech/hextech-frame';
import { HextechButton } from '@/components/hextech/hextech-button';
import { OrnateDivider } from '@/components/hextech/ornate-divider';
import { AnimatedCounter } from '@/components/stats/animated-counter';
import { GoldCurveChart } from '@/components/charts/gold-curve-chart';
import { DamageDistributionBars } from '@/components/charts/damage-distribution-bars';
import { TeamfightStrip } from '@/components/charts/teamfight-strip';

export interface PartidaClientProps {
  matchId: string;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; detail: DashboardMatchDetailDto };

// Texto exigido ao pé da letra pelo brief da Task 14 quando `timeline` vem
// `null` (partida importada antes do sistema de timeline existir).
const TIMELINE_UNAVAILABLE_MESSAGE =
  'Timeline indisponível para esta partida (importada antes do sistema de timeline).';

// Mensagem-chave exigida pelo brief quando `coachAnalysis` vem `null`
// (mesmo texto sugerido no layout da Task 14).
const COACH_UNAVAILABLE_MESSAGE = 'Gere a análise pelo botão no Discord.';

// Mesmo texto de fallback usado pelo embed do Discord (`embed-factory.ts`)
// para uma lista individual (mistakes/strengths/nextSteps) vazia.
const COACH_EMPTY_LIST_MESSAGE = 'Nenhum destaque desta vez.';

const TREND_ARROW: Record<Trend, string> = { up: '↑', down: '↓', stable: '→' };

// 'up' é sempre "melhor que a média" para os 4 campos comparados (kda,
// csPerMin, goldPerMin, visionScore são todos "quanto maior, melhor"), então
// a mesma paleta positivo=dourado / negativo=carmesim / neutro=aço do resto
// do kit se aplica diretamente.
const TREND_TONE_CLASS: Record<Trend, string> = {
  up: 'text-hextech-gold',
  down: 'text-blood-bright',
  stable: 'text-steel',
};

/**
 * Página de detalhe da partida (`/partida/{matchId}`): header de resultado
 * com splash da Katarina, grid de 6 stats (com comparação histórica quando
 * disponível), timeline (curva de ouro, distribuição de dano, objetivos,
 * teamfights) e análise do coach IA. Protegida por `RequireAccount` — só
 * busca o detalhe depois que uma conta está selecionada.
 */
export function PartidaClient({ matchId }: PartidaClientProps): ReactElement {
  return (
    <RequireAccount>
      <PartidaContent matchId={matchId} />
    </RequireAccount>
  );
}

function PartidaContent({ matchId }: PartidaClientProps): ReactElement {
  const { account } = useAccount();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const accountId = account?.id;

  const load = useCallback(() => {
    if (!accountId) {
      return;
    }
    setState({ status: 'loading' });
    fetchMatchDetail(matchId, accountId)
      .then((detail) => {
        setState({ status: 'success', detail });
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError
            ? `Não foi possível buscar a partida (erro ${error.status}).`
            : 'Não foi possível buscar a partida.';
        setState({ status: 'error', message });
      });
  }, [accountId, matchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!account) {
    // RequireAccount só renderiza este componente depois de hidratar com uma
    // conta selecionada; este branch mantém o TypeScript honesto (o tipo de
    // `account` continua `StoredAccount | null`) sem quebrar caso a conta
    // suma entre renders.
    return <LoadingDagger label="Carregando partida..." />;
  }

  return (
    <PageTransition>
      <main className="min-h-screen pb-16">
        <Nav />

        <div className="mx-auto w-full max-w-[1200px] px-6 pt-6">
          <HextechButton href="/historico" tone="gold">
            ← Histórico
          </HextechButton>
        </div>

        {state.status === 'loading' ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <LoadingDagger label="Carregando partida..." />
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
            <ResultHeader detail={state.detail} />

            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-6">
              <StatsGrid report={state.detail.report} />

              <TimelineSection
                timeline={state.detail.timeline}
                gameDurationSeconds={state.detail.gameDurationSeconds}
              />

              <CoachSection coachAnalysis={state.detail.coachAnalysis} />
            </div>
          </div>
        ) : null}
      </main>
    </PageTransition>
  );
}

function ResultHeader({ detail }: { detail: DashboardMatchDetailDto }): ReactElement {
  const { report, gameCreation, gameDurationSeconds, queueLabel } = detail;
  const tone = report.win ? 'gold' : 'blood';
  const resultLabel = report.win ? 'VITÓRIA' : 'DERROTA';
  const resultColorClass = report.win ? 'text-hextech-gold' : 'text-blood-bright';
  const glowStyle = {
    textShadow: report.win
      ? '0 0 32px var(--color-hextech-gold)'
      : '0 0 32px var(--color-blood)',
  };

  return (
    <div
      data-testid="result-header"
      data-tone={tone}
      className="relative h-[320px] w-full overflow-hidden"
    >
      <div className="absolute inset-0">
        <KenBurnsSplash src={katarinaSplashUrl(2)} alt="Katarina" focusY="25%" />
      </div>
      <EmberParticles />

      <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col items-center justify-center gap-4 px-6 text-center">
        <h1
          className={`font-display text-[56px] uppercase leading-none tracking-[0.08em] sm:text-[72px] ${resultColorClass}`}
          style={glowStyle}
        >
          {resultLabel}
        </h1>

        <div className="flex items-center gap-3">
          <Image
            src={championIconUrl(report.championName)}
            alt={report.championName}
            width={56}
            height={56}
            className="rounded-full"
          />
          <span className="font-display text-xl text-parchment">{report.championName}</span>
        </div>

        <p className="text-sm uppercase tracking-[0.2em] text-steel">
          {queueLabel} · {formatDuration(gameDurationSeconds)} · {formatRelativeDate(gameCreation)}
        </p>
      </div>
    </div>
  );
}

interface StatComparison {
  average: number;
  trend: Trend;
  formatAverage: (value: number) => string;
}

interface StatFrameProps {
  label: string;
  value: number;
  decimals?: number;
  suffix?: string;
  belowValue?: ReactNode;
  comparison?: StatComparison;
}

function StatFrame({
  label,
  value,
  decimals,
  suffix,
  belowValue,
  comparison,
}: StatFrameProps): ReactElement {
  return (
    <HextechFrame className="flex flex-col items-center justify-center gap-2 p-5 text-center">
      <span className="text-xs uppercase tracking-[0.2em] text-steel">{label}</span>
      <span className="font-display text-2xl text-hextech-gold">
        <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
      </span>
      {belowValue}
      {comparison ? (
        <p className={`text-xs ${TREND_TONE_CLASS[comparison.trend]}`}>
          {`${TREND_ARROW[comparison.trend]} média: ${comparison.formatAverage(comparison.average)}`}
        </p>
      ) : null}
    </HextechFrame>
  );
}

function StatsGrid({ report }: { report: PostGameReportDto }): ReactElement {
  const comparison = report.comparison;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      <StatFrame
        label="KDA"
        value={report.kda}
        decimals={2}
        belowValue={
          <span className="text-xs text-steel">
            {formatKda(report.kills, report.deaths, report.assists)}
          </span>
        }
        comparison={
          comparison
            ? {
                average: comparison.kda.average,
                trend: comparison.kda.trend,
                formatAverage: (n) => n.toFixed(2),
              }
            : undefined
        }
      />
      <StatFrame
        label="CS/min"
        value={report.csPerMin}
        decimals={1}
        comparison={
          comparison
            ? {
                average: comparison.csPerMin.average,
                trend: comparison.csPerMin.trend,
                formatAverage: (n) => n.toFixed(1),
              }
            : undefined
        }
      />
      <StatFrame
        label="Gold/min"
        value={report.goldPerMin}
        decimals={0}
        comparison={
          comparison
            ? {
                average: comparison.goldPerMin.average,
                trend: comparison.goldPerMin.trend,
                formatAverage: (n) => n.toFixed(0),
              }
            : undefined
        }
      />
      <StatFrame
        label="Visão"
        value={report.visionScore}
        decimals={0}
        comparison={
          comparison
            ? {
                average: comparison.visionScore.average,
                trend: comparison.visionScore.trend,
                formatAverage: (n) => n.toFixed(1),
              }
            : undefined
        }
      />
      <StatFrame
        label="Participação"
        value={report.killParticipation * 100}
        decimals={0}
        suffix="%"
      />
      <StatFrame label="Kill Streak" value={report.largestKillingSpree} decimals={0} suffix="x" />
    </div>
  );
}

interface TimelineSectionProps {
  timeline: DashboardTimelineDto | null;
  gameDurationSeconds: number;
}

function TimelineSection({ timeline, gameDurationSeconds }: TimelineSectionProps): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <OrnateDivider label="LINHA DO TEMPO" />

      {timeline ? (
        <>
          <HextechFrame className="p-6">
            <h3 className="mb-4 font-display text-xs uppercase tracking-[0.2em] text-hextech-gold">
              Curva de Ouro
            </h3>
            <GoldCurveChart curve={timeline.goldCurve} />
          </HextechFrame>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <HextechFrame className="p-6">
              <h3 className="mb-4 font-display text-xs uppercase tracking-[0.2em] text-hextech-gold">
                Distribuição de Dano
              </h3>
              <DamageDistributionBars distribution={timeline.damageDistribution} />
            </HextechFrame>

            <HextechFrame className="p-6">
              <h3 className="mb-4 font-display text-xs uppercase tracking-[0.2em] text-hextech-gold">
                Objetivos
              </h3>
              <ObjectivesList objectives={timeline.objectives} />
            </HextechFrame>
          </div>

          <HextechFrame className="p-6">
            <h3 className="mb-4 font-display text-xs uppercase tracking-[0.2em] text-hextech-gold">
              Teamfights
            </h3>
            <TeamfightStrip
              teamfights={timeline.teamfights}
              gameDurationSeconds={gameDurationSeconds}
            />
          </HextechFrame>
        </>
      ) : (
        <HextechFrame tone="steel" className="p-6 text-center">
          <p className="text-sm text-steel">{TIMELINE_UNAVAILABLE_MESSAGE}</p>
        </HextechFrame>
      )}
    </div>
  );
}

function ObjectivesList({
  objectives,
}: {
  objectives: DashboardTimelineDto['objectives'];
}): ReactElement {
  const items: Array<{ key: string; label: string; value: number }> = [
    { key: 'dragons', label: 'Dragões', value: objectives.dragons },
    { key: 'barons', label: 'Barões', value: objectives.barons },
    { key: 'heralds', label: 'Arautos', value: objectives.heralds },
    { key: 'towers', label: 'Torres', value: objectives.towers },
    { key: 'inhibitors', label: 'Inibidores', value: objectives.inhibitors },
  ];

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {items.map((item) => (
          <div key={item.key} className="flex flex-col items-center gap-1">
            <dt className="text-center text-[0.65rem] uppercase tracking-[0.1em] text-steel">
              {item.label}
            </dt>
            <dd
              data-testid={`objective-${item.key}`}
              className="font-display text-xl text-parchment"
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {objectives.soul ? (
        <div className="flex justify-center">
          <span
            data-testid="objective-soul"
            className="clip-hex inline-flex items-center gap-2 border border-hextech-gold bg-hextech-gold/10 px-4 py-1 font-display text-xs uppercase tracking-[0.2em] text-hextech-gold"
          >
            ALMA
          </span>
        </div>
      ) : null}
    </div>
  );
}

function CoachSection({
  coachAnalysis,
}: {
  coachAnalysis: DashboardMatchDetailDto['coachAnalysis'];
}): ReactElement {
  if (!coachAnalysis) {
    return (
      <HextechFrame tone="steel" className="p-6 text-center">
        <p className="text-sm text-steel">{COACH_UNAVAILABLE_MESSAGE}</p>
      </HextechFrame>
    );
  }

  return (
    <HextechFrame tone="blood" className="p-6">
      <h2 className="font-display text-lg uppercase tracking-[0.15em] text-blood-bright">
        🧠 ANÁLISE DO COACH
      </h2>
      <p className="mt-3 text-base text-parchment">{coachAnalysis.summary}</p>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        <CoachColumn tone="blood" label="Erros" items={coachAnalysis.mistakes} />
        <CoachColumn tone="gold" label="Acertos" items={coachAnalysis.strengths} />
        <CoachColumn tone="steel" label="Próximos passos" items={coachAnalysis.nextSteps} />
      </div>
    </HextechFrame>
  );
}

type CoachColumnTone = 'blood' | 'gold' | 'steel';

const COACH_COLUMN_TEXT_CLASS: Record<CoachColumnTone, string> = {
  blood: 'text-blood-bright',
  gold: 'text-hextech-gold',
  steel: 'text-steel',
};

interface CoachColumnProps {
  tone: CoachColumnTone;
  label: string;
  items: string[];
}

function CoachColumn({ tone, label, items }: CoachColumnProps): ReactElement {
  return (
    <div>
      <h3
        className={`font-display text-xs uppercase tracking-[0.2em] ${COACH_COLUMN_TEXT_CLASS[tone]}`}
      >
        {label}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-steel">{COACH_EMPTY_LIST_MESSAGE}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 text-sm text-parchment">
          {items.map((item, index) => (
            <li key={index}>• {item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

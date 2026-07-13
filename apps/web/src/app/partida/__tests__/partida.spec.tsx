import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

import type { DashboardMatchDetailDto } from '@/lib/api-types';
import { AccountProvider, type StoredAccount } from '@/lib/account-context';
import { ApiError, fetchMatchDetail } from '@/lib/api';
import { formatDuration, formatKda, formatRelativeDate } from '@/lib/format';

import { PartidaClient } from '../[matchId]/partida-client';

// Same next/navigation mock pattern used in app/__tests__/home.spec.tsx and
// app/historico/__tests__/historico.spec.tsx: RequireAccount needs
// useRouter, PageTransition needs usePathname, and HextechButton renders
// internal links via next/link ("← Histórico") which also relies on the
// router context being mocked. `matchId` is passed to PartidaClient as a
// prop (resolved server-side in page.tsx from Next 15's Promise<params>),
// so no `useParams` mock is needed here.
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(
    (): MockRouter => ({
      push: vi.fn(),
    })
  ),
  usePathname: () => '/partida/NA1_5566778899',
}));

// Same pattern used in the other page specs: only `fetchMatchDetail` is
// faked, `ApiError` keeps its real implementation so `error instanceof
// ApiError` inside partida-client still holds.
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchMatchDetail: vi.fn(),
  };
});

const mockFetchMatchDetail = fetchMatchDetail as unknown as ReturnType<typeof vi.fn>;

// AnimatedCounter probes `prefers-reduced-motion` via window.matchMedia on
// mount and, when it matches, renders its final value immediately instead
// of animating (same helper pattern as app/__tests__/home.spec.tsx). This
// suite cares about data mapping, not the counting animation itself.
function createMatchMediaMock(matches: boolean): (query: string) => MediaQueryList {
  return (query: string): MediaQueryList => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}

const originalMatchMedia = window.matchMedia;

const ACCOUNT: StoredAccount = {
  id: 'acc-1',
  gameName: 'Katarina',
  tagLine: 'BR1',
  region: 'br1',
};

const MATCH_ID = 'NA1_5566778899';

// Fixtures use non-round numbers throughout (kda, csPerMin, goldPerMin,
// comparison averages, damage split) so a field-swap mapping bug would not
// be masked by a coincidentally-matching rounded value.
const GAME_CREATION = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(); // "há 2 dias"

const FULL_DETAIL: DashboardMatchDetailDto = {
  report: {
    matchId: MATCH_ID,
    win: true,
    championName: 'Katarina',
    summonerName: 'Katarina#BR1',
    profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/588.png',
    kills: 9,
    deaths: 4,
    assists: 13,
    kda: 5.42,
    csPerMin: 7.83,
    goldPerMin: 456.7,
    visionScore: 41,
    killParticipation: 0.712,
    largestKillingSpree: 7,
    comparison: {
      sampleSize: 12,
      kda: { average: 4.08, trend: 'up' },
      csPerMin: { average: 6.87, trend: 'down' },
      goldPerMin: { average: 410.2, trend: 'stable' },
      visionScore: { average: 35.64, trend: 'up' },
    },
  },
  gameCreation: GAME_CREATION,
  gameDurationSeconds: 1834, // 30:34
  queueLabel: 'Ranked Solo/Duo',
  timeline: {
    goldCurve: [
      { timestamp: 0, totalGold: 500, xp: 0, level: 1 },
      { timestamp: 60000, totalGold: 1200, xp: 400, level: 2 },
      { timestamp: 120000, totalGold: 3500, xp: 900, level: 4 },
    ],
    csCurve: [
      { timestamp: 0, cs: 0 },
      { timestamp: 60000, cs: 8 },
      { timestamp: 120000, cs: 17 },
    ],
    damageDistribution: { physical: 32000, magic: 18000, true: 4000 },
    teamfights: [
      {
        startTimestamp: 300000, // 05:00
        endTimestamp: 320000,
        kills: 3,
        participated: true,
        killsByTeam: { 100: 3, 200: 1 },
      },
      {
        startTimestamp: 900000, // 15:00
        endTimestamp: 920000,
        kills: 2,
        participated: false,
        killsByTeam: { 100: 0, 200: 2 },
      },
    ],
    objectives: { dragons: 4, barons: 1, heralds: 2, towers: 9, inhibitors: 3, soul: true },
  },
  coachAnalysis: {
    summary: 'Você dominou o meio-game mas morreu demais sozinho no late.',
    mistakes: ['Split push sem visão', 'Morreu isolado 2x'],
    strengths: ['Excelente controle de wave', 'Boa participação em teamfights'],
    nextSteps: ['Comprar Control Ward antes do 15 min', 'Agrupar com o time no late'],
  },
};

/** Renders PartidaClient wrapped in the real AccountProvider, with an account pre-selected via localStorage (same hydration-from-storage pattern used in home.spec.tsx). */
function renderPartida(matchId: string = MATCH_ID): void {
  localStorage.setItem('nexus.account', JSON.stringify(ACCOUNT));
  render(
    <AccountProvider>
      <PartidaClient matchId={matchId} />
    </AccountProvider>
  );
}

describe('PartidaClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.matchMedia = createMatchMediaMock(true);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('renders a full match detail with correctly mapped stats, timeline and coach analysis', async () => {
    mockFetchMatchDetail.mockResolvedValueOnce(FULL_DETAIL);

    renderPartida();

    await waitFor(() => {
      expect(mockFetchMatchDetail).toHaveBeenCalledWith(MATCH_ID, 'acc-1');
    });

    // Result header: outcome, champion, duration, relative date, queue.
    await waitFor(() => {
      expect(screen.getByText('VITÓRIA')).toBeInTheDocument();
    });
    expect(screen.queryByText('DERROTA')).not.toBeInTheDocument();
    expect(screen.getByTestId('result-header')).toHaveAttribute('data-tone', 'gold');
    expect(screen.getAllByText('Katarina').length).toBeGreaterThan(0);
    // Duration, queue label and relative date are all rendered together in
    // one line ("Ranked Solo/Duo · 30:34 · há 2 dias"), so these are
    // substring matches (`exact: false`) rather than exact text-node matches.
    expect(screen.getByText(formatDuration(1834), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(formatRelativeDate(GAME_CREATION), { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Ranked Solo/Duo', { exact: false })).toBeInTheDocument();

    // Stats grid: KDA (value + k/d/a string + comparison), CS/min, Gold/min,
    // Vision, KP, Kill Streak. Every AnimatedCounter settles its
    // `prefers-reduced-motion` effect (and jumps straight to its final
    // value) across a couple of batched re-renders, so the numeric
    // assertions are grouped into a single `waitFor` that retries as a
    // whole rather than assuming one value settling implies the rest have
    // too (same pattern as app/__tests__/home.spec.tsx).
    await waitFor(() => {
      expect(screen.getByText('5.42')).toBeInTheDocument();
      expect(screen.getByText('7.8')).toBeInTheDocument();
      expect(screen.getByText('457')).toBeInTheDocument();
      expect(screen.getByText('41')).toBeInTheDocument();
      expect(screen.getByText('71%')).toBeInTheDocument();
      expect(screen.getByText('7x')).toBeInTheDocument();
    });

    expect(screen.getByText(formatKda(9, 4, 13))).toBeInTheDocument();
    expect(screen.getByText('↑ média: 4.08')).toBeInTheDocument();
    expect(screen.getByText('↓ média: 6.9')).toBeInTheDocument();
    expect(screen.getByText('→ média: 410')).toBeInTheDocument();
    expect(screen.getByText('↑ média: 35.6')).toBeInTheDocument();

    // Timeline: gold curve chart, damage distribution bars (exact
    // percentages), objectives (per-field values + soul badge), teamfights.
    expect(screen.getByTestId('gold-curve-chart')).toBeInTheDocument();

    expect(screen.getByTestId('damage-distribution-bars')).toBeInTheDocument();
    expect(screen.getByTestId('damage-bar-pct-physical')).toHaveTextContent('59%');
    expect(screen.getByTestId('damage-bar-pct-magic')).toHaveTextContent('33%');
    expect(screen.getByTestId('damage-bar-pct-true')).toHaveTextContent('7%');

    expect(screen.getByTestId('objective-dragons')).toHaveTextContent('4');
    expect(screen.getByTestId('objective-barons')).toHaveTextContent('1');
    expect(screen.getByTestId('objective-heralds')).toHaveTextContent('2');
    expect(screen.getByTestId('objective-towers')).toHaveTextContent('9');
    expect(screen.getByTestId('objective-inhibitors')).toHaveTextContent('3');
    expect(screen.getByText('ALMA')).toBeInTheDocument();

    expect(screen.getByTestId('teamfight-strip')).toBeInTheDocument();
    const markers = screen.getAllByTestId('teamfight-marker');
    expect(markers).toHaveLength(2);
    // Same pattern as components/charts/__tests__/charts.spec.tsx: the
    // marker's accessible label is a nested SVG <title>, not a `title`
    // attribute, so it's read via `querySelector` rather than `getByTitle`.
    expect(markers[0]?.querySelector('title')).toHaveTextContent('3 abates · 05:00');
    expect(markers[1]?.querySelector('title')).toHaveTextContent('2 abates · 15:00');

    // Coach IA: summary + all three columns.
    expect(screen.getByText('🧠 ANÁLISE DO COACH')).toBeInTheDocument();
    expect(
      screen.getByText('Você dominou o meio-game mas morreu demais sozinho no late.')
    ).toBeInTheDocument();
    expect(screen.getByText('• Split push sem visão')).toBeInTheDocument();
    expect(screen.getByText('• Morreu isolado 2x')).toBeInTheDocument();
    expect(screen.getByText('• Excelente controle de wave')).toBeInTheDocument();
    expect(screen.getByText('• Boa participação em teamfights')).toBeInTheDocument();
    expect(screen.getByText('• Comprar Control Ward antes do 15 min')).toBeInTheDocument();
    expect(screen.getByText('• Agrupar com o time no late')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: '← Histórico' })).toHaveAttribute(
      'href',
      '/historico'
    );
  });

  it('hides the timeline charts and shows the exact unavailability notice when timeline is null', async () => {
    mockFetchMatchDetail.mockResolvedValueOnce({ ...FULL_DETAIL, timeline: null });

    renderPartida();

    await waitFor(() => {
      expect(screen.getByText('VITÓRIA')).toBeInTheDocument();
    });

    expect(
      screen.getByText(
        'Timeline indisponível para esta partida (importada antes do sistema de timeline).'
      )
    ).toBeInTheDocument();

    expect(screen.queryByTestId('gold-curve-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('damage-distribution-bars')).not.toBeInTheDocument();
    expect(screen.queryByTestId('teamfight-strip')).not.toBeInTheDocument();
    expect(screen.queryByText('ALMA')).not.toBeInTheDocument();

    // Coach analysis is unaffected by a missing timeline.
    expect(screen.getByText('🧠 ANÁLISE DO COACH')).toBeInTheDocument();
  });

  it('hides the coach columns and shows the Discord-button notice when coachAnalysis is null', async () => {
    mockFetchMatchDetail.mockResolvedValueOnce({ ...FULL_DETAIL, coachAnalysis: null });

    renderPartida();

    await waitFor(() => {
      expect(screen.getByText('VITÓRIA')).toBeInTheDocument();
    });

    expect(screen.getByText('Gere a análise pelo botão no Discord.')).toBeInTheDocument();

    expect(screen.queryByText('🧠 ANÁLISE DO COACH')).not.toBeInTheDocument();
    expect(screen.queryByText('Erros')).not.toBeInTheDocument();
    expect(screen.queryByText('Acertos')).not.toBeInTheDocument();
    expect(screen.queryByText('Próximos passos')).not.toBeInTheDocument();

    // Timeline is unaffected by a missing coach analysis.
    expect(screen.getByTestId('gold-curve-chart')).toBeInTheDocument();
  });

  it('shows the DERROTA headline in blood tone for a loss', async () => {
    mockFetchMatchDetail.mockResolvedValueOnce({
      ...FULL_DETAIL,
      report: { ...FULL_DETAIL.report, win: false },
    });

    renderPartida();

    await waitFor(() => {
      expect(screen.getByText('DERROTA')).toBeInTheDocument();
    });

    expect(screen.queryByText('VITÓRIA')).not.toBeInTheDocument();
    expect(screen.getByTestId('result-header')).toHaveAttribute('data-tone', 'blood');
  });

  it('shows an error frame with a retry button that re-fetches the match detail', async () => {
    mockFetchMatchDetail.mockRejectedValueOnce(new ApiError(404, 'Not Found'));

    renderPartida();

    await waitFor(() => {
      expect(screen.getByText(/erro 404/)).toBeInTheDocument();
    });

    expect(mockFetchMatchDetail).toHaveBeenCalledTimes(1);

    mockFetchMatchDetail.mockResolvedValueOnce(FULL_DETAIL);

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(mockFetchMatchDetail).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(screen.getByText('VITÓRIA')).toBeInTheDocument();
    });
  });
});

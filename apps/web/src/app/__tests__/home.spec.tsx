import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import type { DashboardSummaryDto } from '@/lib/api-types';
import { AccountProvider, type StoredAccount } from '@/lib/account-context';
import { ApiError, fetchSummary } from '@/lib/api';

import { HomeClient } from '../home-client';

// Same next/navigation mock pattern used in components/__tests__/hextech.spec.tsx:
// RequireAccount needs useRouter, PageTransition needs usePathname, and
// HextechButton renders internal links via next/link ("Trocar conta", "Ver
// detalhes") which also relies on the router context being mocked.
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(
    (): MockRouter => ({
      push: vi.fn(),
    })
  ),
  usePathname: () => '/',
}));

// Same pattern used in login/__tests__/login.spec.tsx: only `fetchSummary` is
// faked, `ApiError` keeps its real implementation so `error instanceof
// ApiError` inside home-client still holds.
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchSummary: vi.fn(),
  };
});

const mockFetchSummary = fetchSummary as unknown as ReturnType<typeof vi.fn>;

// AnimatedCounter/WinrateRing/RadialGauge all probe `prefers-reduced-motion`
// via window.matchMedia on mount and, when it matches, render their final
// value immediately instead of animating (same helper pattern as
// components/stats/__tests__/stats.spec.tsx). Forcing it on for this whole
// file keeps assertions about the fetched numbers fast and deterministic —
// this suite cares about data mapping, not the animation itself (already
// covered by stats.spec.tsx).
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

const FULL_SUMMARY: DashboardSummaryDto = {
  account: {
    id: 'acc-1',
    gameName: 'Katarina',
    tagLine: 'BR1',
    region: 'br1',
    profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/588.png',
  },
  matchesPlayed: 17,
  winratePct: 63.5,
  ranked: [
    {
      queueType: 'RANKED_SOLO_5x5',
      tier: 'DIAMOND',
      rank: 'II',
      leaguePoints: 47,
      wins: 82,
      losses: 61,
    },
  ],
  performance: {
    avgScore: 74,
    consistency: { hasEnoughData: true, index: 68 },
    trend: { classification: 'subindo', delta: 5.2 },
  },
  lastMatch: {
    matchId: 'NA1_4455667788',
    win: true,
    championName: 'Katarina',
    summonerName: 'Katarina#BR1',
    profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/588.png',
    kills: 11,
    deaths: 3,
    assists: 7,
    kda: 6.33,
    csPerMin: 7.83,
    goldPerMin: 412.6,
    visionScore: 34,
    killParticipation: 0.634,
    largestKillingSpree: 6,
    comparison: null,
  },
};

/** Renders HomeClient wrapped in the real AccountProvider, with an account pre-selected via localStorage (same hydration-from-storage pattern used in account-context.spec.tsx). */
function renderHome(): void {
  localStorage.setItem('nexus.account', JSON.stringify(ACCOUNT));
  render(
    <AccountProvider>
      <HomeClient />
    </AccountProvider>
  );
}

describe('HomeClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.matchMedia = createMatchMediaMock(true);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('renders the fetched summary numbers correctly (matches, winrate, performance, last match)', async () => {
    mockFetchSummary.mockResolvedValueOnce(FULL_SUMMARY);

    renderHome();

    // All the animated stat components (AnimatedCounter/WinrateRing/
    // RadialGauge/TrendBadge) settle their `prefers-reduced-motion` effects
    // together across a couple of batched re-renders, so every numeric
    // assertion is grouped into a single `waitFor` that retries as a whole
    // until the entire tree has stabilized, rather than assuming any one
    // value settling implies the rest have too.
    await waitFor(() => {
      // matchesPlayed (17) feeds both the "Partidas" AnimatedCounter and the
      // WinrateRing's match count — asserting both catches a field swap.
      expect(screen.getByText('17 partidas')).toBeInTheDocument();
      expect(screen.getAllByText('17').length).toBeGreaterThan(0);

      // winratePct (63.5) is rendered by WinrateRing's AnimatedCounter with
      // decimals=0, which rounds to "64%" (63.5.toFixed(0) === "64" in JS).
      expect(screen.getByTestId('winrate-ring')).toHaveTextContent('64%');

      // Performance: avgScore (74) via RadialGauge + trend badge ("Subindo",
      // delta 5.2 exposed through the title attribute).
      expect(screen.getByText('74')).toBeInTheDocument();
      expect(screen.getByTestId('trend-badge')).toHaveTextContent('Subindo');
      expect(screen.getByTestId('trend-badge')).toHaveAttribute('title', '5.2');

      // Consistência: index (68).
      expect(screen.getByText('68')).toBeInTheDocument();
    });

    // Ranked entry.
    expect(screen.getByText('RANKED_SOLO_5x5')).toBeInTheDocument();
    expect(screen.getByText('DIAMOND II')).toBeInTheDocument();
    expect(screen.getByText('47 PDL')).toBeInTheDocument();
    expect(screen.getByText('82V - 61D')).toBeInTheDocument();

    // Last match: champion, KDA string + numeric ratio, CS/min, gold/min,
    // vision, kill participation, kill streak.
    expect(screen.getByText('Vitória')).toBeInTheDocument();
    expect(screen.getAllByText('Katarina').length).toBeGreaterThan(0);
    expect(screen.getByText('11/3/7')).toBeInTheDocument();
    expect(screen.getByText('6.33')).toBeInTheDocument();
    expect(screen.getByText('7.8')).toBeInTheDocument();
    expect(screen.getByText('413')).toBeInTheDocument();
    expect(screen.getByText('34')).toBeInTheDocument();
    expect(screen.getByText('63%')).toBeInTheDocument();
    expect(screen.getByText('6x')).toBeInTheDocument();

    const detailLink = screen.getByRole('link', { name: 'Ver detalhes' });
    expect(detailLink).toHaveAttribute('href', '/partida/NA1_4455667788');
  });

  it('shows the empty state in both the Performance and Consistência frames when performance is null, without rendering RadialGauge/TrendBadge, and labels each frame so they are distinguishable', async () => {
    mockFetchSummary.mockResolvedValueOnce({ ...FULL_SUMMARY, performance: null });

    renderHome();

    await waitFor(() => {
      expect(screen.getAllByText('Sem dados de performance ainda.')).toHaveLength(2);
    });

    // Both frames show the same empty-state message, so each one must carry
    // its own fixed label (the RadialGauge internal label isn't rendered in
    // this state) so a user can tell Performance and Consistência apart.
    expect(screen.getByText('Performance')).toBeInTheDocument();
    expect(screen.getByText('Consistência')).toBeInTheDocument();

    expect(screen.queryByTestId('radial-gauge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('trend-badge')).not.toBeInTheDocument();
  });

  it('shows "Dados insuficientes" in the Consistência frame when consistency.hasEnoughData is false, without rendering a RadialGauge for it', async () => {
    mockFetchSummary.mockResolvedValueOnce({
      ...FULL_SUMMARY,
      performance: {
        avgScore: 74,
        consistency: { hasEnoughData: false, index: null },
        trend: { classification: 'subindo', delta: 5.2 },
      },
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByText('Dados insuficientes')).toBeInTheDocument();
    });

    // Only one RadialGauge should exist (Performance's avgScore); Consistência
    // did not get one since hasEnoughData is false.
    expect(screen.getAllByTestId('radial-gauge')).toHaveLength(1);
  });

  it('shows the empty state in "Última partida" when lastMatch is null, without throwing', async () => {
    mockFetchSummary.mockResolvedValueOnce({ ...FULL_SUMMARY, lastMatch: null });

    renderHome();

    await waitFor(() => {
      expect(screen.getByText('Nenhuma partida registrada ainda.')).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: 'Ver detalhes' })).not.toBeInTheDocument();
  });

  it('shows an error frame with a retry button that re-fetches the summary', async () => {
    mockFetchSummary.mockRejectedValueOnce(new ApiError(500, 'Internal Server Error'));

    renderHome();

    await waitFor(() => {
      expect(screen.getByText(/erro 500/)).toBeInTheDocument();
    });

    expect(mockFetchSummary).toHaveBeenCalledTimes(1);
    expect(mockFetchSummary).toHaveBeenCalledWith('acc-1');

    mockFetchSummary.mockResolvedValueOnce(FULL_SUMMARY);

    const retryButton = screen.getByRole('button', { name: 'Tentar novamente' });
    retryButton.click();

    await waitFor(() => {
      expect(mockFetchSummary).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(screen.getByText('17 partidas')).toBeInTheDocument();
    });
  });
});

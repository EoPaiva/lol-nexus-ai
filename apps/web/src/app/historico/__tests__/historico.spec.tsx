import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';

import type { DashboardMatchesPageDto, DashboardMatchItemDto } from '@/lib/api-types';
import { AccountProvider, type StoredAccount } from '@/lib/account-context';
import { ApiError, fetchMatches } from '@/lib/api';
import { formatDuration, formatKda, formatRelativeDate } from '@/lib/format';

import { HistoricoClient } from '../historico-client';

// Same next/navigation mock pattern used in app/__tests__/home.spec.tsx:
// RequireAccount needs useRouter, PageTransition needs usePathname, and
// HextechButton renders internal links via next/link which also relies on
// the router context being mocked.
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(
    (): MockRouter => ({
      push: vi.fn(),
    })
  ),
  usePathname: () => '/historico',
}));

// Same pattern used in app/__tests__/home.spec.tsx: only `fetchMatches` is
// faked, `ApiError` keeps its real implementation so `error instanceof
// ApiError` inside historico-client still holds.
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchMatches: vi.fn(),
  };
});

const mockFetchMatches = fetchMatches as unknown as ReturnType<typeof vi.fn>;

const ACCOUNT: StoredAccount = {
  id: 'acc-1',
  gameName: 'Katarina',
  tagLine: 'BR1',
  region: 'br1',
};

// Fixtures use non-round numbers on purpose (kda, csPerMin) so a field-swap
// mapping bug in MatchCard would not be masked by a coincidentally-matching
// rounded value.
const MATCH_1: DashboardMatchItemDto = {
  matchId: 'NA1_1111111111',
  championId: 55,
  championName: 'Katarina',
  lane: 'MIDDLE',
  win: true,
  kills: 7,
  deaths: 3,
  assists: 4,
  kda: 11 / 3, // 3.6666... -> "3.67"
  csPerMin: 6.42,
  queueId: 420,
  queueLabel: 'Ranked Solo/Duo',
  gameCreation: new Date().toISOString(),
  gameDurationSeconds: 1927,
};

const MATCH_2: DashboardMatchItemDto = {
  matchId: 'NA1_2222222222',
  championId: 103,
  championName: 'Ahri',
  lane: 'MIDDLE',
  win: false,
  kills: 2,
  deaths: 6,
  assists: 9,
  kda: 11 / 6, // 1.8333... -> "1.83"
  csPerMin: 4.15,
  queueId: 450,
  queueLabel: 'ARAM',
  gameCreation: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  gameDurationSeconds: 1500,
};

const PAGE_1: DashboardMatchesPageDto = {
  items: [MATCH_1, MATCH_2],
  total: 23, // > pageSize (10) so pagination renders, and pageCount === 3
  page: 1,
  pageSize: 10,
};

const EMPTY_PAGE: DashboardMatchesPageDto = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 10,
};

/** Renders HistoricoClient wrapped in the real AccountProvider, with an account pre-selected via localStorage (same hydration-from-storage pattern used in home.spec.tsx). */
function renderHistorico(): void {
  localStorage.setItem('nexus.account', JSON.stringify(ACCOUNT));
  render(
    <AccountProvider>
      <HistoricoClient />
    </AccountProvider>
  );
}

describe('HistoricoClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders match cards from the fetched page with correctly mapped fields', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    expect(mockFetchMatches).toHaveBeenCalledWith('acc-1', { page: 1, pageSize: 10 });

    // Queue labels ("Ranked Solo/Duo"/"ARAM") also appear as <option> text in
    // the FilterBar's queue <select>, so assertions on card content are
    // scoped to each card via `within` to avoid ambiguous matches.
    const links = screen.getAllByTestId('match-card');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/partida/NA1_1111111111');
    expect(links[1]).toHaveAttribute('href', '/partida/NA1_2222222222');

    const card1 = within(links[0] as HTMLElement);
    // Match 1: champion, KDA string + numeric ratio, CS/min, queue label,
    // relative date, duration.
    expect(card1.getByText('Katarina')).toBeInTheDocument();
    expect(card1.getByText(formatKda(7, 3, 4))).toBeInTheDocument();
    expect(card1.getByText(`(${MATCH_1.kda.toFixed(2)})`)).toBeInTheDocument();
    expect(card1.getByText(`${MATCH_1.csPerMin.toFixed(1)} CS/min`)).toBeInTheDocument();
    expect(card1.getByText('Ranked Solo/Duo')).toBeInTheDocument();
    expect(card1.getByText(formatRelativeDate(MATCH_1.gameCreation))).toBeInTheDocument();
    expect(card1.getByText(formatDuration(1927))).toBeInTheDocument();

    const card2 = within(links[1] as HTMLElement);
    // Match 2: champion, KDA, CS/min, queue label — confirms no field bleed
    // between the two cards.
    expect(card2.getByText('Ahri')).toBeInTheDocument();
    expect(card2.getByText(formatKda(2, 6, 9))).toBeInTheDocument();
    expect(card2.getByText(`(${MATCH_2.kda.toFixed(2)})`)).toBeInTheDocument();
    expect(card2.getByText(`${MATCH_2.csPerMin.toFixed(1)} CS/min`)).toBeInTheDocument();
    expect(card2.getByText('ARAM')).toBeInTheDocument();
  });

  it('re-fetches with the new queueId (and resets to page 1) when the queue filter changes', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);
    mockFetchMatches.mockResolvedValueOnce({ ...PAGE_1, page: 1 });

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Fila'), { target: { value: '440' } });

    await waitFor(() => {
      expect(mockFetchMatches).toHaveBeenCalledTimes(2);
    });

    expect(mockFetchMatches).toHaveBeenNthCalledWith(2, 'acc-1', {
      queueId: 440,
      page: 1,
      pageSize: 10,
    });
  });

  it('re-fetches with result=loss when "Derrota" is clicked', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);
    mockFetchMatches.mockResolvedValueOnce({ ...PAGE_1, page: 1 });

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Derrota' }));

    await waitFor(() => {
      expect(mockFetchMatches).toHaveBeenCalledTimes(2);
    });

    expect(mockFetchMatches).toHaveBeenNthCalledWith(2, 'acc-1', {
      result: 'loss',
      page: 1,
      pageSize: 10,
    });
  });

  it('debounces the champion filter by 300ms before re-fetching', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);
    mockFetchMatches.mockResolvedValueOnce({ ...PAGE_1, page: 1 });

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Campeão'), { target: { value: 'Zed' } });

    // Right after typing, the debounce has not elapsed yet — no second call.
    expect(mockFetchMatches).toHaveBeenCalledTimes(1);

    await waitFor(
      () => {
        expect(mockFetchMatches).toHaveBeenCalledTimes(2);
      },
      { timeout: 1000 }
    );

    expect(mockFetchMatches).toHaveBeenNthCalledWith(2, 'acc-1', {
      champion: 'Zed',
      page: 1,
      pageSize: 10,
    });
  });

  it('requests page 2 when the "2" pagination button is clicked', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);
    mockFetchMatches.mockResolvedValueOnce({ ...PAGE_1, page: 2 });

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    await waitFor(() => {
      expect(mockFetchMatches).toHaveBeenCalledTimes(2);
    });

    expect(mockFetchMatches).toHaveBeenNthCalledWith(2, 'acc-1', {
      page: 2,
      pageSize: 10,
    });
  });

  it('marks the active pagination page with aria-current instead of disabling it', async () => {
    mockFetchMatches.mockResolvedValueOnce(PAGE_1);

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    // PAGE_1.total (23) with pageSize 10 => pageCount 3, page 1 is active.
    const activePageButton = screen.getByRole('button', { name: '1' });
    expect(activePageButton).toHaveAttribute('aria-current', 'page');
    // The active page must not use the `disabled` attribute: HextechButton
    // renders `disabled` buttons at 40% opacity (meant for "unavailable",
    // e.g. the ‹/› arrows at the first/last page), which would make the
    // *current* page look faded instead of highlighted, and screen readers
    // announce `disabled` elements as unavailable rather than "current page".
    expect(activePageButton).not.toBeDisabled();
    expect(activePageButton).not.toHaveAttribute('disabled');

    // Non-active page buttons stay plain, clickable HextechButtons.
    const otherPageButton = screen.getByRole('button', { name: '2' });
    expect(otherPageButton).not.toHaveAttribute('aria-current');
    expect(otherPageButton).not.toBeDisabled();
  });

  it('shows the themed empty state when there are no matches', async () => {
    mockFetchMatches.mockResolvedValueOnce(EMPTY_PAGE);

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText('Nenhuma vítima encontrada.')).toBeInTheDocument();
    });

    expect(screen.queryAllByTestId('match-card')).toHaveLength(0);
  });

  it('shows an error frame with a retry button that re-fetches the matches', async () => {
    mockFetchMatches.mockRejectedValueOnce(new ApiError(500, 'Internal Server Error'));

    renderHistorico();

    await waitFor(() => {
      expect(screen.getByText(/erro 500/)).toBeInTheDocument();
    });

    expect(mockFetchMatches).toHaveBeenCalledTimes(1);

    mockFetchMatches.mockResolvedValueOnce(PAGE_1);

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(mockFetchMatches).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });
  });
});

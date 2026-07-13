import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import type { DashboardAccountDto } from '@/lib/api-types';
import { AccountProvider, useAccount, type StoredAccount } from '@/lib/account-context';
import { ApiError, fetchAccounts } from '@/lib/api';

import { LoginClient } from '../login-client';

// Same next/navigation mock pattern used in account-context.spec.tsx.
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(
    (): MockRouter => ({
      push: vi.fn(),
    })
  ),
}));

// Only `fetchAccounts` is faked; `ApiError` keeps its real implementation so
// `error instanceof ApiError` inside LoginClient still holds.
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchAccounts: vi.fn(),
  };
});

const mockFetchAccounts = fetchAccounts as unknown as ReturnType<typeof vi.fn>;

const ACCOUNTS: DashboardAccountDto[] = [
  {
    id: 'acc-1',
    gameName: 'Katarina',
    tagLine: 'BR1',
    region: 'br1',
    profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/588.png',
  },
  {
    id: 'acc-2',
    gameName: 'Talon',
    tagLine: 'NA1',
    region: 'na1',
    profileIconUrl: null,
  },
];

/** Renders LoginClient wrapped in the real AccountProvider, capturing the live account state. */
function renderLoginClient(): { getAccount: () => StoredAccount | null } {
  let captured: StoredAccount | null = null;

  function Capture() {
    const { account } = useAccount();
    captured = account;
    return null;
  }

  render(
    <AccountProvider>
      <Capture />
      <LoginClient />
    </AccountProvider>
  );

  return { getAccount: () => captured };
}

describe('LoginClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders the fetched accounts with gameName#tagLine and region', async () => {
    mockFetchAccounts.mockResolvedValueOnce(ACCOUNTS);

    renderLoginClient();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    expect(screen.getByText('#BR1')).toBeInTheDocument();
    expect(screen.getByText('br1')).toBeInTheDocument();
    expect(screen.getByText('Talon')).toBeInTheDocument();
    expect(screen.getByText('#NA1')).toBeInTheDocument();
    expect(screen.getByText('na1')).toBeInTheDocument();
  });

  it('selects the clicked account and navigates to "/"', async () => {
    mockFetchAccounts.mockResolvedValueOnce(ACCOUNTS);

    const { useRouter } = await import('next/navigation');
    const mockRouter: MockRouter = { push: vi.fn() };
    (useRouter as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockRouter);

    const { getAccount } = renderLoginClient();

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });

    screen.getByText('Katarina').closest('button')?.click();

    await waitFor(() => {
      expect(getAccount()).toEqual({
        id: 'acc-1',
        gameName: 'Katarina',
        tagLine: 'BR1',
        region: 'br1',
      });
    });

    expect(mockRouter.push).toHaveBeenCalledWith('/');
  });

  it('shows a message pointing to /vincular when the account list is empty', async () => {
    mockFetchAccounts.mockResolvedValueOnce([]);

    renderLoginClient();

    await waitFor(() => {
      expect(screen.getByText(/\/vincular/)).toBeInTheDocument();
    });

    expect(screen.getByText(/Nenhuma conta vinculada/)).toBeInTheDocument();
  });

  it('shows an error frame with a retry button that re-fetches accounts', async () => {
    mockFetchAccounts.mockRejectedValueOnce(new ApiError(500, 'Internal Server Error'));

    renderLoginClient();

    await waitFor(() => {
      expect(screen.getByText(/erro 500/)).toBeInTheDocument();
    });

    expect(mockFetchAccounts).toHaveBeenCalledTimes(1);

    mockFetchAccounts.mockResolvedValueOnce(ACCOUNTS);

    const retryButton = screen.getByRole('button', { name: 'Tentar novamente' });
    retryButton.click();

    await waitFor(() => {
      expect(mockFetchAccounts).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(screen.getByText('Katarina')).toBeInTheDocument();
    });
  });
});

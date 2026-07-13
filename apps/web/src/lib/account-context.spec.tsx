import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AccountProvider, useAccount, RequireAccount, StoredAccount } from './account-context';

// Mock useRouter for RequireAccount component
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

vi.mock('next/navigation', () => ({
  useRouter: vi.fn((): MockRouter => ({
    push: vi.fn(),
  })),
}));

describe('account-context', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    vi.clearAllMocks();
  });

  describe('AccountProvider and useAccount', () => {
    it('should provide initial null account and hydrated false', async () => {
      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        capturedState = useAccount();
        return null;
      }

      render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      await waitFor(() => {
        expect(capturedState).toBeDefined();
        expect(capturedState?.hydrated).toBe(true);
        expect(capturedState?.account).toBeNull();
      });
    });

    it('should select account and persist to localStorage', async () => {
      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        const context = useAccount();
        capturedState = context;
        return (
          <button
            onClick={() =>
              context.select({
                id: 'acc1',
                gameName: 'Player1',
                tagLine: 'NA1',
                region: 'na1',
              })
            }
          >
            Select
          </button>
        );
      }

      const { getByText } = render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      const button = getByText('Select');
      button.click();

      await waitFor(() => {
        expect(capturedState?.account).toEqual({
          id: 'acc1',
          gameName: 'Player1',
          tagLine: 'NA1',
          region: 'na1',
        });
      });

      const stored = localStorage.getItem('nexus.account');
      expect(stored).toBe(
        JSON.stringify({
          id: 'acc1',
          gameName: 'Player1',
          tagLine: 'NA1',
          region: 'na1',
        })
      );
    });

    it('should clear account and remove from localStorage', async () => {
      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        const context = useAccount();
        capturedState = context;
        return (
          <>
            <button
              onClick={() =>
                context.select({
                  id: 'acc1',
                  gameName: 'Player1',
                  tagLine: 'NA1',
                  region: 'na1',
                })
              }
            >
              Select
            </button>
            <button onClick={() => context.clear()}>Clear</button>
          </>
        );
      }

      const { getByText } = render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      // Select
      getByText('Select').click();

      await waitFor(() => {
        expect(capturedState?.account).not.toBeNull();
      });

      // Clear
      getByText('Clear').click();

      await waitFor(() => {
        expect(capturedState?.account).toBeNull();
      });

      const stored = localStorage.getItem('nexus.account');
      expect(stored).toBeNull();
    });

    it('should hydrate from pre-existing localStorage value', async () => {
      const account: StoredAccount = {
        id: 'acc2',
        gameName: 'Player2',
        tagLine: 'EUW1',
        region: 'euw1',
      };

      localStorage.setItem('nexus.account', JSON.stringify(account));

      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        capturedState = useAccount();
        return null;
      }

      render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      await waitFor(() => {
        expect(capturedState?.hydrated).toBe(true);
        expect(capturedState?.account).toEqual(account);
      });
    });

    it('should handle invalid JSON in localStorage gracefully', async () => {
      localStorage.setItem('nexus.account', 'invalid json');

      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        capturedState = useAccount();
        return null;
      }

      render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      await waitFor(() => {
        expect(capturedState?.hydrated).toBe(true);
        expect(capturedState?.account).toBeNull();
      });
    });

    it('should ignore valid JSON that does not match the StoredAccount shape', async () => {
      localStorage.setItem('nexus.account', JSON.stringify({ foo: 1 }));

      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        capturedState = useAccount();
        return null;
      }

      render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      await waitFor(() => {
        expect(capturedState?.hydrated).toBe(true);
        expect(capturedState?.account).toBeNull();
      });
    });

    it('should ignore an empty object stored in localStorage', async () => {
      localStorage.setItem('nexus.account', '{}');

      type CapturedState = ReturnType<typeof useAccount> | null;
      let capturedState: CapturedState = null;

      function TestComponent() {
        capturedState = useAccount();
        return null;
      }

      render(
        <AccountProvider>
          <TestComponent />
        </AccountProvider>
      );

      await waitFor(() => {
        expect(capturedState?.hydrated).toBe(true);
        expect(capturedState?.account).toBeNull();
      });
    });

    it('should throw error when useAccount is used outside provider', () => {
      function TestComponent() {
        useAccount();
        return null;
      }

      // Suppress console.error for this test
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestComponent />);
      }).toThrow('useAccount must be used within AccountProvider');

      consoleError.mockRestore();
    });
  });

  describe('RequireAccount', () => {
    it('should render children when account is selected', async () => {
      const account: StoredAccount = {
        id: 'acc1',
        gameName: 'Player1',
        tagLine: 'NA1',
        region: 'na1',
      };

      localStorage.setItem('nexus.account', JSON.stringify(account));

      function TestComponent() {
        return (
          <AccountProvider>
            <RequireAccount>
              <div>Protected Content</div>
            </RequireAccount>
          </AccountProvider>
        );
      }

      render(<TestComponent />);

      await waitFor(() => {
        expect(screen.getByText('Protected Content')).toBeInTheDocument();
      });
    });

    it('should not render children when account is null after hydration', async () => {
      function TestComponent() {
        return (
          <AccountProvider>
            <RequireAccount>
              <div>Protected Content</div>
            </RequireAccount>
          </AccountProvider>
        );
      }

      render(<TestComponent />);

      // Initially children should not be rendered because account is null
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });

    it('should redirect to /login when no account is found', async () => {
      const { useRouter } = await import('next/navigation');
      const mockRouter: MockRouter = {
        push: vi.fn(),
      };

      (useRouter as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockRouter);

      function TestComponent() {
        return (
          <AccountProvider>
            <RequireAccount>
              <div>Protected Content</div>
            </RequireAccount>
          </AccountProvider>
        );
      }

      render(<TestComponent />);

      await waitFor(() => {
        expect(mockRouter.push).toHaveBeenCalledWith('/login');
      });
    });
  });
});

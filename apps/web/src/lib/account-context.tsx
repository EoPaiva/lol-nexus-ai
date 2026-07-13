'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  JSX,
} from 'react';
import { useRouter } from 'next/navigation';

const STORAGE_KEY = 'nexus.account';

export interface StoredAccount {
  id: string;
  gameName: string;
  tagLine: string;
  region: string;
}

interface AccountContextType {
  account: StoredAccount | null;
  hydrated: boolean;
  select: (account: StoredAccount) => void;
  clear: () => void;
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.gameName === 'string' &&
    typeof candidate.tagLine === 'string' &&
    typeof candidate.region === 'string'
  );
}

const AccountContext = createContext<AccountContextType | undefined>(undefined);

export function AccountProvider({ children }: { children: ReactNode }): JSX.Element {
  const [account, setAccount] = useState<StoredAccount | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed: unknown = JSON.parse(stored);
        if (isStoredAccount(parsed)) {
          setAccount(parsed);
        }
        // else: silently ignore malformed stored value (same effect as today's catch-all)
      } catch {
        // Invalid JSON, ignore
      }
    }
    setHydrated(true);
  }, []);

  const select = (newAccount: StoredAccount) => {
    setAccount(newAccount);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newAccount));
  };

  const clear = () => {
    setAccount(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <AccountContext.Provider
      value={{
        account,
        hydrated,
        select,
        clear,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount(): {
  account: StoredAccount | null;
  hydrated: boolean;
  select: (a: StoredAccount) => void;
  clear: () => void;
} {
  const context = useContext(AccountContext);
  if (!context) {
    throw new Error('useAccount must be used within AccountProvider');
  }
  return context;
}

/**
 * Client component that redirects to /login if no account is selected after hydration
 */
export function RequireAccount({ children }: { children: ReactNode }): JSX.Element {
  const router = useRouter();
  const { account, hydrated } = useAccount();

  useEffect(() => {
    if (hydrated && !account) {
      router.push('/login');
    }
  }, [hydrated, account, router]);

  if (!hydrated || !account) {
    return <></>;
  }

  return <>{children}</>;
}

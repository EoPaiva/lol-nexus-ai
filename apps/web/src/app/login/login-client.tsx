'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactElement } from 'react';

import { ApiError, fetchAccounts } from '@/lib/api';
import type { DashboardAccountDto } from '@/lib/api-types';
import { useAccount } from '@/lib/account-context';
import { katarinaSplashUrl, profileIconFallbackUrl } from '@/lib/ddragon';
import { KenBurnsSplash } from '@/components/effects/ken-burns-splash';
import { EmberParticles } from '@/components/effects/ember-particles';
import { LoadingDagger } from '@/components/effects/loading-dagger';
import { HextechFrame } from '@/components/hextech/hextech-frame';
import { HextechButton } from '@/components/hextech/hextech-button';
import { OrnateDivider } from '@/components/hextech/ornate-divider';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; accounts: DashboardAccountDto[] };

/**
 * Tela de "login" de desenvolvimento: em vez de OAuth, lista as contas Riot
 * já vinculadas via `/vincular` no Discord e deixa o jogador escolher qual
 * delas assume no dashboard (persistida em localStorage por `useAccount`).
 */
export function LoginClient(): ReactElement {
  const router = useRouter();
  const { select } = useAccount();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(() => {
    setState({ status: 'loading' });
    fetchAccounts()
      .then((accounts) => {
        setState({ status: 'success', accounts });
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError
            ? `Não foi possível buscar as contas (erro ${error.status}).`
            : 'Não foi possível buscar as contas.';
        setState({ status: 'error', message });
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelect = (account: DashboardAccountDto): void => {
    select({
      id: account.id,
      gameName: account.gameName,
      tagLine: account.tagLine,
      region: account.region,
    });
    router.push('/');
  };

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden">
      <div className="absolute inset-0">
        <KenBurnsSplash src={katarinaSplashUrl(0)} alt="Katarina" focusY="25%" />
      </div>
      <EmberParticles />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-6 px-4 py-16 text-center">
        <div>
          <h1 className="font-display text-4xl uppercase tracking-[0.2em] text-hextech-gold">
            LoL Nexus AI
          </h1>
          <p className="mt-2 font-display text-sm uppercase tracking-[0.15em] text-parchment/80">
            Escolha sua lâmina.
          </p>
        </div>

        <OrnateDivider />

        {state.status === 'loading' ? <LoadingDagger label="Buscando contas..." /> : null}

        {state.status === 'error' ? (
          <HextechFrame tone="blood" className="w-full p-6">
            <p className="mb-4 text-sm text-parchment">{state.message}</p>
            <HextechButton tone="blood" onClick={load}>
              Tentar novamente
            </HextechButton>
          </HextechFrame>
        ) : null}

        {state.status === 'success' && state.accounts.length === 0 ? (
          <HextechFrame tone="steel" className="w-full p-6">
            <p className="text-sm text-parchment">
              Nenhuma conta vinculada ainda. Use{' '}
              <span className="text-hextech-gold">/vincular</span> no Discord para conectar sua
              conta Riot antes de entrar.
            </p>
          </HextechFrame>
        ) : null}

        {state.status === 'success' && state.accounts.length > 0 ? (
          <ul className="flex w-full flex-col gap-3">
            {state.accounts.map((account) => (
              <li key={account.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(account)}
                  className="group block w-full text-left"
                >
                  <HextechFrame
                    tone="blood"
                    glow
                    className="flex items-center gap-4 p-4 transition-transform duration-200 group-hover:-translate-y-0.5"
                  >
                    <Image
                      src={account.profileIconUrl ?? profileIconFallbackUrl()}
                      alt=""
                      width={40}
                      height={40}
                      className="rounded-full"
                    />
                    <span className="flex flex-col items-start">
                      <span className="font-display text-base text-parchment">
                        {account.gameName}
                        <span className="text-steel">#{account.tagLine}</span>
                      </span>
                      <span className="text-xs uppercase tracking-[0.15em] text-steel">
                        {account.region}
                      </span>
                    </span>
                  </HextechFrame>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </main>
  );
}

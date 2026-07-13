'use client';

import { motion } from 'framer-motion';
import { useCallback, useEffect, useState, type ReactElement } from 'react';

import { ApiError, fetchMatches } from '@/lib/api';
import type { DashboardMatchItemDto, DashboardMatchesPageDto } from '@/lib/api-types';
import { RequireAccount, useAccount } from '@/lib/account-context';
import { Nav } from '@/components/nav';
import { PageTransition } from '@/components/effects/page-transition';
import { LoadingDagger } from '@/components/effects/loading-dagger';
import { HextechFrame } from '@/components/hextech/hextech-frame';
import { HextechButton } from '@/components/hextech/hextech-button';
import { OrnateDivider } from '@/components/hextech/ornate-divider';
import { FilterBar, type FilterBarValue } from '@/components/match/filter-bar';
import { MatchCard } from '@/components/match/match-card';

const PAGE_SIZE = 10;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const STAGGER_DELAY_S = 0.05;

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: DashboardMatchesPageDto };

/**
 * Página de histórico (`/historico`): filtros de fila/resultado/campeão,
 * grid de partidas com stagger de entrada e paginação. Protegida por
 * `RequireAccount` — só busca partidas depois que uma conta está
 * selecionada.
 */
export function HistoricoClient(): ReactElement {
  return (
    <RequireAccount>
      <HistoricoContent />
    </RequireAccount>
  );
}

function HistoricoContent(): ReactElement {
  const { account } = useAccount();
  const [filters, setFilters] = useState<FilterBarValue>({});
  const [page, setPage] = useState(1);
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const accountId = account?.id;

  const load = useCallback(() => {
    if (!accountId) {
      return;
    }
    setState({ status: 'loading' });
    fetchMatches(accountId, { ...filters, page, pageSize: PAGE_SIZE })
      .then((data) => {
        setState({ status: 'success', data });
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError
            ? `Não foi possível buscar o histórico (erro ${error.status}).`
            : 'Não foi possível buscar o histórico.';
        setState({ status: 'error', message });
      });
  }, [accountId, filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFilterChange = (next: FilterBarValue): void => {
    setFilters(next);
    setPage(1);
  };

  if (!account) {
    // RequireAccount só renderiza este componente depois de hidratar com uma
    // conta selecionada; este branch mantém o TypeScript honesto (o tipo de
    // `account` continua `StoredAccount | null`) sem quebrar caso a conta
    // suma entre renders.
    return <LoadingDagger label="Carregando histórico..." />;
  }

  return (
    <PageTransition>
      <main className="min-h-screen pb-16">
        <Nav />

        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 py-10">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-[0.1em] text-hextech-gold">
              Histórico
            </h1>
            <OrnateDivider />
          </div>

          <FilterBar value={filters} onChange={handleFilterChange} />

          {state.status === 'loading' ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <LoadingDagger label="Carregando histórico..." />
            </div>
          ) : null}

          {state.status === 'error' ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <HextechFrame tone="blood" className="max-w-md p-6 text-center">
                <p className="mb-4 text-sm text-parchment">{state.message}</p>
                <HextechButton tone="blood" onClick={load}>
                  Tentar novamente
                </HextechButton>
              </HextechFrame>
            </div>
          ) : null}

          {state.status === 'success' ? (
            <>
              <MatchGrid items={state.data.items} />
              {state.data.total > state.data.pageSize ? (
                <Pagination
                  page={page}
                  pageSize={state.data.pageSize}
                  total={state.data.total}
                  onPageChange={setPage}
                />
              ) : null}
            </>
          ) : null}
        </div>
      </main>
    </PageTransition>
  );
}

function MatchGrid({ items }: { items: DashboardMatchItemDto[] }): ReactElement {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(REDUCED_MOTION_QUERY);
    setReducedMotion(mql.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      setReducedMotion(event.matches);
    };

    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  if (items.length === 0) {
    return (
      <HextechFrame tone="steel" className="p-8 text-center">
        <p className="text-sm text-steel">Nenhuma vítima encontrada.</p>
      </HextechFrame>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((match, index) =>
        reducedMotion ? (
          <div key={match.matchId}>
            <MatchCard match={match} />
          </div>
        ) : (
          <motion.div
            key={match.matchId}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * STAGGER_DELAY_S, duration: 0.3 }}
          >
            <MatchCard match={match} />
          </motion.div>
        )
      )}
    </div>
  );
}

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

// `HextechButton` não expõe uma prop de "variante ativa" (nem aceita
// `className` custom para simular uma), então a página atual é renderizada
// como um `<button>` cru com estilo preenchido — mesmo padrão "ativo vs.
// inativo" já usado pelos pills de resultado em `FilterBar`
// (`RESULT_TONE_ACTIVE_CLASS`/`RESULT_TONE_INACTIVE_CLASS`). Isso evita usar
// o atributo HTML `disabled` (que em `HextechButton` carrega `opacity-40` —
// o oposto de "destacada" — e é anunciado por leitores de tela como
// indisponível) só para marcar "esta é a página atual".
const PAGE_NUMBER_BASE_CLASS =
  'clip-hex inline-flex items-center justify-center border px-6 py-2 font-display text-sm uppercase tracking-[0.15em] transition-colors duration-200';
const PAGE_NUMBER_ACTIVE_CLASS = 'cursor-default border-hextech-gold bg-hextech-gold text-abyss';

/**
 * Paginação Hextech (‹ 1 2 3 ›): botões numerados + setas. A página atual é
 * destacada com fundo preenchido e `aria-current="page"` (não `disabled` —
 * ver comentário acima). Ela não tem `onClick`: já está na página exibida,
 * então não há navegação a disparar.
 */
function Pagination({ page, pageSize, total, onPageChange }: PaginationProps): ReactElement {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <nav aria-label="Paginação" className="flex items-center justify-center gap-2">
      <HextechButton tone="gold" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        ‹
      </HextechButton>
      {pages.map((pageNumber) =>
        pageNumber === page ? (
          <button
            key={pageNumber}
            type="button"
            aria-current="page"
            className={[PAGE_NUMBER_BASE_CLASS, PAGE_NUMBER_ACTIVE_CLASS].join(' ')}
          >
            {pageNumber}
          </button>
        ) : (
          <HextechButton key={pageNumber} tone="gold" onClick={() => onPageChange(pageNumber)}>
            {pageNumber}
          </HextechButton>
        )
      )}
      <HextechButton
        tone="gold"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        ›
      </HextechButton>
    </nav>
  );
}

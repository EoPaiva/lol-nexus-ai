import Link from 'next/link';
import type { ReactElement } from 'react';

interface NavLink {
  href: string;
  label: string;
}

const NAV_LINKS: readonly NavLink[] = [
  { href: '/', label: 'Home' },
  { href: '/historico', label: 'Histórico' },
];

/**
 * Nav global do dashboard: link para a Home e para o Histórico, em Cinzel
 * caixa-alta. Sem estado/hooks (navegação client-side já vem de baixo, via
 * `next/link`), então não precisa de `'use client'` — reaproveitado em toda
 * página autenticada do dashboard (Home nesta task, Histórico na próxima).
 */
export function Nav(): ReactElement {
  return (
    <nav data-testid="nav" className="w-full border-b border-hextech-gold/20 bg-panel/60">
      <ul className="mx-auto flex max-w-[1200px] items-center gap-8 px-6 py-4">
        {NAV_LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="font-display text-sm uppercase tracking-[0.2em] text-parchment transition-colors duration-200 hover:text-hextech-gold"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import { HextechFrame } from '../hextech/hextech-frame';
import { HextechButton } from '../hextech/hextech-button';
import { OrnateDivider } from '../hextech/ornate-divider';
import { EmberParticles } from '../effects/ember-particles';
import { KenBurnsSplash } from '../effects/ken-burns-splash';
import { LoadingDagger } from '../effects/loading-dagger';
import { PageTransition } from '../effects/page-transition';

// PageTransition keys its motion.div by the current route (via usePathname) so
// AnimatePresence actually animates on navigation, and HextechButton renders
// internal links via next/link for client-side navigation. Both need Next's
// router context mocked in tests, following the same pattern used for
// next/navigation in account-context.spec.tsx.
interface MockRouter {
  push: ReturnType<typeof vi.fn>;
}

const mockUsePathname = vi.fn<() => string>(() => '/dashboard');

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(
    (): MockRouter => ({
      push: vi.fn(),
    })
  ),
  usePathname: () => mockUsePathname(),
}));

describe('HextechFrame', () => {
  it('renders its children', () => {
    render(
      <HextechFrame>
        <p>Conteúdo do painel</p>
      </HextechFrame>
    );

    expect(screen.getByText('Conteúdo do painel')).toBeInTheDocument();
  });

  it('defaults to tone "gold" and applies the gold border class', () => {
    render(<HextechFrame>Painel</HextechFrame>);

    const frame = screen.getByTestId('hextech-frame');
    expect(frame).toHaveAttribute('data-tone', 'gold');
    expect(frame.className).toContain('border-hextech-gold');
  });

  it('applies the blood border class for tone="blood"', () => {
    render(<HextechFrame tone="blood">Painel</HextechFrame>);

    const frame = screen.getByTestId('hextech-frame');
    expect(frame.className).toContain('border-blood');
  });

  it('applies the steel border class for tone="steel"', () => {
    render(<HextechFrame tone="steel">Painel</HextechFrame>);

    const frame = screen.getByTestId('hextech-frame');
    expect(frame.className).toContain('border-steel');
  });

  it('only applies the tone glow class when glow is true', () => {
    const { rerender } = render(<HextechFrame tone="gold">Painel</HextechFrame>);
    let frame = screen.getByTestId('hextech-frame');
    expect(frame.className).not.toContain('hover:shadow-');

    rerender(
      <HextechFrame tone="gold" glow>
        Painel
      </HextechFrame>
    );
    frame = screen.getByTestId('hextech-frame');
    expect(frame.className).toContain('hover:shadow-');
  });
});

describe('HextechButton', () => {
  it('renders its children and calls onClick as a button by default', () => {
    const onClick = vi.fn();
    render(<HextechButton onClick={onClick}>Confirmar</HextechButton>);

    const button = screen.getByRole('button', { name: 'Confirmar' });
    button.click();

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders as a link when href is provided', () => {
    render(<HextechButton href="/login">Entrar</HextechButton>);

    const link = screen.getByRole('link', { name: 'Entrar' });
    expect(link).toHaveAttribute('href', '/login');
  });

  it('defaults to tone "gold" and applies the gold classes', () => {
    render(<HextechButton>Ação</HextechButton>);

    const button = screen.getByTestId('hextech-button');
    expect(button).toHaveAttribute('data-tone', 'gold');
    expect(button.className).toContain('border-hextech-gold');
  });

  it('applies the blood classes for tone="blood"', () => {
    render(<HextechButton tone="blood">Ação</HextechButton>);

    const button = screen.getByTestId('hextech-button');
    expect(button.className).toContain('border-blood');
  });

  it('renders a disabled button (never a link) when disabled is true, even with href', () => {
    const onClick = vi.fn();
    render(
      <HextechButton href="/login" disabled onClick={onClick}>
        Entrar
      </HextechButton>
    );

    const button = screen.getByRole('button', { name: 'Entrar' });
    expect(button).toBeDisabled();
    button.click();
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('OrnateDivider', () => {
  it('renders without a label', () => {
    render(<OrnateDivider />);

    expect(screen.getByTestId('ornate-divider')).toBeInTheDocument();
  });

  it('renders the label text when provided', () => {
    render(<OrnateDivider label="Histórico" />);

    expect(screen.getByText('Histórico')).toBeInTheDocument();
  });
});

describe('EmberParticles', () => {
  it('renders the default density (24) of particles', () => {
    render(<EmberParticles />);

    expect(screen.getAllByTestId('ember-particle')).toHaveLength(24);
  });

  it('renders exactly `density` particles when customized', () => {
    render(<EmberParticles density={7} />);

    expect(screen.getAllByTestId('ember-particle')).toHaveLength(7);
  });
});

describe('KenBurnsSplash', () => {
  it('renders the image with the given alt text', () => {
    render(<KenBurnsSplash src="/splash/katarina.jpg" alt="Katarina splash art" />);

    expect(screen.getByAltText('Katarina splash art')).toBeInTheDocument();
  });

  it('renders the overlay by default', () => {
    render(<KenBurnsSplash src="/splash/katarina.jpg" alt="Katarina splash art" />);

    expect(screen.getByTestId('ken-burns-overlay')).toBeInTheDocument();
  });

  it('omits the overlay when overlay is false', () => {
    render(<KenBurnsSplash src="/splash/katarina.jpg" alt="Katarina splash art" overlay={false} />);

    expect(screen.queryByTestId('ken-burns-overlay')).not.toBeInTheDocument();
  });
});

describe('LoadingDagger', () => {
  it('shows the default label', () => {
    render(<LoadingDagger />);

    expect(screen.getByText('Afiando as lâminas...')).toBeInTheDocument();
  });

  it('shows a custom label', () => {
    render(<LoadingDagger label="Carregando partidas..." />);

    expect(screen.getByText('Carregando partidas...')).toBeInTheDocument();
  });
});

describe('PageTransition', () => {
  it('renders its children', () => {
    mockUsePathname.mockReturnValue('/dashboard');

    render(
      <PageTransition>
        <p>Página protegida</p>
      </PageTransition>
    );

    expect(screen.getByText('Página protegida')).toBeInTheDocument();
  });

  it('keys the transition wrapper by the current pathname, so route changes remount it', async () => {
    mockUsePathname.mockReturnValue('/dashboard');

    const { rerender } = render(
      <PageTransition>
        <p>Conteúdo inicial</p>
      </PageTransition>
    );

    const firstNode = screen.getByTestId('page-transition');
    expect(firstNode).toHaveAttribute('data-testid', 'page-transition');

    // Simulate a route change: usePathname now returns a different route,
    // and the page renders different content (as a real navigation would).
    mockUsePathname.mockReturnValue('/matches');

    rerender(
      <PageTransition>
        <p>Conteúdo da nova rota</p>
      </PageTransition>
    );

    // AnimatePresence (mode="wait") only animates exit/enter for a *keyed*
    // child that actually unmounts and remounts, and it keeps the exiting
    // node mounted until its exit animation finishes before swapping in the
    // new one. Keying by pathname is what makes that swap happen at all on
    // navigation; without it, AnimatePresence would just re-render the same
    // instance in place and never animate. Waiting here for the eventual
    // DOM-node change (and the new child's text) proves the remount fires.
    await waitFor(
      () => {
        const node = screen.getByTestId('page-transition');
        expect(node).not.toBe(firstNode);
        expect(screen.getByText('Conteúdo da nova rota')).toBeInTheDocument();
      },
      { timeout: 2000 }
    );

    expect(screen.queryByText('Conteúdo inicial')).not.toBeInTheDocument();
  });

  it('reuses the same transition wrapper instance when the pathname does not change', () => {
    mockUsePathname.mockReturnValue('/dashboard');

    const { rerender } = render(
      <PageTransition>
        <p>Conteúdo</p>
      </PageTransition>
    );

    const firstNode = screen.getByTestId('page-transition');

    rerender(
      <PageTransition>
        <p>Conteúdo atualizado</p>
      </PageTransition>
    );

    const secondNode = screen.getByTestId('page-transition');

    expect(secondNode).toBe(firstNode);
  });
});

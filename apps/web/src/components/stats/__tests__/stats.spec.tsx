import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import type { PerformanceTrend } from '@/lib/api-types';

import { AnimatedCounter } from '../animated-counter';
import { WinrateRing } from '../winrate-ring';
import { RadialGauge, gaugeFillColor } from '../radial-gauge';
import { TrendBadge } from '../trend-badge';

// All four stat components probe `window.matchMedia('(prefers-reduced-motion:
// reduce)')` on mount to decide whether to animate. `vitest.setup.ts`
// installs a permanent `matches: false` stand-in (jsdom has no real
// implementation), so tests that need to exercise the reduced-motion branch
// temporarily swap in a custom mock and restore the original afterward.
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

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function mockReducedMotion(matches: boolean): void {
  window.matchMedia = createMatchMediaMock(matches);
}

// framer-motion writes an animated `stroke-dashoffset` either as a plain SVG
// attribute (kebab-case, prop-driven `whileInView`/`initial` animations) or
// via the element's inline `style` (motion-value-bound `style` prop) —
// depending on which API the component uses internally. Reading both covers
// either case without coupling the test to that implementation detail.
function readStrokeDashoffset(el: Element): number {
  const attr = el.getAttribute('stroke-dashoffset');
  if (attr !== null && attr !== '') {
    return Number.parseFloat(attr);
  }
  return Number.parseFloat((el as HTMLElement).style.strokeDashoffset);
}

describe('AnimatedCounter', () => {
  it('starts at 0 and settles at the final integer value', async () => {
    render(<AnimatedCounter value={50} durationMs={300} />);

    expect(screen.getByTestId('animated-counter')).toHaveTextContent('0');

    await waitFor(
      () => {
        expect(screen.getByTestId('animated-counter')).toHaveTextContent('50');
      },
      { timeout: 2000 }
    );
  });

  it('respects `decimals`, settling at the value rounded to that many places', async () => {
    render(<AnimatedCounter value={3.14159} decimals={2} durationMs={200} />);

    await waitFor(
      () => {
        expect(screen.getByTestId('animated-counter')).toHaveTextContent('3.14');
      },
      { timeout: 2000 }
    );
  });

  it('respects `suffix`, settling with the suffix appended to the final value', async () => {
    render(<AnimatedCounter value={75} suffix="%" durationMs={200} />);

    await waitFor(
      () => {
        expect(screen.getByTestId('animated-counter')).toHaveTextContent('75%');
      },
      { timeout: 2000 }
    );
  });

  it('jumps straight to the final value under prefers-reduced-motion, without animating', async () => {
    mockReducedMotion(true);

    // A 5s duration would still be mid-flight at test time if the component
    // were animating instead of respecting reduced motion.
    render(<AnimatedCounter value={88} durationMs={5000} />);

    await waitFor(() => {
      expect(screen.getByTestId('animated-counter')).toHaveTextContent('88');
    });
  });
});

describe('WinrateRing', () => {
  const STROKE_WIDTH = 10; // mirrors WinrateRing's internal constant

  function expectedOffset(pct: number, size = 140): number {
    const radius = (size - STROKE_WIDTH) / 2;
    const circumference = 2 * Math.PI * radius;
    return circumference * (1 - pct / 100);
  }

  it('renders the match count immediately and settles the percentage + arc at the final winrate', async () => {
    render(<WinrateRing winratePct={67} matches={42} />);

    expect(screen.getByText('42 partidas')).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByTestId('winrate-ring')).toHaveTextContent('67%');
      },
      { timeout: 3000 }
    );

    await waitFor(
      () => {
        const offset = readStrokeDashoffset(screen.getByTestId('winrate-ring-arc'));
        expect(Math.abs(offset - expectedOffset(67))).toBeLessThan(1);
      },
      { timeout: 3000 }
    );
  });

  it('respects a custom `size`', () => {
    render(<WinrateRing winratePct={50} matches={5} size={200} />);

    expect(screen.getByTestId('winrate-ring')).toHaveStyle({ width: '200px', height: '200px' });
  });

  it('jumps straight to the final percentage and arc offset under prefers-reduced-motion', async () => {
    mockReducedMotion(true);

    render(<WinrateRing winratePct={80} matches={10} />);

    expect(screen.getByText('10 partidas')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('winrate-ring')).toHaveTextContent('80%');
    });

    await waitFor(() => {
      const offset = readStrokeDashoffset(screen.getByTestId('winrate-ring-arc'));
      expect(Math.abs(offset - expectedOffset(80))).toBeLessThan(1);
    });
  });
});

describe('RadialGauge', () => {
  const STROKE_WIDTH = 12; // mirrors RadialGauge's internal constant
  const SWEEP_DEGREES = 270; // mirrors RadialGauge's internal constant

  function expectedOffset(value: number, max: number, size = 160): number {
    const radius = (size - STROKE_WIDTH) / 2;
    const fullCircumference = 2 * Math.PI * radius;
    const arcLength = fullCircumference * (SWEEP_DEGREES / 360);
    const ratio = Math.max(0, Math.min(1, value / max));
    return arcLength - arcLength * ratio;
  }

  it('renders the label immediately and settles the fill arc + value after entering view', async () => {
    render(<RadialGauge value={73} max={100} label="KDA médio" />);

    expect(screen.getByText('KDA médio')).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByTestId('radial-gauge')).toHaveTextContent('73');
      },
      { timeout: 4000 }
    );

    await waitFor(
      () => {
        const offset = readStrokeDashoffset(screen.getByTestId('radial-gauge-fill'));
        expect(Math.abs(offset - expectedOffset(73, 100))).toBeLessThan(1);
      },
      { timeout: 4000 }
    );
  });

  it('uses the default `max` of 100 and respects a custom `size`', () => {
    render(<RadialGauge value={30} label="Visão" size={220} />);

    expect(screen.getByTestId('radial-gauge')).toHaveStyle({ width: '220px', height: '220px' });
  });

  it('jumps straight to the final fill offset and value under prefers-reduced-motion', async () => {
    mockReducedMotion(true);

    render(<RadialGauge value={40} max={200} label="Ouro/min" />);

    await waitFor(() => {
      expect(screen.getByTestId('radial-gauge')).toHaveTextContent('40');
    });

    const offset = readStrokeDashoffset(screen.getByTestId('radial-gauge-fill'));
    expect(Math.abs(offset - expectedOffset(40, 200))).toBeLessThan(1);
  });
});

describe('gaugeFillColor', () => {
  it('returns the steel color at ratio 0', () => {
    expect(gaugeFillColor(0)).toBe('rgb(160, 167, 176)');
  });

  it('returns the hextech-gold color at ratio 0.5', () => {
    expect(gaugeFillColor(0.5)).toBe('rgb(200, 170, 110)');
  });

  it('returns the blood color at ratio 1', () => {
    expect(gaugeFillColor(1)).toBe('rgb(200, 50, 60)');
  });

  it('interpolates smoothly between steel and gold for an intermediate ratio', () => {
    const channels = gaugeFillColor(0.25).match(/\d+/g);
    expect(channels).not.toBeNull();
    const [r] = (channels ?? []).map(Number);
    expect(r).toBeGreaterThan(160);
    expect(r).toBeLessThan(200);
  });

  it('clamps ratios outside the [0, 1] range', () => {
    expect(gaugeFillColor(-5)).toBe(gaugeFillColor(0));
    expect(gaugeFillColor(5)).toBe(gaugeFillColor(1));
  });
});

describe('TrendBadge', () => {
  const classifications: Array<[PerformanceTrend, string]> = [
    ['subindo', 'Subindo'],
    ['caindo', 'Caindo'],
    ['estavel', 'Estável'],
    ['oscilando', 'Oscilando'],
    ['dados_insuficientes', 'Dados insuficientes'],
  ];

  it.each(classifications)('maps classification "%s" to the pt-BR label "%s"', (classification, label) => {
    render(<TrendBadge classification={classification} delta={3.2} />);

    expect(screen.getByTestId('trend-badge')).toHaveTextContent(label);
  });

  it('exposes the numeric delta via the `title` attribute', () => {
    render(<TrendBadge classification="subindo" delta={4.5} />);

    expect(screen.getByTestId('trend-badge')).toHaveAttribute('title', '4.5');
  });

  it('shows the gold up arrow for "subindo"', () => {
    render(<TrendBadge classification="subindo" delta={1} />);

    const badge = screen.getByTestId('trend-badge');
    expect(badge).toHaveTextContent('↑');
    expect(badge.className).toContain('text-hextech-gold');
  });

  it('shows the blood down arrow for "caindo"', () => {
    render(<TrendBadge classification="caindo" delta={-2} />);

    const badge = screen.getByTestId('trend-badge');
    expect(badge).toHaveTextContent('↓');
    expect(badge.className).toContain('text-blood-bright');
  });
});

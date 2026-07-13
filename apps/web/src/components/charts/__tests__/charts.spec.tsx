import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  GoldCurveChart,
  buildGoldPath,
  buildGoldAreaPath,
  detectSpikes,
  spikeDelta,
  formatCompactGold,
  formatMinuteTick,
  buildGoldYTicks,
  buildGoldXTicks,
  goldCurveX,
  goldCurveY,
} from '../gold-curve-chart';
import {
  DamageDistributionBars,
  computeDamagePercentages,
  buildDamageBars,
  DAMAGE_MAGIC_COLOR,
} from '../damage-distribution-bars';
import { TeamfightStrip, teamfightX, formatClock } from '../teamfight-strip';

// GoldCurveChart and DamageDistributionBars both probe `window.matchMedia
// ('(prefers-reduced-motion: reduce)')` on mount to decide whether to
// animate (same situation as the stat components in
// `stats/__tests__/stats.spec.tsx`). `vitest.setup.ts` installs a permanent
// `matches: false` stand-in (jsdom has no real implementation), so tests
// that need to exercise the reduced-motion branch temporarily swap in a
// custom mock and restore the original afterward. TeamfightStrip has no
// such branch (it's plain SVG with no framer-motion import), so it doesn't
// need this.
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

describe('goldCurveX / goldCurveY', () => {
  it('scales a timestamp linearly between minTimestamp and maxTimestamp', () => {
    expect(goldCurveX(0, 0, 120000, 100)).toBe(0);
    expect(goldCurveX(60000, 0, 120000, 100)).toBe(50);
    expect(goldCurveX(120000, 0, 120000, 100)).toBe(100);
  });

  it('collapses to x=0 for a degenerate (zero-span) domain', () => {
    expect(goldCurveX(500, 500, 500, 100)).toBe(0);
  });

  it('scales gold with 0 at the base (y=height) and maxGold at the top (y=0)', () => {
    expect(goldCurveY(0, 2500, 100)).toBe(100);
    expect(goldCurveY(1000, 2500, 100)).toBe(60);
    expect(goldCurveY(2500, 2500, 100)).toBe(0);
  });

  it('collapses to the base (y=height) when maxGold <= 0, without dividing by zero', () => {
    expect(goldCurveY(0, 0, 100)).toBe(100);
  });
});

describe('buildGoldPath', () => {
  it('returns an empty string for an empty curve', () => {
    expect(buildGoldPath([], 100, 100)).toBe('');
  });

  it('returns a single moveto for a one-point curve, without throwing', () => {
    expect(buildGoldPath([{ timestamp: 10, totalGold: 500 }], 100, 100)).toBe('M0,0');
  });

  it('builds the exact scaled path for a 3-point curve', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 1000 },
      { timestamp: 120000, totalGold: 2500 },
    ];
    expect(buildGoldPath(curve, 100, 100)).toBe('M0,100 L50,60 L100,0');
  });
});

describe('buildGoldAreaPath', () => {
  it('returns an empty string for an empty or single-point curve', () => {
    expect(buildGoldAreaPath([], 100, 100)).toBe('');
    expect(buildGoldAreaPath([{ timestamp: 0, totalGold: 100 }], 100, 100)).toBe('');
  });

  it('closes the line path down to the baseline and back', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 1000 },
      { timestamp: 120000, totalGold: 2500 },
    ];
    expect(buildGoldAreaPath(curve, 100, 100)).toBe('M0,100 L50,60 L100,0 L100,100 L0,100 Z');
  });
});

describe('detectSpikes', () => {
  it('returns an empty array for an empty or single-point curve', () => {
    expect(detectSpikes([])).toEqual([]);
    expect(detectSpikes([{ timestamp: 0, totalGold: 100 }])).toEqual([]);
  });

  it('flags exactly the points whose delta is >= 1500', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 800 }, // delta 800, no spike
      { timestamp: 120000, totalGold: 2600 }, // delta 1800, spike
      { timestamp: 180000, totalGold: 2700 }, // delta 100, no spike
    ];
    expect(detectSpikes(curve)).toEqual([120000]);
  });

  it('treats delta == 1500 as a spike (inclusive boundary)', () => {
    const curve = [
      { timestamp: 0, totalGold: 1000 },
      { timestamp: 60000, totalGold: 2500 },
    ];
    expect(detectSpikes(curve)).toEqual([60000]);
  });

  it('does not flag delta == 1499 (just under the threshold)', () => {
    const curve = [
      { timestamp: 0, totalGold: 1000 },
      { timestamp: 60000, totalGold: 2499 },
    ];
    expect(detectSpikes(curve)).toEqual([]);
  });
});

describe('spikeDelta', () => {
  const curve = [
    { timestamp: 0, totalGold: 0 },
    { timestamp: 60000, totalGold: 800 },
    { timestamp: 120000, totalGold: 2600 },
  ];

  it('returns the exact delta for a known spike timestamp', () => {
    expect(spikeDelta(curve, 120000)).toBe(1800);
  });

  it('returns 0 for the first point (no previous point)', () => {
    expect(spikeDelta(curve, 0)).toBe(0);
  });

  it('returns 0 for a timestamp not present in the curve', () => {
    expect(spikeDelta(curve, 999999)).toBe(0);
  });
});

describe('formatCompactGold', () => {
  it('leaves sub-1000 values as plain integers', () => {
    expect(formatCompactGold(500)).toBe('500');
    expect(formatCompactGold(999)).toBe('999');
  });

  it('formats round thousands without a decimal', () => {
    expect(formatCompactGold(1000)).toBe('1k');
    expect(formatCompactGold(12000)).toBe('12k');
  });

  it('formats non-round thousands with one decimal', () => {
    expect(formatCompactGold(12500)).toBe('12.5k');
  });
});

describe('formatMinuteTick', () => {
  it('zero-pads single-digit minutes', () => {
    expect(formatMinuteTick(0)).toBe('00');
    expect(formatMinuteTick(65000)).toBe('01');
  });

  it('does not pad double-digit minutes', () => {
    expect(formatMinuteTick(600000)).toBe('10');
  });
});

describe('buildGoldYTicks / buildGoldXTicks', () => {
  it('builds 5 evenly spaced gold ticks from 0 to maxGold by default', () => {
    expect(buildGoldYTicks(1000)).toEqual([0, 250, 500, 750, 1000]);
  });

  it('collapses to [0] when maxGold <= 0', () => {
    expect(buildGoldYTicks(0)).toEqual([0]);
  });

  it('builds 5 evenly spaced timestamp ticks by default', () => {
    expect(buildGoldXTicks(0, 120000)).toEqual([0, 30000, 60000, 90000, 120000]);
  });

  it('collapses to [minTimestamp] for a zero-span domain', () => {
    expect(buildGoldXTicks(500, 500)).toEqual([500]);
  });
});

describe('GoldCurveChart (render)', () => {
  it('shows an elegant empty state for an empty curve, without throwing', () => {
    render(<GoldCurveChart curve={[]} />);
    expect(screen.getByTestId('gold-curve-chart-empty')).toHaveTextContent(
      'Sem dados de ouro para esta partida.'
    );
  });

  it('renders the SVG line and exactly one spike marker for a curve with one spike', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 800 },
      { timestamp: 120000, totalGold: 2600 },
      { timestamp: 180000, totalGold: 2700 },
    ];
    render(<GoldCurveChart curve={curve} />);

    const line = screen.getByTestId('gold-curve-line');
    expect(line.getAttribute('d')).toMatch(/^M/);

    const spikes = screen.getAllByTestId('gold-curve-spike');
    expect(spikes).toHaveLength(1);
  });

  it('renders no spike markers when no delta reaches the threshold', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 500 },
      { timestamp: 120000, totalGold: 900 },
    ];
    render(<GoldCurveChart curve={curve} />);

    expect(screen.queryAllByTestId('gold-curve-spike')).toHaveLength(0);
  });

  it('respects a custom `height`', () => {
    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 500 },
    ];
    render(<GoldCurveChart curve={curve} height={300} />);

    const svg = screen.getByRole('img', { name: 'Curva de ouro ao longo da partida' });
    expect(svg).toHaveAttribute('height', '300');
  });

  it('renders the gold line already complete, without the animated pathLength wrapper, under prefers-reduced-motion', () => {
    mockReducedMotion(true);

    const curve = [
      { timestamp: 0, totalGold: 0 },
      { timestamp: 60000, totalGold: 500 },
      { timestamp: 120000, totalGold: 900 },
    ];
    render(<GoldCurveChart curve={curve} />);

    const line = screen.getByTestId('gold-curve-line');
    // The static branch is a plain <path> with just `d`. The animated
    // branch is a `motion.path` driven by `pathLength` 0->1, which
    // framer-motion materializes as `pathLength`/`stroke-dasharray`/
    // `stroke-dashoffset` attributes on the element (verified by inspecting
    // the animated branch's rendered output) — so their absence here proves
    // the line was rendered fully drawn, without the animated wrapper.
    expect(line.hasAttribute('pathLength')).toBe(false);
    expect(line.hasAttribute('stroke-dasharray')).toBe(false);
    expect(line.hasAttribute('stroke-dashoffset')).toBe(false);
    expect(line.getAttribute('d')).toMatch(/^M/);
  });
});

describe('computeDamagePercentages', () => {
  it('computes exact percentages that divide evenly', () => {
    expect(computeDamagePercentages({ physical: 600, magic: 300, true: 100 })).toEqual({
      physical: 60,
      magic: 30,
      true: 10,
    });
  });

  it('rounds non-exact percentages to the nearest integer', () => {
    expect(computeDamagePercentages({ physical: 1, magic: 1, true: 1 })).toEqual({
      physical: 33,
      magic: 33,
      true: 33,
    });
  });

  it('returns all zeros for an all-zero distribution, without dividing by zero', () => {
    expect(computeDamagePercentages({ physical: 0, magic: 0, true: 0 })).toEqual({
      physical: 0,
      magic: 0,
      true: 0,
    });
  });
});

describe('buildDamageBars', () => {
  it('builds the 3 bars in order with the exact theme colors and computed percentages', () => {
    const bars = buildDamageBars({ physical: 600, magic: 300, true: 100 });
    expect(bars).toEqual([
      { key: 'physical', label: 'Físico', color: 'var(--color-blood)', pct: 60 },
      { key: 'magic', label: 'Mágico', color: DAMAGE_MAGIC_COLOR, pct: 30 },
      { key: 'true', label: 'Verdadeiro', color: 'var(--color-parchment)', pct: 10 },
    ]);
  });

  it('uses exactly #7FB3D5 for the "mágico" bar, as specified by the plan', () => {
    expect(DAMAGE_MAGIC_COLOR).toBe('#7FB3D5');
  });
});

describe('DamageDistributionBars (render)', () => {
  it('shows an elegant empty state for an all-zero distribution, without throwing', () => {
    render(<DamageDistributionBars distribution={{ physical: 0, magic: 0, true: 0 }} />);
    expect(screen.getByTestId('damage-distribution-bars-empty')).toHaveTextContent(
      'Sem dados de dano registrados.'
    );
  });

  it('renders 3 bars with the correct percentage labels', () => {
    render(<DamageDistributionBars distribution={{ physical: 600, magic: 300, true: 100 }} />);

    expect(screen.getByTestId('damage-bar-physical')).toBeInTheDocument();
    expect(screen.getByTestId('damage-bar-magic')).toBeInTheDocument();
    expect(screen.getByTestId('damage-bar-true')).toBeInTheDocument();

    expect(screen.getByTestId('damage-bar-pct-physical')).toHaveTextContent('60%');
    expect(screen.getByTestId('damage-bar-pct-magic')).toHaveTextContent('30%');
    expect(screen.getByTestId('damage-bar-pct-true')).toHaveTextContent('10%');
  });

  it('applies the final width of each bar immediately (no 0% start), under prefers-reduced-motion', () => {
    mockReducedMotion(true);

    render(<DamageDistributionBars distribution={{ physical: 600, magic: 300, true: 100 }} />);

    // The animated branch is a `motion.div` with `initial={{ width: '0%' }}`
    // — under jsdom (no rAF loop advancing the animation), that would leave
    // `style.width` frozen at `'0%'` right after render. The static branch
    // sets `style.width` to the final percentage directly, so reading it
    // synchronously (no `waitFor`) is enough to distinguish the two.
    expect(screen.getByTestId('damage-bar-physical').style.width).toBe('60%');
    expect(screen.getByTestId('damage-bar-magic').style.width).toBe('30%');
    expect(screen.getByTestId('damage-bar-true').style.width).toBe('10%');
  });
});

describe('teamfightX', () => {
  it('scales a startTimestamp linearly between 0 and durationMs', () => {
    expect(teamfightX(0, 1800000, 600)).toBe(0);
    expect(teamfightX(900000, 1800000, 600)).toBe(300);
    expect(teamfightX(1800000, 1800000, 600)).toBe(600);
  });

  it('clamps timestamps past the end of the game to width', () => {
    expect(teamfightX(2000000, 1800000, 600)).toBe(600);
  });

  it('collapses to x=0 for a non-positive duration, without dividing by zero', () => {
    expect(teamfightX(500, 0, 600)).toBe(0);
  });
});

describe('formatClock', () => {
  it('formats mm:ss with zero-padding', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65000)).toBe('01:05');
    expect(formatClock(754000)).toBe('12:34');
    expect(formatClock(600000)).toBe('10:00');
  });
});

describe('TeamfightStrip (render)', () => {
  it('shows the exact empty-state message when there are no teamfights', () => {
    render(<TeamfightStrip teamfights={[]} gameDurationSeconds={1800} />);
    expect(screen.getByTestId('teamfight-strip-empty')).toHaveTextContent(
      'Nenhuma teamfight detectada'
    );
  });

  it('renders one marker per teamfight, colored by participation', () => {
    render(
      <TeamfightStrip
        teamfights={[
          { startTimestamp: 300000, endTimestamp: 315000, kills: 4, participated: true, killsByTeam: { 100: 4 } },
          { startTimestamp: 900000, endTimestamp: 912000, kills: 3, participated: false, killsByTeam: { 200: 3 } },
        ]}
        gameDurationSeconds={1800}
      />
    );

    const markers = screen.getAllByTestId('teamfight-marker');
    expect(markers).toHaveLength(2);
    expect(markers[0]).toHaveAttribute('data-participated', 'true');
    expect(markers[1]).toHaveAttribute('data-participated', 'false');
  });

  it('sets the <title> to "X abates · mm:ss"', () => {
    render(
      <TeamfightStrip
        teamfights={[
          { startTimestamp: 754000, endTimestamp: 766000, kills: 5, participated: true, killsByTeam: { 100: 5 } },
        ]}
        gameDurationSeconds={1800}
      />
    );

    const marker = screen.getByTestId('teamfight-marker');
    expect(marker.querySelector('title')).toHaveTextContent('5 abates · 12:34');
  });
});

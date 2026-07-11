import { computePerformanceScore } from './performance-score-engine';
import type { MatchHistoryEntry } from './profile.types';

describe('computePerformanceScore', () => {
  const baselineEntry: MatchHistoryEntry = {
    matchId: 'match-1',
    queueId: 420,
    gameDuration: 1200, // 20 minutes
    gameCreation: new Date(),
    championId: 1,
    championName: 'Annie',
    lane: 'MIDDLE',
    win: true,
    kills: 5,
    deaths: 2,
    assists: 5,
    cs: 100,
    goldEarned: 5000,
    visionScore: 20,
    teamKills: 12,
  };

  test('realistic hand-calculated baseline match', () => {
    // kills: 5, deaths: 2, assists: 5, cs: 100, gold: 5000, vision: 20, gameDuration: 1200
    // kda = (5+5) / 2 = 5
    // csPerMin = 100 / 20 = 5
    // goldPerMin = 5000 / 20 = 250
    // visionPerMin = 20 / 20 = 1
    // kp = (5+5) / 12 = 0.8333
    //
    // kdaScore = min(100, 5 * 20) = 100
    // csScore = min(100, (5 / 10) * 100) = 50
    // goldScore = min(100, (250 / 500) * 100) = 50
    // visionScoreNorm = min(100, (1 / 2) * 100) = 50
    // kpScore = min(100, 0.8333 * 100) = 83.33
    //
    // final = 100 * 0.3 + 50 * 0.2 + 50 * 0.2 + 50 * 0.15 + 83.33 * 0.15 = 70

    const score = computePerformanceScore(baselineEntry);
    expect(score).toBeCloseTo(70, 1);
  });

  test('KDA clamp case - high KDA clamped to 100', () => {
    // High KDA: 10/1/5 → KDA = 15
    // kdaScore = min(100, 15 * 20) = min(100, 300) = 100 (CLAMPED)
    const entry: MatchHistoryEntry = {
      ...baselineEntry,
      kills: 10,
      deaths: 1,
      assists: 5,
      cs: 100,
      goldEarned: 5000,
      visionScore: 20,
      teamKills: 12,
    };

    // kda = (10+5) / 1 = 15
    // csPerMin = 100 / 20 = 5
    // goldPerMin = 5000 / 20 = 250
    // visionPerMin = 20 / 20 = 1
    // kp = (10+5) / 12 = 1.25
    //
    // kdaScore = min(100, 15 * 20) = 100
    // csScore = min(100, (5 / 10) * 100) = 50
    // goldScore = min(100, (250 / 500) * 100) = 50
    // visionScoreNorm = min(100, (1 / 2) * 100) = 50
    // kpScore = min(100, 1.25 * 100) = 100
    //
    // final = 100 * 0.3 + 50 * 0.2 + 50 * 0.2 + 50 * 0.15 + 100 * 0.15 = 72.5

    const score = computePerformanceScore(entry);
    expect(score).toBeCloseTo(72.5, 1);
  });

  test('CS clamp case - high CS/min clamped to 100', () => {
    // High CS: 300 CS in 20 min = 15 CS/min
    // csScore = min(100, (15 / 10) * 100) = min(100, 150) = 100 (CLAMPED)
    const entry: MatchHistoryEntry = {
      ...baselineEntry,
      kills: 5,
      deaths: 2,
      assists: 5,
      cs: 300, // 300 / 20 = 15 per min
      goldEarned: 5000,
      visionScore: 20,
      teamKills: 12,
    };

    // kda = (5+5) / 2 = 5
    // csPerMin = 300 / 20 = 15
    // goldPerMin = 5000 / 20 = 250
    // visionPerMin = 20 / 20 = 1
    // kp = (5+5) / 12 = 0.8333
    //
    // kdaScore = min(100, 5 * 20) = 100
    // csScore = min(100, (15 / 10) * 100) = min(100, 150) = 100 (CLAMPED - raw would be 150)
    // goldScore = min(100, (250 / 500) * 100) = 50
    // visionScoreNorm = min(100, (1 / 2) * 100) = 50
    // kpScore = min(100, 0.8333 * 100) = 83.33
    //
    // final = 100 * 0.3 + 100 * 0.2 + 50 * 0.2 + 50 * 0.15 + 83.33 * 0.15 = 80

    const score = computePerformanceScore(entry);
    expect(score).toBeCloseTo(80, 1);
  });

  test('gold clamp case - high gold/min clamped to 100', () => {
    // High gold: 16000 gold in 20 min = 800 gold/min
    // goldScore = min(100, (800 / 500) * 100) = min(100, 160) = 100 (CLAMPED)
    const entry: MatchHistoryEntry = {
      ...baselineEntry,
      kills: 5,
      deaths: 2,
      assists: 5,
      cs: 100,
      goldEarned: 16000, // 16000 / 20 = 800 per min
      visionScore: 20,
      teamKills: 12,
    };

    // kda = (5+5) / 2 = 5
    // csPerMin = 100 / 20 = 5
    // goldPerMin = 16000 / 20 = 800
    // visionPerMin = 20 / 20 = 1
    // kp = (5+5) / 12 = 0.8333
    //
    // kdaScore = min(100, 5 * 20) = 100
    // csScore = min(100, (5 / 10) * 100) = 50
    // goldScore = min(100, (800 / 500) * 100) = min(100, 160) = 100 (CLAMPED - raw would be 160)
    // visionScoreNorm = min(100, (1 / 2) * 100) = 50
    // kpScore = min(100, 0.8333 * 100) = 83.33
    //
    // final = 100 * 0.3 + 50 * 0.2 + 100 * 0.2 + 50 * 0.15 + 83.33 * 0.15 = 80

    const score = computePerformanceScore(entry);
    expect(score).toBeCloseTo(80, 1);
  });

  test('vision clamp case - high vision/min clamped to 100', () => {
    // High vision: 120 vision score in 20 min = 6 vision/min
    // visionScoreNorm = min(100, (6 / 2) * 100) = 100 (CLAMPED)
    const entry: MatchHistoryEntry = {
      ...baselineEntry,
      kills: 5,
      deaths: 2,
      assists: 5,
      cs: 100,
      goldEarned: 5000,
      visionScore: 120, // 120 / 20 = 6 per min
      teamKills: 12,
    };

    // kda = (5+5) / 2 = 5
    // csPerMin = 100 / 20 = 5
    // goldPerMin = 5000 / 20 = 250
    // visionPerMin = 120 / 20 = 6
    // kp = (5+5) / 12 = 0.8333
    //
    // kdaScore = min(100, 5 * 20) = 100
    // csScore = min(100, (5 / 10) * 100) = 50
    // goldScore = min(100, (250 / 500) * 100) = 50
    // visionScoreNorm = min(100, (6 / 2) * 100) = 100
    // kpScore = min(100, 0.8333 * 100) = 83.33
    //
    // final = 100 * 0.3 + 50 * 0.2 + 50 * 0.2 + 100 * 0.15 + 83.33 * 0.15 = 77.5

    const score = computePerformanceScore(entry);
    expect(score).toBeCloseTo(77.5, 1);
  });

  test('KP > 100% clamp case - kills=0, assists=10, teamKills=5 → kp=2.0 clamped to 100', () => {
    // Edge case: KP can exceed 100% in rare scenarios (high assists relative to team kills)
    // 0 kills + 10 assists = 10 participation points, 5 team kills → kp = 10/5 = 2.0
    // kpScore = min(100, 2.0 * 100) = min(100, 200) = 100 (CLAMPED to prevent 200 score)
    const entry: MatchHistoryEntry = {
      ...baselineEntry,
      kills: 0,
      deaths: 1,
      assists: 10,
      cs: 100,
      goldEarned: 5000,
      visionScore: 20,
      teamKills: 5, // KP is calculated as (kills + assists) / teamKills
    };

    // kda = (0+10) / 1 = 10
    // csPerMin = 100 / 20 = 5
    // goldPerMin = 5000 / 20 = 250
    // visionPerMin = 20 / 20 = 1
    // kp = (0+10) / 5 = 2.0 (exceeds 100%!)
    //
    // kdaScore = min(100, 10 * 20) = 100
    // csScore = min(100, (5 / 10) * 100) = 50
    // goldScore = min(100, (250 / 500) * 100) = 50
    // visionScoreNorm = min(100, (1 / 2) * 100) = 50
    // kpScore = min(100, 2.0 * 100) = 100 (CLAMPED - not 200!)
    //
    // final = 100 * 0.3 + 50 * 0.2 + 50 * 0.2 + 50 * 0.15 + 100 * 0.15 = 72.5

    const score = computePerformanceScore(entry);
    expect(score).toBeCloseTo(72.5, 1);

    // Verify that kpScore is actually clamped by checking that the score
    // is not inflated by an unclamped kp value
    // If kpScore wasn't clamped: (200/100) * 0.15 = 0.3 extra instead of max 0.15
    // Difference would be 0.15, but it shouldn't be present
  });
});

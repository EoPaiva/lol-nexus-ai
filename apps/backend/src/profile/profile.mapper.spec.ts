/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Prisma } from '@prisma/client';
import { toMatchHistoryEntry } from './profile.mapper';
import type { MatchHistoryEntry } from './profile.types';

type HistoryRow = Prisma.MatchParticipantGetPayload<{
  include: { match: { include: { participants: true } } };
}>;

describe('toMatchHistoryEntry', () => {
  describe('teamKills calculation', () => {
    it('should sum kills only from the same team (10-participant fixture with unequal team kills)', () => {
      // Fixture: 10 participants, 2 teams
      // Team 100 (row's team): 5 participants with kills [10, 5, 3, 8, 2] = 28 total
      // Team 200 (opponent): 5 participants with kills [15, 7, 4, 9, 1] = 36 total
      // The row represents a participant from Team 100 with 5 kills
      const match = {
        matchId: 'match123',
        queueId: 420,
        gameDuration: 1800,
        gameCreation: new Date('2026-07-11T12:00:00Z'),
        participants: [
          // Team 100 (same as row)
          { teamId: 100, kills: 10, matchId: 'match123', riotId: '1' } as any,
          { teamId: 100, kills: 5, matchId: 'match123', riotId: '2' } as any, // <- this will be the row
          { teamId: 100, kills: 3, matchId: 'match123', riotId: '3' } as any,
          { teamId: 100, kills: 8, matchId: 'match123', riotId: '4' } as any,
          { teamId: 100, kills: 2, matchId: 'match123', riotId: '5' } as any,
          // Team 200 (opponent)
          { teamId: 200, kills: 15, matchId: 'match123', riotId: '6' } as any,
          { teamId: 200, kills: 7, matchId: 'match123', riotId: '7' } as any,
          { teamId: 200, kills: 4, matchId: 'match123', riotId: '8' } as any,
          { teamId: 200, kills: 9, matchId: 'match123', riotId: '9' } as any,
          { teamId: 200, kills: 1, matchId: 'match123', riotId: '10' } as any,
        ],
      } as any;

      const row = {
        matchId: 'match123',
        teamId: 100,
        championId: 1,
        championName: 'Aatrox',
        lane: 'TOP',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 250,
        goldEarned: 15000,
        visionScore: 45,
        riotId: '2',
        match,
      } as unknown as HistoryRow;

      const entry = toMatchHistoryEntry(row);

      // Team 100 kills: 10 + 5 + 3 + 8 + 2 = 28
      expect(entry.teamKills).toBe(28);
      // Should NOT include Team 200 kills (15 + 7 + 4 + 9 + 1 = 36)
    });

    it('should correctly sum teamKills when row participant is from Team 200', () => {
      const match = {
        matchId: 'match456',
        queueId: 450,
        gameDuration: 1200,
        gameCreation: new Date('2026-07-11T13:00:00Z'),
        participants: [
          // Team 100
          { teamId: 100, kills: 4, matchId: 'match456', riotId: '1' } as any,
          { teamId: 100, kills: 6, matchId: 'match456', riotId: '2' } as any,
          { teamId: 100, kills: 2, matchId: 'match456', riotId: '3' } as any,
          { teamId: 100, kills: 8, matchId: 'match456', riotId: '4' } as any,
          { teamId: 100, kills: 1, matchId: 'match456', riotId: '5' } as any,
          // Team 200
          { teamId: 200, kills: 12, matchId: 'match456', riotId: '6' } as any,
          { teamId: 200, kills: 9, matchId: 'match456', riotId: '7' } as any, // <- this will be the row
          { teamId: 200, kills: 5, matchId: 'match456', riotId: '8' } as any,
          { teamId: 200, kills: 7, matchId: 'match456', riotId: '9' } as any,
          { teamId: 200, kills: 3, matchId: 'match456', riotId: '10' } as any,
        ],
      } as any;

      const row = {
        matchId: 'match456',
        teamId: 200,
        championId: 2,
        championName: 'Ahri',
        lane: 'MIDDLE',
        win: false,
        kills: 9,
        deaths: 4,
        assists: 12,
        cs: 280,
        goldEarned: 16000,
        visionScore: 50,
        riotId: '7',
        match,
      } as unknown as HistoryRow;

      const entry = toMatchHistoryEntry(row);

      // Team 200 kills: 12 + 9 + 5 + 7 + 3 = 36
      expect(entry.teamKills).toBe(36);
    });
  });

  describe('field mapping', () => {
    it('should map all fields correctly from a complete fixture (field-by-field equality)', () => {
      const gameCreation = new Date('2026-07-11T14:00:00Z');
      const match = {
        matchId: 'complete-fixture-123',
        queueId: 420,
        gameDuration: 1950,
        gameCreation,
        participants: [
          { teamId: 100, kills: 8, matchId: 'complete-fixture-123', riotId: '1' } as any,
          { teamId: 100, kills: 6, matchId: 'complete-fixture-123', riotId: '2' } as any, // <- row
          { teamId: 100, kills: 5, matchId: 'complete-fixture-123', riotId: '3' } as any,
          { teamId: 100, kills: 4, matchId: 'complete-fixture-123', riotId: '4' } as any,
          { teamId: 100, kills: 2, matchId: 'complete-fixture-123', riotId: '5' } as any,
          { teamId: 200, kills: 10, matchId: 'complete-fixture-123', riotId: '6' } as any,
          { teamId: 200, kills: 7, matchId: 'complete-fixture-123', riotId: '7' } as any,
          { teamId: 200, kills: 3, matchId: 'complete-fixture-123', riotId: '8' } as any,
          { teamId: 200, kills: 9, matchId: 'complete-fixture-123', riotId: '9' } as any,
          { teamId: 200, kills: 1, matchId: 'complete-fixture-123', riotId: '10' } as any,
        ],
      } as any;

      const row = {
        matchId: 'complete-fixture-123',
        teamId: 100,
        championId: 157,
        championName: 'Yasuo',
        lane: 'MIDDLE',
        win: true,
        kills: 6,
        deaths: 3,
        assists: 15,
        cs: 320,
        goldEarned: 18500,
        visionScore: 55,
        riotId: '2',
        match,
      } as unknown as HistoryRow;

      const entry = toMatchHistoryEntry(row);

      // Check all fields individually
      expect(entry.matchId).toBe('complete-fixture-123');
      expect(entry.queueId).toBe(420);
      expect(entry.gameDuration).toBe(1950);
      expect(entry.gameCreation).toEqual(gameCreation);
      expect(entry.championId).toBe(157);
      expect(entry.championName).toBe('Yasuo');
      expect(entry.lane).toBe('MIDDLE');
      expect(entry.win).toBe(true);
      expect(entry.kills).toBe(6);
      expect(entry.deaths).toBe(3);
      expect(entry.assists).toBe(15);
      expect(entry.cs).toBe(320);
      expect(entry.goldEarned).toBe(18500);
      expect(entry.visionScore).toBe(55);
      expect(entry.teamKills).toBe(8 + 6 + 5 + 4 + 2); // 25

      // Also verify the complete entry matches expectations
      const expectedEntry: MatchHistoryEntry = {
        matchId: 'complete-fixture-123',
        queueId: 420,
        gameDuration: 1950,
        gameCreation,
        championId: 157,
        championName: 'Yasuo',
        lane: 'MIDDLE',
        win: true,
        kills: 6,
        deaths: 3,
        assists: 15,
        cs: 320,
        goldEarned: 18500,
        visionScore: 55,
        teamKills: 25,
      };

      expect(entry).toEqual(expectedEntry);
    });

    it('should handle ARAM match (empty lane) correctly', () => {
      const match = {
        matchId: 'aram-match',
        queueId: 450,
        gameDuration: 1500,
        gameCreation: new Date('2026-07-11T15:00:00Z'),
        participants: [
          { teamId: 100, kills: 5, matchId: 'aram-match', riotId: '1' } as any,
          { teamId: 100, kills: 3, matchId: 'aram-match', riotId: '2' } as any, // <- row
          { teamId: 100, kills: 7, matchId: 'aram-match', riotId: '3' } as any,
          { teamId: 100, kills: 2, matchId: 'aram-match', riotId: '4' } as any,
          { teamId: 100, kills: 4, matchId: 'aram-match', riotId: '5' } as any,
          { teamId: 200, kills: 6, matchId: 'aram-match', riotId: '6' } as any,
          { teamId: 200, kills: 4, matchId: 'aram-match', riotId: '7' } as any,
          { teamId: 200, kills: 8, matchId: 'aram-match', riotId: '8' } as any,
          { teamId: 200, kills: 2, matchId: 'aram-match', riotId: '9' } as any,
          { teamId: 200, kills: 5, matchId: 'aram-match', riotId: '10' } as any,
        ],
      } as any;

      const row = {
        matchId: 'aram-match',
        teamId: 100,
        championId: 25,
        championName: 'Morgana',
        lane: '', // ARAM has no lane
        win: true,
        kills: 3,
        deaths: 1,
        assists: 20,
        cs: 180,
        goldEarned: 14000,
        visionScore: 65,
        riotId: '2',
        match,
      } as unknown as HistoryRow;

      const entry = toMatchHistoryEntry(row);

      expect(entry.lane).toBe('');
      expect(entry.teamKills).toBe(5 + 3 + 7 + 2 + 4); // 21
    });
  });
});

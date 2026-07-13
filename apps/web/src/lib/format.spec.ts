import { describe, it, expect } from "vitest";
import {
  formatKda,
  formatDuration,
  formatRelativeDate,
  formatPct,
} from "./format";

describe("format", () => {
  describe("formatKda", () => {
    it("should format KDA as kills/deaths/assists", () => {
      expect(formatKda(5, 2, 9)).toBe("5/2/9");
    });

    it("should handle zero values", () => {
      expect(formatKda(0, 0, 0)).toBe("0/0/0");
    });

    it("should handle large numbers", () => {
      expect(formatKda(25, 10, 50)).toBe("25/10/50");
    });
  });

  describe("formatDuration", () => {
    it("should format seconds to MM:SS", () => {
      expect(formatDuration(1927)).toBe("32:07");
    });

    it("should handle zero seconds", () => {
      expect(formatDuration(0)).toBe("0:00");
    });

    it("should handle 1 hour and above", () => {
      expect(formatDuration(3661)).toBe("61:01");
    });

    it("should pad seconds with leading zero", () => {
      expect(formatDuration(65)).toBe("1:05");
    });
  });

  describe("formatRelativeDate", () => {
    const today = new Date("2024-07-12T20:00:00Z");

    it("should return 'hoje' for same day", () => {
      const sameDay = new Date("2024-07-12T10:00:00Z");
      expect(formatRelativeDate(sameDay.toISOString(), today)).toBe("hoje");
    });

    it("should return 'ontem' for previous day", () => {
      const yesterday = new Date("2024-07-11T10:00:00Z");
      expect(formatRelativeDate(yesterday.toISOString(), today)).toBe("ontem");
    });

    it("should return 'há N dias' for dates within 30 days", () => {
      const threeDaysAgo = new Date("2024-07-09T10:00:00Z");
      expect(formatRelativeDate(threeDaysAgo.toISOString(), today)).toBe("há 3 dias");
    });

    it("should return formatted date for older dates", () => {
      const oldDate = new Date("2024-06-12T10:00:00Z");
      expect(formatRelativeDate(oldDate.toISOString(), today)).toBe("12/06/2024");
    });

    it("should return 'há 29 dias' just inside the 30-day window", () => {
      const twentyNineDaysAgo = new Date("2024-06-13T10:00:00Z");
      expect(formatRelativeDate(twentyNineDaysAgo.toISOString(), today)).toBe(
        "há 29 dias"
      );
    });

    it("should fall through to dd/mm/aaaa exactly at the 30-day boundary", () => {
      const thirtyDaysAgo = new Date("2024-06-12T10:00:00Z");
      expect(formatRelativeDate(thirtyDaysAgo.toISOString(), today)).toBe(
        "12/06/2024"
      );
    });

    it("should classify by UTC calendar day regardless of local timezone", () => {
      // These two timestamps are only 1 hour apart but fall on different
      // UTC calendar days. Under the old local-timezone getters, a
      // negative UTC offset (e.g. UTC-8) could shift both onto the same
      // local calendar day, incorrectly returning "hoje" instead of
      // "ontem". UTC-based bucketing must return "ontem" deterministically,
      // independent of the machine's local timezone.
      const lateNightUtc = new Date("2024-07-11T23:30:00Z");
      const earlyMorningNextDayUtc = new Date("2024-07-12T00:30:00Z");
      expect(
        formatRelativeDate(lateNightUtc.toISOString(), earlyMorningNextDayUtc)
      ).toBe("ontem");
    });

    it("should use current date when now is not provided", () => {
      // Use the real current instant directly. Reconstructing "today" from
      // local calendar getters (the old approach) is exactly the
      // timezone-fragile pattern this function no longer uses: late in the
      // local day, local-midnight can already fall on a different UTC
      // calendar day than the actual current moment.
      const rightNow = new Date();
      expect(formatRelativeDate(rightNow.toISOString())).toBe("hoje");
    });
  });

  describe("formatPct", () => {
    it("should format percentage as integer with % sign", () => {
      expect(formatPct(57.345)).toBe("57%");
    });

    it("should handle zero", () => {
      expect(formatPct(0)).toBe("0%");
    });

    it("should handle 100", () => {
      expect(formatPct(100)).toBe("100%");
    });

    it("should floor decimal values", () => {
      expect(formatPct(99.9)).toBe("99%");
    });
  });
});

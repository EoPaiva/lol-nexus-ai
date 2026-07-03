export const RIOT_FETCH = Symbol('RIOT_FETCH');
export type RiotFetch = typeof fetch;

export const RIOT_RETRY_SLEEP = Symbol('RIOT_RETRY_SLEEP');
export const RIOT_RATE_LIMIT_SLEEP = Symbol('RIOT_RATE_LIMIT_SLEEP');
export type RiotSleep = (ms: number) => Promise<void>;

export const RIOT_CIRCUIT_CLOCK = Symbol('RIOT_CIRCUIT_CLOCK');
export type RiotClock = () => number;

export const defaultRiotSleep: RiotSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

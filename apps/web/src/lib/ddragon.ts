/**
 * League of Legends Data Dragon CDN constants and URL builders
 * Data Dragon version: pinned to ensure consistent asset delivery
 */

const DDRAGON_VERSION = '15.13.1';
const DDRAGON_BASE = 'https://ddragon.leagueoflegends.com';

/**
 * Build champion icon URL
 * @example championIconUrl('Katarina') // 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/champion/Katarina.png'
 */
export function championIconUrl(championName: string): string {
  return `${DDRAGON_BASE}/cdn/${DDRAGON_VERSION}/img/champion/${championName}.png`;
}

/**
 * Build Katarina splash art URL (version-agnostic)
 * @example katarinaSplashUrl(0) // 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Katarina_0.jpg'
 */
export function katarinaSplashUrl(skin: number): string {
  return `${DDRAGON_BASE}/cdn/img/champion/splash/Katarina_${skin}.jpg`;
}

/**
 * Build fallback profile icon URL
 * @example profileIconFallbackUrl() // 'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/29.png'
 */
export function profileIconFallbackUrl(): string {
  return `${DDRAGON_BASE}/cdn/${DDRAGON_VERSION}/img/profileicon/29.png`;
}

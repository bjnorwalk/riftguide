import { championBuildSlug } from '../data/championCatalog';
import type { Champion, Role } from '../types';

export function filterChampions(champions: Champion[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return champions;
  return champions.filter((champion) => champion.name.toLowerCase().includes(normalized));
}

export function formatTag(tag: string) {
  return tag.replaceAll('-', ' ');
}

export function cleanDescription(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replace(/\s+\n/g, '\n')
    .replace(/\n\s+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function formatStatValue(value: unknown) {
  return typeof value === 'number' ? Number(value.toFixed(2)).toString() : '0';
}

export function winRate(wins: number, losses: number) {
  const total = wins + losses;
  return total ? Math.round((wins / total) * 1000) / 10 : 0;
}

export function average(values: number[]) {
  const valid = values.filter((value) => Number.isFinite(value));
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
}

export function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

export function profileIconUrl(profileIconId: number, patch: string) {
  return `https://ddragon.leagueoflegends.com/cdn/${patch}/img/profileicon/${profileIconId}.png`;
}

export function championNameByKey(champions: Champion[], championId: number) {
  return champions.find((champion) => Number(champion.key) === championId)?.name ?? `Champion ${championId}`;
}

export function formatRole(role: string) {
  const rolesByRiotName: Record<string, string> = {
    TOP: 'Top',
    JUNGLE: 'Jungle',
    MIDDLE: 'Mid',
    BOTTOM: 'Bot',
    UTILITY: 'Support',
    UNKNOWN: 'Unknown'
  };
  return rolesByRiotName[role] ?? role;
}

export function formatQueueName(queue: string) {
  return queue
    .replace('RANKED_SOLO_5x5', 'Ranked Solo')
    .replace('RANKED_FLEX_SR', 'Ranked Flex')
    .replace('SWIFTPLAY', 'Swiftplay')
    .replaceAll('_', ' ');
}

export function clampScore(value: number) {
  return Math.max(0, Math.min(100, value));
}

export function roleGlyph(role: Role) {
  const glyphs: Record<Role, string> = {
    Top: 'TOP',
    Jungle: 'JG',
    Mid: 'MID',
    ADC: 'ADC',
    Support: 'SUP'
  };
  return glyphs[role];
}

export function findChampionByDisplayName(champions: Champion[], name: string) {
  const normalized = normalizeName(name);
  return champions.find((champion) => normalizeName(champion.name) === normalized || normalizeName(champion.id) === normalized);
}

export function findByName<T extends { name: string }>(entries: T[], name: string) {
  const normalized = normalizeName(name);
  return entries.find((entry) => normalizeName(entry.name) === normalized);
}

export function normalizeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function parseRiotIdForLookup(value: string) {
  const [gameName, tagLine] = value.trim().split('#');
  if (!gameName || !tagLine) return null;
  return { gameName: gameName.trim(), tagLine: tagLine.trim() };
}

export function normalizePatchForSource(value: string) {
  const [major, minor] = value.split('.');
  return major && minor ? `${major}.${minor}` : value;
}

export function toTitleCase(value: string) {
  return value.replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

export function championSplashUrl(champion: Champion) {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion.id}_0.jpg`;
}

export function uggChampionUrl(champion: Champion) {
  return `https://u.gg/lol/champions/${championBuildSlug(champion)}/build`;
}

export function mobalyticsChampionUrl(champion: Champion) {
  return `https://mobalytics.gg/lol/champions/${championBuildSlug(champion)}/build`;
}

export function opggChampionUrl(champion: Champion) {
  return `https://op.gg/lol/champions/${championBuildSlug(champion)}/build`;
}

export function mobafireChampionUrl(champion: Champion) {
  return `https://www.mobafire.com/league-of-legends/champion/${championBuildSlug(champion)}`;
}

export function metasrcChampionUrl(champion: Champion) {
  return `https://www.metasrc.com/lol/champion/${championBuildSlug(champion)}`;
}

export function aramBuildUrl(champion: Champion) {
  return `https://aram.zone/champion/${champion.id}`;
}

export function sourceLinksForChampion(champion: Champion) {
  return [
    { name: 'Mobalytics', url: mobalyticsChampionUrl(champion) },
    { name: 'OP.GG', url: opggChampionUrl(champion) },
    { name: 'MetaSRC', url: metasrcChampionUrl(champion) },
    { name: 'U.GG', url: uggChampionUrl(champion) },
    { name: 'MOBAFire', url: mobafireChampionUrl(champion) }
  ];
}

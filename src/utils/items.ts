import type { SourceCheckedBuild } from '../data/sourceBuilds';
import type { BuildRecommendation, Champion, GameState, RiotItem, Role } from '../types';
import { cleanDescription, formatTag, normalizeName } from './format';

export type ItemDbFilter = 'All' | 'Damage' | 'AP' | 'Tank' | 'Support' | 'Boots';

export function itemName(itemId: number | undefined, items: RiotItem[]) {
  if (!itemId) return undefined;
  return findItem(itemId, items)?.name;
}

export function findItem(itemId: number | undefined, items: RiotItem[]) {
  if (!itemId) return undefined;
  return items.find((item) => Number(item.id) === itemId);
}

export function findItemByName(name: string, items: RiotItem[]) {
  const normalized = normalizeName(name);
  return items.find((item) => normalizeName(item.name) === normalized);
}

export function formatItemStats(item?: RiotItem) {
  if (!item) return 'Stats unavailable in Data Dragon';
  const text = cleanItemText(item.description || item.plaintext);
  const exactStats = formatDataDragonStats(item.stats);
  const statSummary = extractItemStats(text);
  const summary = mergeStatSummaries(exactStats, statSummary) || item.plaintext || text;
  return summary ? `${summary} / ${item.gold.toLocaleString()}g` : `${item.gold.toLocaleString()}g`;
}

export function mergeStatSummaries(primary: string, secondary: string) {
  const seen = new Set<string>();
  return [primary, secondary]
    .flatMap((value) => value.split(' / '))
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase().replace(/^[0-9.%-]+\s+/, '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' / ');
}

export function formatDataDragonStats(stats?: Record<string, number>) {
  if (!stats) return '';
  const statMap: Record<string, { label: string; percent?: boolean }> = {
    FlatHPPoolMod: { label: 'Health' },
    FlatMPPoolMod: { label: 'Mana' },
    FlatPhysicalDamageMod: { label: 'Attack Damage' },
    FlatMagicDamageMod: { label: 'Ability Power' },
    FlatArmorMod: { label: 'Armor' },
    FlatSpellBlockMod: { label: 'Magic Resist' },
    FlatCritChanceMod: { label: 'Critical Strike Chance', percent: true },
    FlatAttackSpeedMod: { label: 'Attack Speed', percent: true },
    PercentAttackSpeedMod: { label: 'Attack Speed', percent: true },
    PercentMovementSpeedMod: { label: 'Move Speed', percent: true },
    FlatMovementSpeedMod: { label: 'Move Speed' }
  };

  return Object.entries(stats)
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => {
      const stat = statMap[key];
      if (!stat) return '';
      const displayValue = stat.percent ? `${Math.round(value * 100)}%` : `${Math.round(value)}`;
      return `${displayValue} ${stat.label}`;
    })
    .filter(Boolean)
    .join(' / ');
}

export function cleanItemText(value: string) {
  return cleanDescription(value)
    .replace(/\s*Click to Consume:.*$/i, '')
    .replace(/\s*Active - /gi, 'Active: ')
    .replace(/\s*Passive - /gi, 'Passive: ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractItemStats(text: string) {
  const statMatches = [
    ...text.matchAll(
      /([+-]?\d+(?:\.\d+)?%?)\s+(Attack Damage|Ability Power|Armor|Magic Resist|Health|Mana|Ability Haste|Attack Speed|Critical Strike Chance|Move Speed|Movement Speed|Life Steal|Lifesteal|Omnivamp|Armor Penetration|Magic Penetration|Lethality|Heal and Shield Power|Base Health Regen)/gi
    )
  ];
  const seen = new Set<string>();
  const stats = statMatches
    .map((match) => `${match[1]} ${normalizeStatName(match[2])}`)
    .filter((stat) => {
      const key = stat.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (stats.length) return stats.slice(0, 8).join(' / ');

  const firstSentence = text.split(/(?<=[.!?])\s+/)[0];
  return firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}...` : firstSentence;
}

export function normalizeStatName(value: string) {
  if (/lifesteal/i.test(value)) return 'Life Steal';
  if (/movement speed/i.test(value)) return 'Move Speed';
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function itemMatchesItemDbFilter(item: RiotItem, filter: ItemDbFilter) {
  if (filter === 'All') return true;
  const text = `${item.name} ${item.plaintext} ${cleanItemText(item.description)} ${formatDataDragonStats(item.stats)}`.toLowerCase();
  if (filter === 'Damage') return /attack damage|attack speed|critical|lethality|life steal|armor penetration/.test(text);
  if (filter === 'AP') return /ability power|magic penetration|mana|spell|magic damage/.test(text);
  if (filter === 'Tank') return /health|armor|magic resist|shield|tenacity|regen/.test(text);
  if (filter === 'Support') return /heal|shield|mana regen|support|ally|ward/.test(text);
  if (filter === 'Boots') return /boots|greaves|treads|tabi|ionian|swiftness/.test(text);
  return true;
}

export function collectBuildItems(recommendations: BuildRecommendation) {
  return [
    ...recommendations.starters.slice(0, 1),
    ...recommendations.boots.slice(0, 1),
    ...recommendations.core,
    ...recommendations.late.slice(0, 2),
    ...recommendations.situational.slice(0, 3)
  ];
}

export function createBuildSummary(
  champion: Champion,
  role: Role,
  gameState: GameState,
  enemies: Champion[],
  recommendations: BuildRecommendation,
  patch: string,
  sourceCheckedBuild?: SourceCheckedBuild
) {
  const sourceItems = sourceCheckedBuild?.items;
  const fullBuild = sourceItems?.fullBuild?.length
    ? sourceItems.fullBuild.join(' -> ')
    : collectBuildItems(recommendations)
        .slice(0, 6)
        .map((entry) => entry.item.name)
        .join(' -> ');
  const starter = sourceItems?.starter?.join(' + ') || recommendations.starters.map((entry) => entry.item.name).join(' + ') || 'No starter found';
  const boots = sourceItems?.boots || recommendations.boots[0]?.item.name || 'No boots found';
  const core = sourceItems?.core?.join(' -> ') || recommendations.core.map((entry) => entry.item.name).join(' -> ') || 'No core items found';
  const situational = recommendations.situational
    .slice(0, 4)
    .map((entry) => entry.item.name)
    .join(', ');
  const spells = sourceCheckedBuild?.summonerSpells?.join(' + ') || 'Recommended spells shown in app';
  const runes = sourceCheckedBuild?.runes
    ? `${sourceCheckedBuild.runes.primaryTree}: ${sourceCheckedBuild.runes.primary.join(', ')} | ${sourceCheckedBuild.runes.secondaryTree}: ${sourceCheckedBuild.runes.secondary.join(', ')}`
    : 'Recommended runes shown in app';
  return [
    `**${champion.name} ${role} Build** (${gameState})`,
    `Patch: ${patch}${sourceCheckedBuild ? ` / source checked ${sourceCheckedBuild.patch}` : ''}`,
    `Matchup: ${enemies.length ? `vs ${enemies.map((enemy) => enemy.name).join(', ')}` : 'draft not selected'}`,
    `Starter: ${starter}`,
    `Boots: ${boots}`,
    `Core: ${core}`,
    `Full Build: ${fullBuild || 'No full build found'}`,
    `Spells: ${spells}`,
    `Runes: ${runes}`,
    `Situational: ${situational || 'No situational items found'}`,
    `Threats: ${recommendations.detectedThreats.map(formatTag).join(', ') || 'none'}`
  ].join('\n');
}

export function createCustomBuildPayload(champion: Champion, role: Role, patch: string, totalGold: number, build: RiotItem[]) {
  return {
    champion: champion.name,
    championId: champion.id,
    role,
    patch,
    totalGold,
    items: build.map((item, index) => ({
      order: index + 1,
      id: item.id,
      name: item.name,
      gold: item.gold,
      stats: formatItemStats(item)
    }))
  };
}

export function createLeagueItemSet(
  champion: Champion,
  role: Role,
  sourceCheckedBuild: SourceCheckedBuild | undefined,
  recommendations: BuildRecommendation,
  items: RiotItem[]
) {
  const sourceNames = sourceCheckedBuild?.items;
  const starter = sourceNames?.starter.map((name) => findItemByName(name, items)).filter((item): item is RiotItem => Boolean(item)) ?? recommendations.starters.map((entry) => entry.item);
  const boots = sourceNames?.boots ? [findItemByName(sourceNames.boots, items)].filter((item): item is RiotItem => Boolean(item)) : recommendations.boots.map((entry) => entry.item);
  const core = sourceNames?.core.map((name) => findItemByName(name, items)).filter((item): item is RiotItem => Boolean(item)) ?? recommendations.core.map((entry) => entry.item);
  const situational = recommendations.situational.slice(0, 6).map((entry) => entry.item);
  return {
    title: `RiftGuide ${champion.name} ${role}`,
    type: 'custom',
    map: 'SR',
    mode: 'any',
    priority: false,
    sortrank: 0,
    blocks: [
      { type: 'Start', items: starter.slice(0, 4).map((item) => ({ id: item.id, count: 1 })) },
      { type: 'Boots', items: boots.slice(0, 3).map((item) => ({ id: item.id, count: 1 })) },
      { type: 'Core', items: core.slice(0, 4).map((item) => ({ id: item.id, count: 1 })) },
      { type: 'Situational', items: situational.map((item) => ({ id: item.id, count: 1 })) }
    ]
  };
}

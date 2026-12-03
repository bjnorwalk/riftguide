import { inferRoles } from '../data/archetypes';
import { getWeakAgainst } from '../data/matchups';
import { getSourceCheckedBuild } from '../data/sourceBuilds';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import { recommendBuild } from '../recommender';
import type { Champion, RiotItem } from '../types';
import { roles } from '../urlState';
import { sourceLinksForChampion } from './format';
import { createGeneratedSetup } from './setupHelpers';

export function sourceReviewTemplate(champion: Champion) {
  return [
    `${champion.name} (${inferRoles(champion).join('/')})`,
    ...sourceLinksForChampion(champion).map((source) => `${source.name}: ${source.url}`),
    'Build:',
    'Runes:',
    'Summoner spells:',
    'Weak against:',
    'Notes:'
  ].join('\n');
}

export function sourceBuildJsonTemplate(champion: Champion, patch: string) {
  const primaryRole = inferRoles(champion)[0] ?? 'Mid';
  const template: SourceCheckedBuild = {
    championId: champion.id,
    role: primaryRole,
    patch: patch ? patch.split('.').slice(0, 2).join('.') : 'CURRENT_PATCH',
    summary: 'Replace with verified six-item build summary.',
    summonerSpells: ['Flash', 'Replace'],
    runes: {
      primaryTree: 'Replace',
      primary: ['Keystone', 'Rune 2', 'Rune 3', 'Rune 4'],
      secondaryTree: 'Replace',
      secondary: ['Rune 1', 'Rune 2'],
      shards: ['Offense shard', 'Flex shard', 'Defense shard']
    },
    weakAgainst: ['Counter 1', 'Counter 2', 'Counter 3', 'Counter 4', 'Counter 5'],
    sources: sourceLinksForChampion(champion).slice(0, 3)
  };

  return JSON.stringify(template, null, 2);
}

export function sourceCandidateForChampion(champion: Champion, items: RiotItem[], patch: string) {
  const role = inferRoles(champion)[0] ?? 'Mid';
  const recommendation = recommendBuild({
    champion,
    role,
    gameState: 'Even',
    enemies: [],
    items
  });
  const setup = createGeneratedSetup(champion, role);
  const buildItems = [
    ...recommendation.boots.slice(0, 1),
    ...recommendation.core,
    ...recommendation.late.slice(0, 2)
  ];

  return {
    championId: champion.id,
    championName: champion.name,
    status: 'candidate-needs-two-source-review',
    role,
    patch: patch ? patch.split('.').slice(0, 2).join('.') : 'CURRENT_PATCH',
    summary: buildItems.map((entry) => entry.item.name).join(', '),
    itemIds: buildItems.map((entry) => entry.item.id),
    summonerSpells: setup.summonerSpells,
    runes: setup.runes,
    weakAgainst: getWeakAgainst(champion).slice(0, 5),
    sources: sourceLinksForChampion(champion),
    verificationChecklist: [
      'Confirm primary role and lane from at least two sources.',
      'Confirm first three core items and boots.',
      'Confirm final/situational items.',
      'Confirm summoner spells.',
      'Confirm full rune page and shards.',
      'Confirm weak matchups/counters.'
    ]
  };
}

export function sourceCompactPacketForChampion(champion: Champion, patch: string) {
  const role = inferRoles(champion)[0] ?? 'Mid';

  return {
    c: champion.id,
    r: role,
    p: patch ? patch.split('.').slice(0, 2).join('.') : 'CURRENT_PATCH',
    stats: {
      tier: '',
      wr: '',
      rank: '',
      pr: '',
      br: '',
      games: ''
    },
    spells: ['', ''],
    runes: {
      p: '',
      pr: ['', '', '', ''],
      s: '',
      sr: ['', ''],
      shards: ['', '', '']
    },
    skill: {
      max: ['', '', ''],
      order: ''
    },
    counters: ['', '', '', '', ''],
    items: {
      start: [],
      boots: [],
      core: [],
      fourth: [],
      fifth: [],
      sixth: []
    },
    src: sourceLinksForChampion(champion).slice(0, 3).map((source) => source.url)
  };
}

export function createSourceRoleCoverage(champions: Champion[]) {
  return roles.map((role) => {
    const roleChampions = champions.filter((champion) => inferRoles(champion).includes(role));
    const checked = roleChampions.filter((champion) => getSourceCheckedBuild(champion.id)).length;
    const total = roleChampions.length;
    return {
      role,
      checked,
      total,
      percent: total ? Math.round((checked / total) * 100) : 0
    };
  });
}

export function validateSourceBuildJson(value: string, champions: Champion[]): { valid: boolean; message: string; entry?: SourceCheckedBuild | SourceCheckedBuild[] } {
  try {
    const parsed = JSON.parse(value) as Partial<SourceCheckedBuild> | Array<Partial<SourceCheckedBuild>>;
    const entries = Array.isArray(parsed) ? parsed : [parsed];
    const missing: string[] = [];

    entries.forEach((entry, index) => {
      const label = entries.length > 1 ? `entry ${index + 1}: ` : '';
      if (!entry.championId || !champions.some((champion) => champion.id === entry.championId)) missing.push(`${label}valid championId`);
      if (!entry.role) missing.push(`${label}role`);
      if (!entry.patch) missing.push(`${label}patch`);
      if (!entry.summary || entry.summary.includes('Replace')) missing.push(`${label}verified summary`);
      if (!Array.isArray(entry.summonerSpells) || entry.summonerSpells.length < 2 || entry.summonerSpells.some((spell) => spell.includes('Replace'))) missing.push(`${label}two summoner spells`);
      if (!entry.runes?.primaryTree || entry.runes.primaryTree === 'Replace') missing.push(`${label}primary rune tree`);
      if (!Array.isArray(entry.runes?.primary) || entry.runes.primary.length < 4 || entry.runes.primary.some((rune) => rune.includes('Rune') || rune.includes('Keystone'))) missing.push(`${label}four primary runes`);
      if (!entry.runes?.secondaryTree || entry.runes.secondaryTree === 'Replace') missing.push(`${label}secondary rune tree`);
      if (!Array.isArray(entry.runes?.secondary) || entry.runes.secondary.length < 2 || entry.runes.secondary.some((rune) => rune.includes('Rune'))) missing.push(`${label}two secondary runes`);
      if (!Array.isArray(entry.runes?.shards) || entry.runes.shards.length < 3 || entry.runes.shards.some((shard) => shard.includes('shard'))) missing.push(`${label}three shards`);
      if (!Array.isArray(entry.weakAgainst) || entry.weakAgainst.length < 3 || entry.weakAgainst.some((counter) => counter.includes('Counter'))) missing.push(`${label}at least three weak matchups`);
      if (!Array.isArray(entry.sources) || entry.sources.length < 2) missing.push(`${label}at least two sources`);
    });

    if (missing.length) {
      return { valid: false, message: `Missing or placeholder fields: ${missing.join(', ')}.` };
    }

    const typedEntries = entries as SourceCheckedBuild[];
    return {
      valid: true,
      message: Array.isArray(parsed) ? `Valid source-checked batch with ${typedEntries.length} entries.` : `Valid source-checked entry for ${typedEntries[0].championId}.`,
      entry: Array.isArray(parsed) ? typedEntries : typedEntries[0]
    };
  } catch {
    return { valid: false, message: 'JSON is not valid yet.' };
  }
}

export function sourceBuildTypeScriptEntry(entry: SourceCheckedBuild | SourceCheckedBuild[]) {
  const entries = Array.isArray(entry) ? entry : [entry];
  return entries.map((candidate) => `  ${JSON.stringify(candidate, null, 2).replace(/\n/g, '\n  ')},`).join('\n');
}

import type { GeneratedGuide } from '../data/guides';
import { getWeakAgainst } from '../data/matchups';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import type { BuildRecommendation, Champion, ChampionDetails, GameState, Recommendation, Role } from '../types';
import { toTitleCase } from './format';

export type BotTab = 'Overview' | 'Runes' | 'Items' | 'Game Plan' | 'Tips';

export type BotItem = {
  name: string;
  why: string;
  cost?: number;
  priority?: 'HIGH' | 'MED' | 'SITUATIONAL';
  when?: string;
};

export type BuildBotGuide = {
  champion: string;
  title: string;
  role: Role;
  lane: string;
  playstyle: string;
  archetype: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  patch: string;
  tier: 'S' | 'A' | 'B';
  counters: {
    hardCounters: string[];
    softCounters: string[];
    strongAgainst: string[];
  };
  summoners: {
    primary: string;
    secondary: string;
    alternatives: string[];
    note: string;
  };
  runes: {
    keystone: string;
    keystoneWhy: string;
    primaryTree: string;
    primaryRunes: Array<{ name: string; why: string }>;
    secondaryTree: string;
    secondaryRunes: Array<{ name: string; why: string }>;
    shards: string[];
    altKeystone: string;
    altKeystoneWhy: string;
  };
  skillOrder: {
    level1: string;
    level2: string;
    level3: string;
    max1: string;
    max2: string;
    max3: string;
    ult: string;
    level1Why: string;
    maxOrderWhy: string;
  };
  items: {
    startingItems: BotItem[];
    startingAlternative: BotItem[];
    firstBack: {
      ideal: string;
      minimum: string;
      note: string;
    };
    coreItems: Array<BotItem & { order: number; cost: number }>;
    boots: {
      standard: string;
      standardWhy: string;
      alternative: string;
      alternativeWhy: string;
    };
    situationalItems: BotItem[];
    fullBuildOrder: string[];
  };
  powerSpikes: Array<{ timing: string; description: string }>;
  lanePhase: {
    earlyGame: string;
    tradingPattern: string;
    backTiming: string;
    warding: string;
  };
  midGame: string;
  lateGame: string;
  teamfightRole: string;
  tips: string[];
  commonMistakes: string[];
  matchupTips: Record<string, string>;
};

export function createBuildBotGuide(options: {
  champion: Champion;
  details: ChampionDetails | null;
  role: Role;
  gameState: GameState;
  enemies: Champion[];
  recommendations: BuildRecommendation;
  sourceCheckedBuild?: SourceCheckedBuild;
  guide: GeneratedGuide | null;
  patch: string;
}): BuildBotGuide {
  const { champion, details, role, enemies, recommendations, sourceCheckedBuild, guide, patch } = options;
  const maxOrder = guide?.maxOrder ?? ['Q', 'E', 'W'];
  const runes = createBotRunes(champion, role, sourceCheckedBuild);
  const summoners = createBotSummoners(champion, role, sourceCheckedBuild);
  const core = recommendations.core.slice(0, 3);
  const boots = recommendations.boots;
  const situational = recommendations.situational.slice(0, 6);
  const hardCounters = sourceCheckedBuild?.weakAgainst.length ? sourceCheckedBuild.weakAgainst : getWeakAgainst(champion);
  const softCounters = enemies.length ? enemies.map((enemy) => enemy.name) : createSoftCounterPool(champion, role);
  const strongAgainst = createStrongAgainstPool(champion);
  const firstCore = core[0]?.item;
  const secondCore = core[1]?.item;

  return {
    champion: champion.name,
    title: details?.title ? toTitleCase(details.title) : createBotTitle(champion),
    role,
    lane: `${role} ${role === 'ADC' ? 'Lane' : role === 'Jungle' ? 'Path' : 'Lane'}`,
    playstyle: createPlaystyle(champion, role),
    archetype: champion.tags.join(' / ') || 'Flex Pick',
    difficulty: createDifficulty(champion),
    patch,
    tier: sourceCheckedBuild ? 'S' : recommendations.profile.source === 'curated' ? 'A' : 'B',
    counters: {
      hardCounters: hardCounters.slice(0, 5),
      softCounters: softCounters.slice(0, 5),
      strongAgainst: strongAgainst.slice(0, 5)
    },
    summoners,
    runes,
    skillOrder: {
      level1: guide?.levelOne ?? maxOrder[0],
      level2: guide?.levelTwo ?? maxOrder[1],
      level3: maxOrder[2],
      max1: maxOrder[0],
      max2: maxOrder[1],
      max3: maxOrder[2],
      ult: 'R at 6, 11, 16',
      level1Why: createLevelOneReason(champion, details, maxOrder[0]),
      maxOrderWhy: guide?.skillNotes.join(' ') ?? `Max ${maxOrder.join(' into ')} for the most reliable ${role} curve.`
    },
    items: {
      startingItems: createStartingItems(champion, role, recommendations),
      startingAlternative: createStartingAlternatives(champion, role),
      firstBack: {
        ideal: firstCore ? `${firstCore.name} components (${Math.min(firstCore.gold, 1300).toLocaleString()}g+)` : 'Best first component at 1,100-1,300g',
        minimum: createMinimumBack(champion),
        note: `Recall before a major ${role === 'Jungle' ? 'objective' : 'wave crash'} if you can buy a real component. If behind, take the minimum back instead of sitting on unspent gold.`
      },
      coreItems: core.map((entry, index) => ({
        name: entry.item.name,
        order: index + 1,
        cost: entry.item.gold,
        why: entry.reasons.slice(0, 2).join(' ') || `${entry.item.name} is one of the highest scoring items for this champion profile.`
      })),
      boots: {
        standard: boots[0]?.item.name ?? 'Best scoring boots',
        standardWhy: boots[0]?.reasons.slice(0, 2).join(' ') || 'Default boots preserve the strongest combat breakpoint.',
        alternative: boots[1]?.item.name ?? (role === 'ADC' ? "Berserker's Greaves" : 'Ionian Boots of Lucidity'),
        alternativeWhy: boots[1]?.reasons.slice(0, 2).join(' ') || 'Swap when the matchup demands haste, tenacity, or a different defensive profile.'
      },
      situationalItems: situational.map((entry, index) => ({
        name: entry.item.name,
        why: entry.reasons.slice(0, 2).join(' ') || 'Situational counter-item for this draft.',
        when: createItemTrigger(entry, enemies),
        priority: index < 2 ? 'HIGH' : index < 4 ? 'MED' : 'SITUATIONAL'
      })),
      fullBuildOrder: [
        ...recommendations.starters.slice(0, 1).map((entry) => entry.item.name),
        boots[0]?.item.name,
        ...core.map((entry) => entry.item.name),
        secondCore ? recommendations.late[0]?.item.name : undefined,
        recommendations.situational[0]?.item.name
      ].filter((name): name is string => Boolean(name)).slice(0, 6)
    },
    powerSpikes: [
      { timing: 'Level 2-3', description: `First full trade pattern appears once ${maxOrder.slice(0, 3).join('/')} are available.` },
      { timing: 'Level 6', description: 'Ultimate unlock creates your first real all-in, escape, or objective-fight window.' },
      { timing: firstCore ? `${firstCore.name}` : 'First item', description: 'Your first completed item is the moment to force wave control and objective setup.' },
      { timing: secondCore ? `${firstCore?.name} + ${secondCore.name}` : 'Two items', description: 'Two-item fights are where your champion identity becomes most reliable.' },
      { timing: 'Full build', description: 'Play around vision and cooldown discipline because one death can decide Baron, Elder, or the final push.' }
    ],
    lanePhase: {
      earlyGame: createEarlyGamePlan(champion, role, options.gameState),
      tradingPattern: createTradingPattern(champion, details, maxOrder),
      backTiming: `First back ideally at 1,100-1,300g; minimum back is ${createMinimumBack(champion)}. Crash the wave or reset after forcing enemy summoners.`,
      warding: createWardingPlan(role)
    },
    midGame: createMidGamePlan(champion, role),
    lateGame: createLateGamePlan(champion, role),
    teamfightRole: createTeamfightRole(champion, role),
    tips: createBotTips(champion, role, maxOrder, firstCore?.name),
    commonMistakes: createBotMistakes(champion, role),
    matchupTips: {
      vsAssassins: 'Preserve defensive cooldowns until they commit. Consider defensive boots, stasis, armor, shields, or Exhaust depending on your role.',
      vsTanks: 'Move penetration or anti-tank damage earlier. Do not waste burst on frontline unless objectives force the fight.',
      vsEnchanters: 'Prioritize anti-heal or anti-shield effects when their protection is deciding fights. Look for windows before shields refresh.',
      vsPokers: 'Start with more sustain, concede bad CS when needed, and trade after their key poke spell misses.',
      currentDraft: enemies.length ? `Current enemy draft: ${enemies.map((enemy) => enemy.name).join(', ')}. Adapt situational slots before third item.` : 'Select enemy champions to make this row draft-specific.'
    }
  };
}

export function formatBotKey(value: string) {
  return value.replace(/^vs/, 'vs ').replace(/([A-Z])/g, ' $1').trim();
}

function createBotRunes(champion: Champion, role: Role, sourceCheckedBuild?: SourceCheckedBuild): BuildBotGuide['runes'] {
  if (sourceCheckedBuild) {
    const [keystone, ...primary] = sourceCheckedBuild.runes.primary;
    return {
      keystone,
      keystoneWhy: `${keystone} is source-checked for ${champion.name} ${role} and supports the current primary trading pattern.`,
      primaryTree: sourceCheckedBuild.runes.primaryTree,
      primaryRunes: primary.map((name) => ({ name, why: createRuneReason(name, champion) })),
      secondaryTree: sourceCheckedBuild.runes.secondaryTree,
      secondaryRunes: sourceCheckedBuild.runes.secondary.map((name) => ({ name, why: createRuneReason(name, champion) })),
      shards: sourceCheckedBuild.runes.shards,
      altKeystone: createAltKeystone(champion, keystone),
      altKeystoneWhy: createAltKeystoneReason(champion)
    };
  }

  if (champion.tags.includes('Marksman')) {
    return botRunePreset(champion, 'Lethal Tempo', 'Precision', ['Presence of Mind', 'Legend: Bloodline', 'Coup de Grace'], 'Sorcery', ['Absolute Focus', 'Gathering Storm'], ['Attack Speed', 'Adaptive Force', 'Health Scaling'], 'Fleet Footwork');
  }
  if (champion.tags.includes('Assassin')) {
    return botRunePreset(champion, 'Electrocute', 'Domination', ['Sudden Impact', 'Eyeball Collection', 'Ultimate Hunter'], 'Precision', ['Triumph', 'Coup de Grace'], ['Adaptive Force', 'Adaptive Force', 'Health Scaling'], 'Conqueror');
  }
  if (champion.tags.includes('Fighter')) {
    return botRunePreset(champion, 'Conqueror', 'Precision', ['Triumph', 'Legend: Haste', 'Last Stand'], 'Resolve', ['Second Wind', 'Overgrowth'], ['Adaptive Force', 'Adaptive Force', 'Health Scaling'], 'Grasp of the Undying');
  }
  if (champion.tags.includes('Tank')) {
    return botRunePreset(champion, 'Grasp of the Undying', 'Resolve', ['Shield Bash', 'Second Wind', 'Overgrowth'], 'Inspiration', ['Biscuit Delivery', 'Cosmic Insight'], ['Attack Speed', 'Health Scaling', 'Health Scaling'], 'Aftershock');
  }
  if (champion.tags.includes('Support')) {
    return botRunePreset(champion, 'Guardian', 'Resolve', ['Font of Life', 'Bone Plating', 'Revitalize'], 'Inspiration', ['Biscuit Delivery', 'Cosmic Insight'], ['Ability Haste', 'Move Speed', 'Health Scaling'], 'Summon Aery');
  }
  return botRunePreset(champion, 'Arcane Comet', 'Sorcery', ['Manaflow Band', 'Transcendence', 'Scorch'], 'Inspiration', ['Biscuit Delivery', 'Cosmic Insight'], ['Adaptive Force', 'Adaptive Force', 'Health Scaling'], 'Electrocute');
}

function botRunePreset(
  champion: Champion,
  keystone: string,
  primaryTree: string,
  primary: string[],
  secondaryTree: string,
  secondary: string[],
  shards: string[],
  altKeystone: string
): BuildBotGuide['runes'] {
  return {
    keystone,
    keystoneWhy: createRuneReason(keystone, champion),
    primaryTree,
    primaryRunes: primary.map((name) => ({ name, why: createRuneReason(name, champion) })),
    secondaryTree,
    secondaryRunes: secondary.map((name) => ({ name, why: createRuneReason(name, champion) })),
    shards,
    altKeystone,
    altKeystoneWhy: createAltKeystoneReason(champion)
  };
}

function createBotSummoners(champion: Champion, role: Role, sourceCheckedBuild?: SourceCheckedBuild): BuildBotGuide['summoners'] {
  const checked = sourceCheckedBuild?.summonerSpells;
  const primary = checked?.[0] ?? 'Flash';
  const secondary = checked?.[1] ?? (role === 'Jungle' ? 'Smite' : role === 'ADC' ? 'Barrier' : champion.tags.includes('Assassin') ? 'Ignite' : role === 'Top' ? 'Teleport' : 'Ignite');

  return {
    primary,
    secondary,
    alternatives: [
      'Teleport when the lane is poke-heavy or you need side-lane macro',
      'Barrier into burst lanes where one shield changes all-in math',
      'Exhaust when a fed diver or assassin can reach your carry line'
    ],
    note: `${primary} is the anchor spell. Pair it with ${secondary} by default, then swap based on lane threat and teamfight job.`
  };
}

function createStartingItems(champion: Champion, role: Role, recommendations: BuildRecommendation): BotItem[] {
  const firstStarter = recommendations.starters[0]?.item.name;
  if (firstStarter) {
    return [
      { name: firstStarter, why: recommendations.starters[0].reasons.slice(0, 2).join(' ') || 'Highest scoring start for this champion profile.' },
      { name: 'Health Potion', why: 'Keeps lane stable through first trade and first recall timing.' }
    ];
  }
  if (role === 'Support') return [{ name: 'World Atlas', why: 'Support quest start for income, wards, and lane tempo.' }];
  if (champion.tags.includes('Mage')) return [{ name: "Doran's Ring", why: 'AP, health, and mana support safer early trading.' }];
  if (champion.tags.includes('Marksman')) return [{ name: "Doran's Blade", why: 'Best default combat start for lane DPS and sustain.' }];
  return [{ name: "Doran's Shield", why: 'Stable melee start when the matchup can poke or punish early CS.' }];
}

function createStartingAlternatives(champion: Champion, role: Role): BotItem[] {
  if (role === 'Jungle') return [{ name: 'Defensive jungle pet', why: 'Take the safer pet when early invades or burst lanes threaten your first clear.' }];
  if (champion.tags.includes('Mage')) return [{ name: 'Tear or extra sustain start', why: 'Use in lanes where mana or poke will decide the first eight minutes.' }];
  if (champion.tags.includes('Tank')) return [{ name: "Doran's Shield", why: 'Best into ranged poke or lanes where survival beats early damage.' }];
  return [{ name: 'Long Sword + refillable', why: 'Greedier component start when you control the lane and want a faster first item.' }];
}

function createMinimumBack(champion: Champion) {
  if (champion.tags.includes('Mage')) return 'Amplifying Tome + Control Ward (500-600g)';
  if (champion.tags.includes('Marksman')) return 'Long Sword + boots/control ward (650-700g)';
  if (champion.tags.includes('Tank')) return 'Ruby Crystal or defensive cloth/null component (400-800g)';
  return 'Long Sword or defensive component (350-800g)';
}

function createItemTrigger(entry: Recommendation, enemies: Champion[]) {
  const reason = entry.reasons.join(' ').toLowerCase();
  if (reason.includes('heal')) return 'enemy sustain or healing support is changing fights';
  if (reason.includes('tank') || reason.includes('penetration')) return 'enemy frontline starts stacking resistances';
  if (reason.includes('burst') || reason.includes('assassin')) return 'enemy assassins can reach you before your team peels';
  if (reason.includes('shield')) return 'enemy shields are blocking your kill windows';
  if (enemies.length) return `current draft has ${enemies.map((enemy) => enemy.name).slice(0, 3).join(', ')}`;
  return 'draft or game state calls for this counter-stat';
}

function createPlaystyle(champion: Champion, role: Role) {
  if (champion.tags.includes('Assassin')) return 'Burst, flank pressure, and target isolation';
  if (champion.tags.includes('Marksman')) return 'Scaling DPS, spacing, and front-to-back teamfighting';
  if (champion.tags.includes('Tank')) return 'Engage, peel, and durable frontline control';
  if (champion.tags.includes('Support')) return role === 'Support' ? 'Vision control, lane setup, and team utility' : 'Utility skirmishing';
  if (champion.tags.includes('Fighter')) return 'Extended trades, side-lane pressure, and skirmish control';
  return 'Poke, wave control, and burst windows';
}

function createDifficulty(champion: Champion): BuildBotGuide['difficulty'] {
  if (['Azir', 'Aphelios', 'Gangplank', 'Hwei', 'Kalista', 'Nidalee', 'Qiyana', 'Riven', 'Yasuo', 'Yone'].includes(champion.id)) return 'Hard';
  if (champion.tags.includes('Assassin') || champion.tags.includes('Mage')) return 'Medium';
  return 'Easy';
}

function createStrongAgainstPool(champion: Champion) {
  if (champion.tags.includes('Assassin')) return ['Lux', 'Xerath', 'VelKoz', 'Ziggs', 'Jinx'];
  if (champion.tags.includes('Marksman')) return ['Garen', 'Darius', 'Mordekaiser', 'Illaoi', 'DrMundo'];
  if (champion.tags.includes('Tank')) return ['Zed', 'Talon', 'Qiyana', 'Rengar', 'Nocturne'];
  if (champion.tags.includes('Mage')) return ['Darius', 'Sett', 'Garen', 'Nasus', 'Olaf'];
  return ['immobile carries', 'short range bruisers', 'low mobility mages', 'scaling lanes', 'weak early lanes'];
}

function createSoftCounterPool(champion: Champion, role: Role) {
  if (role === 'Top') return ['Renekton', 'Gwen', 'Camille', 'Jax', 'Kennen'];
  if (role === 'Jungle') return ['Lee Sin', 'Viego', 'Jarvan IV', 'Xin Zhao', 'Nocturne'];
  if (role === 'ADC') return ['Jhin', 'Ashe', 'KaiSa', 'Xayah', 'Ezreal'];
  if (role === 'Support') return ['Thresh', 'Nautilus', 'Rakan', 'Lulu', 'Nami'];
  return champion.tags.includes('Assassin') ? ['Ahri', 'Sylas', 'LeBlanc', 'Akali', 'Fizz'] : ['Orianna', 'Syndra', 'Viktor', 'Ahri', 'Taliyah'];
}

function createLevelOneReason(champion: Champion, details: ChampionDetails | null, ability: string) {
  const spell = botAbilityName(details, ability);
  if (spell) return `${spell} gives the cleanest first wave and trade setup.`;
  if (champion.tags.includes('Marksman')) return 'It gives the safest first wave and trading pattern.';
  return 'It gives the strongest first-wave control and safest early trade.';
}

function createEarlyGamePlan(champion: Champion, role: Role, gameState: GameState) {
  if (role === 'Jungle') return 'Path toward the lane with the best crowd control, preserve smite tempo, and reset before first dragon or Voidgrub fight.';
  if (role === 'Support') return 'Control level 2, fight for bush access, and ward before the first jungle timing can punish your lane.';
  if (gameState === 'Behind') return 'Keep the wave closer to your tower, trade only on cooldown advantage, and value clean recalls over greedy plates.';
  if (champion.tags.includes('Assassin')) return 'Conserve health until level 3, thin the wave, then threaten short all-ins when the enemy key cooldown misses.';
  return 'Play for safe CS, first push when possible, and avoid trading without a minion or cooldown advantage.';
}

function createTradingPattern(champion: Champion, details: ChampionDetails | null, maxOrder: string[]) {
  const names = maxOrder.map((key) => botAbilityName(details, key) ?? key);
  if (champion.tags.includes('Assassin')) return `${names[0]} poke or setup into ${names[1]} engage, hold ${names[2]} until escape or finishing damage is guaranteed.`;
  if (champion.tags.includes('Marksman')) return `Auto when the enemy last-hits, use ${names[0]} to punish movement, and save ${names[2]} for peel or chase.`;
  if (champion.tags.includes('Tank')) return `Trade when your crowd control is up, absorb the first spell, then use ${names[0]} and ${names[1]} to force a short winning window.`;
  return `Use ${names[0]} for poke or wave control, follow with ${names[1]} when they step forward, and keep ${names[2]} for safety or confirmed burst.`;
}

function botAbilityName(details: ChampionDetails | null, key: string) {
  return details?.spells.find((spell) => spell.key === key)?.name;
}

function createWardingPlan(role: Role) {
  if (role === 'Jungle') return 'Ward enemy raptor/blue entrance after first reset and sweep before objective setup.';
  if (role === 'Support') return 'Ward river brush at level 2-3, then rotate control wards between dragon pixel, tri-brush, and lane brush.';
  if (role === 'Top') return 'Ward river brush before the third wave crashes; swap to tri-brush ward when pushing past river.';
  if (role === 'ADC') return 'Ward river or tri-brush based on wave position and save trinket for jungle timing after first crash.';
  return 'Ward one side of river, lean to that side while trading, and refresh vision before roaming.';
}

function createMidGamePlan(champion: Champion, role: Role) {
  if (role === 'Jungle') return 'Use item spikes to start objectives only when nearby lanes can move first. Trade cross-map camps when the enemy jungler shows.';
  if (champion.tags.includes('Assassin')) return 'Push side waves, disappear into fog, and threaten carries before objectives spawn.';
  if (champion.tags.includes('Marksman')) return 'Catch safe mid waves, rotate with support vision, and avoid side-lane assignments without cover.';
  return 'Move first after shoving, set deep vision around the next objective, and fight when your core cooldowns and first two items are ready.';
}

function createLateGamePlan(champion: Champion, role: Role) {
  if (champion.tags.includes('Tank')) return 'Stand between threats and carries, mark flank angles, and start fights only when follow-up is close.';
  if (champion.tags.includes('Assassin')) return 'Stay out of vision until the fight starts, then enter from a side angle onto the highest-value carry.';
  if (champion.tags.includes('Marksman')) return 'Play behind frontline, hit the closest safe target, and save mobility or cleanse effects for the first engage.';
  return 'Hold range, poke before commitment, and spend defensive cooldowns only when a kill or objective is guaranteed.';
}

function createTeamfightRole(champion: Champion, role: Role) {
  if (role === 'Support') return 'Control vision, protect the carry line, and start or deny fights depending on your cooldowns.';
  if (champion.tags.includes('Tank')) return 'Primary engage or peel. Your job is to decide when the fight starts and who is allowed to reach your carries.';
  if (champion.tags.includes('Assassin')) return 'Threaten the backline from fog. Do not front-to-back unless the enemy carry is already zoned.';
  if (champion.tags.includes('Marksman')) return 'Consistent DPS carry. Stay alive first, then hit the closest target until a carry becomes safe to attack.';
  return 'Backline damage and control. Poke before fights and burst the highest-value target that steps into range.';
}

function createBotTips(champion: Champion, role: Role, maxOrder: string[], firstItem?: string) {
  return [
    `Track the enemy's key cooldown before using ${maxOrder[1]} aggressively.`,
    `Recall before objectives when you can complete ${firstItem ?? 'a core component'}; unspent gold loses fights.`,
    role === 'Jungle' ? 'Ping your path before camps spawn so lanes know which side can be protected.' : 'Crash the wave before roaming so you do not lose plates for free.',
    `Your ${maxOrder[0]} max is the center of the lane plan; trade when it is up and respect downtime.`,
    'Buy Control Wards on reset when an objective or side-lane setup is next.'
  ];
}

function createBotMistakes(champion: Champion, role: Role) {
  const generic = [
    'Forcing fights while sitting on enough gold for a completed component.',
    'Ignoring enemy jungle timing after pushing past river.',
    'Building luxury damage before buying the defensive or penetration item the draft requires.'
  ];
  if (role === 'Jungle') return ['Starting objectives without lane priority.', 'Ganking losing lanes without tracking enemy countergank.', ...generic].slice(0, 5);
  if (champion.tags.includes('Assassin')) return ['Showing on vision before a flank.', 'Using escape mobility for poke right before an objective fight.', ...generic].slice(0, 5);
  if (champion.tags.includes('Marksman')) return ['Walking past frontline to hit a carry.', 'Using mobility forward before enemy engage is down.', ...generic].slice(0, 5);
  return ['Trading into a larger minion wave.', 'Roaming before the wave is pushed.', ...generic].slice(0, 5);
}

function createRuneReason(rune: string, champion: Champion) {
  const normalized = rune.toLowerCase();
  if (normalized.includes('conqueror')) return 'Rewards extended trades and repeated spell/auto uptime.';
  if (normalized.includes('electrocute')) return 'Adds burst to short combo windows and kill-threat trades.';
  if (normalized.includes('lethal')) return 'Scales sustained DPS when fights last long enough to keep attacking.';
  if (normalized.includes('comet')) return 'Converts poke spells into lane pressure and chip damage.';
  if (normalized.includes('grasp')) return 'Strengthens short trades with health scaling and lane durability.';
  if (normalized.includes('guardian')) return 'Protects allies during all-ins and helps survive engage lanes.';
  if (normalized.includes('manaflow')) return 'Keeps mana stable through repeated lane trades.';
  if (normalized.includes('transcendence') || normalized.includes('haste')) return 'More haste means more frequent trading and safety tools.';
  if (normalized.includes('second wind') || normalized.includes('bone')) return 'Reduces lane punishment from poke or all-in patterns.';
  if (normalized.includes('gathering')) return 'Adds late-game scaling for longer games.';
  if (normalized.includes('coup') || normalized.includes('last stand')) return 'Improves damage when fights reach their finishing window.';
  if (champion.tags.includes('Tank')) return 'Adds durability or utility to make engage windows safer.';
  return 'Supports the champion’s default trading pattern and role identity.';
}

function createAltKeystone(champion: Champion, current: string) {
  const fallback = champion.tags.includes('Tank') ? 'Aftershock' : champion.tags.includes('Assassin') ? 'Conqueror' : champion.tags.includes('Marksman') ? 'Fleet Footwork' : 'Electrocute';
  return fallback === current ? 'First Strike' : fallback;
}

function createAltKeystoneReason(champion: Champion) {
  if (champion.tags.includes('Assassin')) return 'Swap when fights become extended or lane sustain matters more than instant burst.';
  if (champion.tags.includes('Marksman')) return 'Swap into lanes where survival and sustain matter more than maximum DPS.';
  if (champion.tags.includes('Tank')) return 'Swap when reliable engage matters more than lane trading.';
  return 'Take it when the matchup rewards shorter burst windows over standard poke or scaling.';
}

function createBotTitle(champion: Champion) {
  if (champion.tags.includes('Assassin')) return 'The Backline Threat';
  if (champion.tags.includes('Marksman')) return 'The Scaling Carry';
  if (champion.tags.includes('Tank')) return 'The Frontline Anchor';
  if (champion.tags.includes('Support')) return 'The Team Enabler';
  return 'The Control Threat';
}

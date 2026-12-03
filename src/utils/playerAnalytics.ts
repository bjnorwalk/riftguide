import type { RiotProfile } from '../riotApi';
import type { BuildRecommendation, Champion, RiotItem } from '../types';
import { average, clampScore, formatDuration, formatRole, normalizeName, winRate } from './format';
import { collectBuildItems, findItem, itemName } from './items';

export type PlayerTrackerSummary = {
  mainRole: string;
  bestChampion: string;
  bestChampionDetail: string;
  currentStreak: string;
  currentStreakDetail: string;
  timelineCoverage: string;
  timelineDetail: string;
  matchVolume: string;
  matchVolumeDetail: string;
};

export type PlayerTrend = {
  label: string;
  current: string;
  previous: string;
  delta: string;
  direction: 'positive' | 'negative' | 'neutral';
};

export type BuildAudit = {
  matchLabel: string;
  grade: string;
  score: number;
  firstPurchase: string;
  firstMajorPurchase: string;
  earlyDeaths: number;
  goldAt14: string;
  csAt14: string;
  spendAt14: string;
  unspentAt14: string;
  timelineAvailable: boolean;
  itemTiming: string[];
  purchaseTimeline: string[];
  deathWindows: string[];
  economyNotes: string[];
  notes: string[];
};

export type MatchBuildComparison = {
  matchId: string;
  championName: string;
  result: string;
  overlap: number;
  firstItem: string;
  missingItems: string[];
  extraItems: string[];
};

export type PersonalBuildInsight = {
  championGames: number;
  championWinRate: number;
  averageOverlap: number;
  disciplineScore: number;
  mostCommonFirstItem: string;
  recommendedFirstItem: string;
  recommendedItems: RiotItem[];
  commonItems: RiotItem[];
  bestMatchLabel: string;
  matchComparisons: MatchBuildComparison[];
  itemGaps: string[];
  notes: string[];
};

export function getRankedEntries(profile: RiotProfile) {
  return Array.isArray(profile.ranked)
    ? [...profile.ranked].sort((a, b) => queuePriority(a.queueType) - queuePriority(b.queueType))
    : [];
}

function queuePriority(queueType: string) {
  if (queueType === 'RANKED_SOLO_5x5') return 0;
  if (queueType === 'RANKED_FLEX_SR') return 1;
  return 2;
}

export function roleSummary(matches: RiotProfile['matches']) {
  const rows = new Map<string, { role: string; games: number; wins: number }>();

  matches.forEach((match) => {
    const role = match.teamPosition || 'UNKNOWN';
    const current = rows.get(role) ?? { role, games: 0, wins: 0 };
    current.games += 1;
    if (match.win) current.wins += 1;
    rows.set(role, current);
  });

  return [...rows.values()]
    .map((entry) => ({ ...entry, winRate: winRate(entry.wins, entry.games - entry.wins) }))
    .sort((a, b) => b.games - a.games);
}

export function buildCoachingNotes(profile: RiotProfile) {
  const notes: string[] = [];
  const recent = profile.matches;
  const wins = recent.filter((match) => match.win).length;
  const losses = recent.length - wins;
  const vision = average(recent.map((match) => match.visionScore));
  const damage = average(recent.map((match) => match.totalDamageDealtToChampions));
  const bestChampion = profile.championSummary[0];

  notes.push(`Recent win rate is ${winRate(wins, losses)}% over ${recent.length} loaded games.`);
  if (bestChampion) notes.push(`${bestChampion.championName} is your most frequent recent champion at ${bestChampion.winRate}% win rate.`);
  if (vision < 18) notes.push('Vision score is trending low; buy/control wards earlier and track objective setup windows.');
  if (damage > 0) notes.push(`Average champion damage is ${Math.round(damage).toLocaleString()}, useful for comparing carry impact by role.`);
  if (Array.isArray(profile.ranked) && profile.ranked[0]) {
    const rank = profile.ranked[0];
    notes.push(`${rank.queueType} is ${rank.tier} ${rank.rank} with ${rank.leaguePoints} LP.`);
  }

  return notes;
}

export function createNextGameGoals(profile: RiotProfile) {
  const recent = profile.matches;
  const avgDeaths = average(recent.map((match) => match.deaths));
  const avgCs = average(recent.map((match) => (match.totalMinionsKilled + match.neutralMinionsKilled) / Math.max(1, match.gameDuration / 60)));
  const avgVision = average(recent.map((match) => match.challenges.visionScorePerMinute ?? match.visionScore / Math.max(1, match.gameDuration / 60)));
  const avgDamage = average(recent.map((match) => match.challenges.damagePerMinute ?? match.totalDamageDealtToChampions / Math.max(1, match.gameDuration / 60)));
  const firstDeaths = recent.filter((match) => (match.timeline?.earlyDeaths ?? 0) > 0).length;
  const bestChampion = profile.championSummary[0];

  return [
    {
      title: 'Death Control',
      target: `Keep deaths at ${Math.max(2, Math.floor(avgDeaths)).toString()} or fewer.`,
      reason: firstDeaths ? `${firstDeaths}/${recent.length} loaded games include an early death window.` : 'Recent games show solid early survival; keep the discipline.'
    },
    {
      title: 'Economy Pace',
      target: `Aim for ${(avgCs + 0.4).toFixed(1)} CS/min or better.`,
      reason: `${avgCs.toFixed(1)} CS/min recent average; small economy gains speed up first and second item spikes.`
    },
    {
      title: 'Vision Habit',
      target: `Hold at least ${(avgVision + 0.15).toFixed(2)} vision/min.`,
      reason: `${avgVision.toFixed(2)} vision/min recent average; one extra ward cycle often prevents the first throw.`
    },
    {
      title: 'Damage Conversion',
      target: `Beat ${Math.round(avgDamage).toLocaleString()} damage/min on your main fight champion.`,
      reason: bestChampion ? `${bestChampion.championName} is your highest-volume recent champion at ${bestChampion.winRate}% WR.` : 'No champion pool summary yet, so use recent average as the baseline.'
    }
  ];
}

export function createPlayerTrackerSummary(profile: RiotProfile): PlayerTrackerSummary {
  const roleRows = roleSummary(profile.matches);
  const mainRole = roleRows[0] ? formatRole(roleRows[0].role) : 'Unknown';
  const bestChampion = [...profile.championSummary]
    .filter((entry) => entry.games >= 1)
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games)[0];
  const timelineGames = profile.matches.filter((match) => match.timeline?.available).length;
  const streak = createCurrentStreak(profile.matches);
  const firstGame = profile.matches[profile.matches.length - 1];
  const lastGame = profile.matches[0];
  const daySpan = firstGame && lastGame
    ? Math.max(1, Math.ceil((lastGame.gameCreation - firstGame.gameCreation) / 86_400_000))
    : 0;

  return {
    mainRole,
    bestChampion: bestChampion?.championName ?? 'No sample',
    bestChampionDetail: bestChampion ? `${bestChampion.games} games / ${bestChampion.winRate}% WR` : 'Load match history to track champion form',
    currentStreak: streak.label,
    currentStreakDetail: streak.detail,
    timelineCoverage: `${timelineGames}/${profile.matches.length}`,
    timelineDetail: 'matches with purchase/death timeline data',
    matchVolume: profile.matches.length ? `${profile.matches.length} games` : 'No games',
    matchVolumeDetail: daySpan ? `loaded across roughly ${daySpan} day${daySpan === 1 ? '' : 's'}` : 'load Riot data to start tracking'
  };
}

function createCurrentStreak(matches: RiotProfile['matches']) {
  if (!matches.length) return { label: 'No games', detail: 'No loaded match history' };
  const target = matches[0].win;
  let count = 0;
  for (const match of matches) {
    if (match.win !== target) break;
    count += 1;
  }
  return {
    label: `${count}${target ? 'W' : 'L'}`,
    detail: target ? 'active win streak in loaded games' : 'active loss streak in loaded games'
  };
}

export function createPlayerTrends(profile: RiotProfile): PlayerTrend[] {
  const recent = profile.matches.slice(0, 5);
  const previous = profile.matches.slice(5, 10);

  return [
    createTrend('Win Rate', recentWinRate(recent), recentWinRate(previous), '%', 0),
    createTrend('KDA', average(recent.map(matchKda)), average(previous.map(matchKda)), '', 2),
    createTrend('CS / Min', average(recent.map(matchCsPerMinute)), average(previous.map(matchCsPerMinute)), '', 1),
    createTrend('Damage / Min', average(recent.map(matchDamagePerMinute)), average(previous.map(matchDamagePerMinute)), '', 0),
    createTrend('Vision / Min', average(recent.map(matchVisionPerMinute)), average(previous.map(matchVisionPerMinute)), '', 2)
  ];
}

function createTrend(label: string, current: number, previous: number, suffix: string, digits: number): PlayerTrend {
  const delta = current - previous;
  const direction = Math.abs(delta) < 0.05 ? 'neutral' : delta > 0 ? 'positive' : 'negative';
  const formattedDelta = `${delta >= 0 ? '+' : ''}${delta.toFixed(digits)}${suffix}`;

  return {
    label,
    current: `${current.toFixed(digits)}${suffix}`,
    previous: `${previous.toFixed(digits)}${suffix}`,
    delta: formattedDelta,
    direction
  };
}

function recentWinRate(matches: RiotProfile['matches']) {
  const wins = matches.filter((match) => match.win).length;
  return winRate(wins, matches.length - wins);
}

export function analyzePersonalBuilds(
  profile: RiotProfile,
  champion: Champion,
  recommendations: BuildRecommendation,
  items: RiotItem[]
): PersonalBuildInsight {
  const recommendedIds = collectBuildItems(recommendations).map((entry) => Number(entry.item.id));
  const recommendedItems = recommendedIds
    .map((itemId) => findItem(itemId, items))
    .filter((item): item is RiotItem => Boolean(item))
    .slice(0, 8);
  const championMatches = profile.matches.filter((match) => normalizeName(match.championName) === normalizeName(champion.name));
  const sample = championMatches.length ? championMatches : profile.matches;
  const wins = championMatches.filter((match) => match.win).length;
  const championWinRate = winRate(wins, championMatches.length - wins);
  const matchComparisons = sample.slice(0, 8).map((match) => compareMatchBuild(match, recommendedIds, items));
  const overlaps = matchComparisons.map((comparison) => comparison.overlap);
  const firstItemCounts = new Map<number, number>();
  const itemCounts = new Map<number, number>();

  sample.forEach((match) => {
    const firstCompleted = match.items.find((itemId) => itemId > 0 && items.some((item) => Number(item.id) === itemId));
    if (firstCompleted) firstItemCounts.set(firstCompleted, (firstItemCounts.get(firstCompleted) ?? 0) + 1);
    match.items
      .filter((itemId) => itemId > 0 && findItem(itemId, items))
      .forEach((itemId) => itemCounts.set(itemId, (itemCounts.get(itemId) ?? 0) + 1));
  });

  const mostCommonFirstId = [...firstItemCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const mostCommonFirstItem = itemName(mostCommonFirstId, items) ?? 'No item sample';
  const recommendedFirstItem = recommendations.core[0]?.item.name ?? recommendations.boots[0]?.item.name ?? 'No recommendation';
  const commonItems = [...itemCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([itemId]) => findItem(itemId, items))
    .filter((item): item is RiotItem => Boolean(item))
    .slice(0, 8);
  const recentBuiltIds = new Set(sample.flatMap((match) => match.items.filter((itemId) => itemId > 0)));
  const missingRecommended = recommendedIds
    .filter((itemId) => !recentBuiltIds.has(itemId))
    .map((itemId) => itemName(itemId, items))
    .filter((name): name is string => Boolean(name))
    .slice(0, 4);
  const averageOverlap = Math.round(average(overlaps));
  const firstItemAligned = mostCommonFirstItem !== 'No item sample' && mostCommonFirstItem === recommendedFirstItem;
  const disciplineScore = clampScore(Math.round(averageOverlap * 0.75 + (firstItemAligned ? 15 : 0) + Math.min(10, championMatches.length * 2)));
  const bestComparison = [...matchComparisons].sort((a, b) => b.overlap - a.overlap)[0];
  const bestMatchLabel = bestComparison ? `${bestComparison.championName} ${bestComparison.result.toLowerCase()} matched ${bestComparison.overlap}%` : 'no comparable match';
  const notes: string[] = [];

  if (!championMatches.length) {
    notes.push(`No recent ${champion.name} games were loaded, so this compares the recommendation against your overall recent item habits.`);
  }
  if (averageOverlap < 35) {
    notes.push('Your recent builds differ heavily from the current recommendation; review the first two completed items before queueing.');
  } else if (averageOverlap < 65) {
    notes.push('Your build is partially aligned; situational items are probably where the app can help most.');
  } else {
    notes.push('Your recent build pattern is already close to the recommended path.');
  }
  if (mostCommonFirstItem !== 'No item sample' && recommendedFirstItem !== mostCommonFirstItem) {
    notes.push(`You often start ${mostCommonFirstItem}; compare that rush against ${recommendedFirstItem} for this draft.`);
  }
  if (missingRecommended.length) {
    notes.push(`Recommended items missing from your recent pattern: ${missingRecommended.join(', ')}.`);
  }

  return {
    championGames: championMatches.length,
    championWinRate,
    averageOverlap,
    disciplineScore,
    mostCommonFirstItem,
    recommendedFirstItem,
    recommendedItems,
    commonItems,
    bestMatchLabel,
    matchComparisons,
    itemGaps: missingRecommended.length ? missingRecommended : ['Your recent item pattern covers the main recommended items.'],
    notes
  };
}

function compareMatchBuild(match: RiotProfile['matches'][number], recommendedIds: number[], items: RiotItem[]): MatchBuildComparison {
  const recommendedSet = new Set(recommendedIds);
  const builtIds = match.items.filter((itemId) => itemId > 0 && findItem(itemId, items));
  const denominator = Math.min(builtIds.length, recommendedSet.size || builtIds.length);
  const overlap = denominator ? Math.round((builtIds.filter((itemId) => recommendedSet.has(itemId)).length / denominator) * 100) : 0;
  const missingItems = recommendedIds
    .filter((itemId) => !builtIds.includes(itemId))
    .map((itemId) => itemName(itemId, items))
    .filter((name): name is string => Boolean(name))
    .slice(0, 3);
  const extraItems = builtIds
    .filter((itemId) => !recommendedSet.has(itemId))
    .map((itemId) => itemName(itemId, items))
    .filter((name): name is string => Boolean(name))
    .slice(0, 3);

  return {
    matchId: match.matchId,
    championName: match.championName,
    result: match.win ? 'Win' : 'Loss',
    overlap,
    firstItem: itemName(builtIds[0], items) ?? 'No item',
    missingItems,
    extraItems
  };
}

export function auditRecentBuild(
  profile: RiotProfile,
  champion: Champion,
  recommendations: BuildRecommendation,
  items: RiotItem[]
): BuildAudit {
  const championMatch = profile.matches.find((match) => normalizeName(match.championName) === normalizeName(champion.name));
  const match = championMatch ?? profile.matches[0];
  const recommendedIds = collectBuildItems(recommendations).map((entry) => Number(entry.item.id));
  const recommendedSet = new Set(recommendedIds);

  if (!match) {
    return {
      matchLabel: `No recent matches loaded for ${profile.account.gameName}#${profile.account.tagLine}.`,
      grade: 'N/A',
      score: 0,
      firstPurchase: 'No data',
      firstMajorPurchase: 'No data',
      earlyDeaths: 0,
      goldAt14: 'No data',
      csAt14: 'No data',
      spendAt14: 'No data',
      unspentAt14: 'No data',
      timelineAvailable: false,
      itemTiming: ['Load Riot match history to generate an audit.'],
      purchaseTimeline: ['No purchase timeline loaded.'],
      deathWindows: ['No death timeline loaded.'],
      economyNotes: ['Load Riot timeline data to audit spend timing and recall windows.'],
      notes: ['The auditor needs recent matches from the Riot API before it can grade build execution.']
    };
  }

  const timeline = match.timeline;
  const builtItems = match.items.filter((itemId) => itemId > 0);
  const overlap = builtItems.length
    ? Math.round((builtItems.filter((itemId) => recommendedSet.has(itemId)).length / Math.min(builtItems.length, recommendedSet.size || builtItems.length)) * 100)
    : 0;
  const frame14 = nearestFrame(timeline?.goldByMinute ?? [], 14);
  const firstPurchaseName = itemName(timeline?.purchases[0]?.itemId, items) ?? itemName(builtItems[0], items) ?? 'No purchase';
  const firstMajorPurchase = timeline?.purchases.find((purchase) => purchase.minute >= 5);
  const firstMajorPurchaseName = itemName(firstMajorPurchase?.itemId, items) ?? itemName(builtItems[1], items) ?? 'No spike';
  const earlyDeaths = timeline?.earlyDeaths ?? estimateEarlyDeaths(match);
  const unspentAt14 = frame14?.currentGold ?? 0;
  const spentAt14 = frame14 ? Math.max(0, frame14.totalGold - frame14.currentGold) : 0;
  const spendEfficiency = frame14?.totalGold ? Math.round((spentAt14 / frame14.totalGold) * 100) : 0;
  const lateFirstSpikePenalty = firstMajorPurchase && firstMajorPurchase.minute > 13 ? 6 : 0;
  const score = clampScore(50 + Math.round(overlap * 0.35) - earlyDeaths * 8 + (frame14?.totalGold ? 8 : 0) + Math.round(spendEfficiency / 8) - lateFirstSpikePenalty);
  const notes: string[] = [];
  const economyNotes = createEconomyNotes(match, frame14, firstMajorPurchase);
  const purchaseTimeline = createPurchaseTimeline(match, items);
  const deathWindows = createDeathWindowRows(match);

  if (!timeline?.available) {
    notes.push('Timeline was not available for this loaded match, so the audit uses final items and scoreboard estimates.');
  }
  if (overlap < 40) notes.push('Final items had low overlap with the recommended path; review whether the draft required that pivot.');
  else if (overlap < 70) notes.push('Final items partly matched the recommendation; the main improvement is timing and situational swaps.');
  else notes.push('Final item path aligned well with the recommendation.');
  if (earlyDeaths >= 2) notes.push('Multiple early deaths reduce item timing reliability; consider safer components before greedy purchases.');
  if (frame14 && frame14.currentGold > 1100) notes.push('You held a large amount of unspent gold around 14 minutes; recall before objective fights when possible.');
  if (championMatch) notes.push(`Auditing your most recent loaded ${champion.name} match.`);
  else notes.push(`No recent ${champion.name} match was loaded, so this audits your latest available game.`);

  return {
    matchLabel: `${match.championName} ${match.teamPosition || 'Role?'} / ${match.win ? 'Win' : 'Loss'} / ${formatDuration(match.gameDuration)}`,
    grade: gradeAudit(score),
    score,
    firstPurchase: timeline?.firstPurchaseMinute !== undefined ? `${firstPurchaseName} @ ${timeline.firstPurchaseMinute}m` : firstPurchaseName,
    firstMajorPurchase: firstMajorPurchase ? `${firstMajorPurchaseName} @ ${firstMajorPurchase.minute}m` : firstMajorPurchaseName,
    earlyDeaths,
    goldAt14: frame14 ? frame14.totalGold.toLocaleString() : 'No timeline',
    csAt14: frame14 ? (frame14.minionsKilled + frame14.jungleMinionsKilled).toString() : 'No timeline',
    spendAt14: frame14 ? spentAt14.toLocaleString() : 'No timeline',
    unspentAt14: frame14 ? unspentAt14.toLocaleString() : 'No timeline',
    timelineAvailable: Boolean(timeline?.available),
    itemTiming: createItemTimingRows(match, recommendations, items),
    purchaseTimeline,
    deathWindows,
    economyNotes,
    notes
  };
}

function createItemTimingRows(match: RiotProfile['matches'][number], recommendations: BuildRecommendation, items: RiotItem[]) {
  const recommendedCore = recommendations.core.map((entry) => Number(entry.item.id));
  const purchases = match.timeline?.purchases ?? [];
  const rows = recommendedCore.slice(0, 4).map((itemId) => {
    const purchase = purchases.find((entry) => entry.itemId === itemId);
    const built = match.items.includes(itemId);
    const name = itemName(itemId, items) ?? `Item ${itemId}`;

    if (purchase) return `${name}: purchased around ${purchase.minute} minutes.`;
    if (built) return `${name}: present in final build, purchase timing unavailable.`;
    return `${name}: recommended but not seen in final items.`;
  });

  return rows.length ? rows : ['No core recommendation available to audit.'];
}

function createPurchaseTimeline(match: RiotProfile['matches'][number], items: RiotItem[]) {
  const purchases = match.timeline?.purchases ?? [];
  const rows = purchases
    .filter((purchase) => findItem(purchase.itemId, items))
    .slice(0, 8)
    .map((purchase) => `${itemName(purchase.itemId, items)} @ ${purchase.minute}m`);

  return rows.length ? rows : ['No purchase timeline loaded.'];
}

function createDeathWindowRows(match: RiotProfile['matches'][number]) {
  const deaths = match.timeline?.deaths ?? [];
  const rows = deaths.slice(0, 5).map((death) => `Death around ${death.minute}m${death.killerId ? ` to participant ${death.killerId}` : ''}.`);

  if (!rows.length && match.deaths > 0) return [`${match.deaths} deaths in final score, but exact timestamps were unavailable.`];
  return rows.length ? rows : ['No deaths found in the loaded match timeline.'];
}

function createEconomyNotes(
  match: RiotProfile['matches'][number],
  frame14: ReturnType<typeof nearestFrame>,
  firstMajorPurchase: RiotProfile['matches'][number]['timeline'] extends infer Timeline
    ? Timeline extends { purchases: Array<infer Purchase> }
      ? Purchase | undefined
      : never
    : never
) {
  const notes: string[] = [];

  if (!match.timeline?.available) {
    notes.push('No timeline frames were returned, so spend efficiency cannot be graded precisely.');
  }
  if (frame14) {
    const totalCs = frame14.minionsKilled + frame14.jungleMinionsKilled;
    const spent = Math.max(0, frame14.totalGold - frame14.currentGold);
    const spendPercent = frame14.totalGold ? Math.round((spent / frame14.totalGold) * 100) : 0;
    notes.push(`${spendPercent}% of earned gold was spent by 14 minutes, with ${frame14.currentGold.toLocaleString()} gold still held.`);
    notes.push(`${totalCs} CS at 14 minutes gives a ${Math.round(totalCs / 14)} CS/min lane-phase pace.`);
  }
  if (firstMajorPurchase && firstMajorPurchase.minute > 13) {
    notes.push(`First major purchase landed at ${firstMajorPurchase.minute} minutes; aim to complete a spike before second dragon or first major mid-game fight.`);
  }
  if (match.goldEarned / Math.max(1, match.gameDuration / 60) < 330) {
    notes.push('Gold income was low for the loaded game; prioritize safer farm windows before forcing expensive build paths.');
  }

  return notes.length ? notes : ['Economy timing looked stable for this loaded match.'];
}

function nearestFrame(frames: NonNullable<RiotProfile['matches'][number]['timeline']>['goldByMinute'], minute: number) {
  return frames.reduce<(typeof frames)[number] | null>((best, frame) => {
    if (!best) return frame;
    return Math.abs(frame.minute - minute) < Math.abs(best.minute - minute) ? frame : best;
  }, null);
}

function estimateEarlyDeaths(match: RiotProfile['matches'][number]) {
  if (match.gameDuration <= 900) return match.deaths;
  return Math.min(match.deaths, Math.round(match.deaths * 0.45));
}

function matchKda(match: RiotProfile['matches'][number]) {
  return (match.kills + match.assists) / Math.max(1, match.deaths);
}

function matchCsPerMinute(match: RiotProfile['matches'][number]) {
  return (match.totalMinionsKilled + match.neutralMinionsKilled) / Math.max(1, match.gameDuration / 60);
}

function matchDamagePerMinute(match: RiotProfile['matches'][number]) {
  return match.challenges.damagePerMinute ?? match.totalDamageDealtToChampions / Math.max(1, match.gameDuration / 60);
}

function matchVisionPerMinute(match: RiotProfile['matches'][number]) {
  return match.challenges.visionScorePerMinute ?? match.visionScore / Math.max(1, match.gameDuration / 60);
}

function gradeAudit(score: number) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'Needs work';
}

import { useMemo, useState } from 'react';
import { inferRoles } from '../data/archetypes';
import type { GuideFilters } from '../data/guides';
import { getWeakAgainst } from '../data/matchups';
import { championProfiles } from '../data/profiles';
import { getChampionAggregateStats } from '../data/sampleStats';
import { getSourceCheckedBuild, sourceCheckedBuilds } from '../data/sourceBuilds';
import { sourceCheckedTierRows } from '../data/sourceTierStats';
import { getChampionProfile } from '../recommender';
import type { RiotAggregateBuildData, RiotHighEloBuilds } from '../riotApi';
import type { Champion, RiotItem, Role, Rune } from '../types';
import { roles } from '../urlState';
import { findChampionByDisplayName, normalizeName, roleGlyph } from '../utils/format';
import { findItem } from '../utils/items';
import { createTierScore, tierFromScore } from '../utils/setupHelpers';
import { SearchBox } from './Common';
import type { TierRoleFilter, TierSortKey } from './Common';

type TierListRow = {
  champion: Champion;
  role: Role;
  tier: string;
  rankScore: number;
  sourceRank?: number;
  stats: ReturnType<typeof getChampionAggregateStats>;
  counters: string[];
};

export function ChampionTierList({
  champions,
  selectedChampion,
  selectedRole,
  filters,
  highEloBuilds,
  aggregateData,
  onChampionSelect
}: {
  champions: Champion[];
  selectedChampion: Champion;
  selectedRole: Role;
  filters: GuideFilters;
  highEloBuilds: RiotHighEloBuilds | null;
  aggregateData: RiotAggregateBuildData | null;
  onChampionSelect: (championId: string) => void;
}) {
  const [roleFilter, setRoleFilter] = useState<TierRoleFilter>('All');
  const [sortKey, setSortKey] = useState<TierSortKey>('rankScore');
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const sourceRows = sourceCheckedTierRows
      .filter((row) => roleFilter === 'All' || row.role === roleFilter)
      .flatMap<TierListRow>((sourceRow) => {
        const champion = findChampionByDisplayName(champions, sourceRow.championName);
        if (!champion) return [];
        const stats = getChampionAggregateStats(champion, sourceRow.role, highEloBuilds, aggregateData);
        return [{
          champion,
          role: sourceRow.role,
          tier: sourceRow.tier,
          rankScore: 1000 - sourceRow.rank,
          sourceRank: sourceRow.rank,
          stats,
          counters: getSourceCheckedBuild(champion.id, sourceRow.role)?.weakAgainst ?? getWeakAgainst(champion)
        }];
      });

    const rowCandidates: TierListRow[] = sourceRows.length ? sourceRows : champions.map((champion) => {
      const championRoles = inferRoles(champion);
      const rowRole = roleFilter === 'All'
        ? championRoles.includes(selectedRole)
          ? selectedRole
          : championRoles[0] ?? selectedRole
        : roleFilter;
      const stats = getChampionAggregateStats(champion, rowRole, highEloBuilds, aggregateData);
      const rankScore = createTierScore(stats);
      return {
        champion,
        role: rowRole,
        tier: stats.tier ?? tierFromScore(rankScore),
        rankScore,
        sourceRank: stats.rank,
        stats,
        counters: getSourceCheckedBuild(champion.id, rowRole)?.weakAgainst ?? getWeakAgainst(champion)
      };
    });
    const filtered = sourceRows.length ? rowCandidates : roleFilter === 'All'
      ? rowCandidates
      : rowCandidates.filter((row) => inferRoles(row.champion).includes(roleFilter));
    return filtered.sort((a, b) => rowValue(b, sortKey) - rowValue(a, sortKey));
  }, [aggregateData, champions, highEloBuilds, roleFilter, selectedRole, sortKey]);
  const visibleRows = showAll ? rows : rows.slice(0, 24);

  return (
    <section className="tier-list-panel">
      <div className="tier-list-header">
        <div>
          <p className="eyebrow">Champion Rankings</p>
          <h2>Tier list</h2>
          <p>
            {filters.rank} / {filters.region} / {filters.gameLength}. Source-checked rows now drive rank, role, tier, win rate, pick rate, ban rate, and match counts wherever the pasted table has data.
          </p>
          {aggregateData && (
            <p>
              Riot aggregate cache: {aggregateData.sampledMatches} matches / {aggregateData.totalParticipants} participants / {aggregateData.cacheHit ? 'cached' : 'fresh'}.
            </p>
          )}
        </div>
        <button className="lookup-button secondary" onClick={() => setShowAll((current) => !current)}>
          {showAll ? 'Show Top 24' : 'Show All'}
        </button>
      </div>

      <div className="tier-filter-row">
        {(['All', ...roles] as TierRoleFilter[]).map((entry) => (
          <button key={entry} className={roleFilter === entry ? 'active' : ''} onClick={() => setRoleFilter(entry)}>
            {entry}
          </button>
        ))}
        <span>{rows.length} ranked rows</span>
      </div>

      <div className="tier-table">
        <div className="tier-table-head">
          <span>Rank</span>
          <span>Role</span>
          <span>Champion</span>
          <button onClick={() => setSortKey('rankScore')}>Tier</button>
          <button onClick={() => setSortKey('winRate')}>Win Rate</button>
          <button onClick={() => setSortKey('pickRate')}>Pick Rate</button>
          <button onClick={() => setSortKey('banRate')}>Ban Rate</button>
          <span>Counter Picks</span>
          <button onClick={() => setSortKey('games')}>Matches</button>
        </div>
        {visibleRows.map((row, index) => (
          <button
            className={`tier-row ${row.champion.id === selectedChampion.id ? 'selected' : ''}`}
            key={`${row.champion.id}-${row.role}`}
            onClick={() => onChampionSelect(row.champion.id)}
          >
            <strong>{row.sourceRank ?? index + 1}</strong>
            <span>{roleGlyph(row.role)}</span>
            <span className="tier-champion-cell">
              <img src={row.champion.image} alt="" />
              {row.champion.name}
            </span>
            <em className={`tier-badge tier-${row.tier.toLowerCase().replace('+', 'plus')}`}>{row.tier}</em>
            <strong className="tier-win">{row.stats.winRate.toFixed(1)}%</strong>
            <span>{row.stats.pickRate.toFixed(1)}%</span>
            <span>{row.stats.banRate.toFixed(1)}%</span>
            <span className="counter-icons">
              {row.counters.slice(0, 6).map((counter) => {
                const counterChampion = findChampionByDisplayName(champions, counter);
                return counterChampion ? <img key={counter} src={counterChampion.image} alt="" title={counterChampion.name} /> : <i key={counter}>{counter.slice(0, 2)}</i>;
              })}
            </span>
            <span>{row.stats.games.toLocaleString()}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function rowValue(row: TierListRow, key: TierSortKey) {
  if (key === 'rankScore') return row.rankScore;
  return row.stats[key];
}

export function ChampionDiscovery({
  champions,
  items,
  runes,
  selectedChampion,
  onChampionSelect
}: {
  champions: Champion[];
  items: RiotItem[];
  runes: Rune[];
  selectedChampion: Champion;
  onChampionSelect: (championId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<TierRoleFilter>('All');
  const [playstyleFilter, setPlaystyleFilter] = useState('Any');
  const [itemFilter, setItemFilter] = useState('');
  const [runeFilter, setRuneFilter] = useState('');
  const [mechanicFilter, setMechanicFilter] = useState('Any');
  const itemOptions = useMemo(
    () => Array.from(new Set(sourceCheckedBuildsFullItemNames().concat(items.slice(0, 80).map((item) => item.name)))).sort((a, b) => a.localeCompare(b)),
    [items]
  );
  const runeOptions = useMemo(() => Array.from(new Set(runes.map((rune) => rune.name))).sort((a, b) => a.localeCompare(b)), [runes]);
  const rows = useMemo(() => {
    return champions
      .map((champion) => createDiscoveryRow(champion, items))
      .filter((row) => {
        const normalizedQuery = query.trim().toLowerCase();
        const matchesQuery = !normalizedQuery || row.searchText.includes(normalizedQuery);
        const matchesRole = roleFilter === 'All' || row.roles.includes(roleFilter);
        const matchesPlaystyle = playstyleFilter === 'Any' || row.playstyles.includes(playstyleFilter);
        const matchesMechanic = mechanicFilter === 'Any' || row.mechanics.includes(mechanicFilter);
        const matchesItem = !itemFilter || row.items.some((item) => normalizeName(item) === normalizeName(itemFilter));
        const matchesRune = !runeFilter || row.runes.some((rune) => normalizeName(rune) === normalizeName(runeFilter));
        return matchesQuery && matchesRole && matchesPlaystyle && matchesMechanic && matchesItem && matchesRune;
      })
      .sort((a, b) => b.score - a.score || a.champion.name.localeCompare(b.champion.name));
  }, [champions, itemFilter, items, mechanicFilter, playstyleFilter, query, roleFilter, runeFilter]);

  return (
    <section className="discovery-panel">
      <div className="tier-list-header">
        <div>
          <p className="eyebrow">Discovery</p>
          <h2>Find champions by role, build, rune, or playstyle</h2>
          <p>Local source builds, Data Dragon tags, item profiles, and rune data power this search without requiring extra Riot API calls.</p>
        </div>
        <strong>{rows.length} matches</strong>
      </div>

      <div className="discovery-filters">
        <SearchBox value={query} onChange={setQuery} placeholder="Search champion, tag, item, rune, mechanic..." />
        <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as TierRoleFilter)}>
          {(['All', ...roles] as TierRoleFilter[]).map((entry) => <option key={entry}>{entry}</option>)}
        </select>
        <select value={playstyleFilter} onChange={(event) => setPlaystyleFilter(event.target.value)}>
          {['Any', 'Assassin', 'Burst Mage', 'Control Mage', 'Marksman', 'Skirmisher', 'Bruiser', 'Tank', 'Enchanter', 'Engage Support', 'Poke'].map((entry) => <option key={entry}>{entry}</option>)}
        </select>
        <select value={mechanicFilter} onChange={(event) => setMechanicFilter(event.target.value)}>
          {['Any', 'dash', 'poke', 'crowd control', 'healing', 'shielding', 'scaling', 'frontline', 'pick potential', 'waveclear'].map((entry) => <option key={entry}>{entry}</option>)}
        </select>
        <select value={itemFilter} onChange={(event) => setItemFilter(event.target.value)}>
          <option value="">Any item</option>
          {itemOptions.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select value={runeFilter} onChange={(event) => setRuneFilter(event.target.value)}>
          <option value="">Any rune</option>
          {runeOptions.map((rune) => <option key={rune}>{rune}</option>)}
        </select>
      </div>

      <div className="discovery-grid">
        {rows.slice(0, 48).map((row) => (
          <button
            key={row.champion.id}
            className={`discovery-card ${row.champion.id === selectedChampion.id ? 'selected' : ''}`}
            onClick={() => onChampionSelect(row.champion.id)}
          >
            <img src={row.champion.image} alt="" />
            <div>
              <h3>{row.champion.name}</h3>
              <span>{row.roles.join(' / ')}</span>
              <p>{row.playstyles.slice(0, 3).join(', ')}</p>
              <small>{row.items.slice(0, 3).join(' -> ')}</small>
            </div>
            <em>{row.runes[0] ?? 'Flexible'}</em>
          </button>
        ))}
      </div>
    </section>
  );
}

function sourceCheckedBuildsFullItemNames() {
  return sourceCheckedBuilds.flatMap((build) => build.items?.fullBuild ?? []);
}

function createDiscoveryRow(champion: Champion, items: RiotItem[]) {
  const rolesForChampion = inferRoles(champion);
  const sourceBuild = getSourceCheckedBuild(champion.id);
  const primaryRole = rolesForChampion[0] ?? 'Mid';
  const profile = championProfiles.find((entry) => entry.championId === champion.id) ?? getChampionProfile(champion.id, primaryRole, champion);
  if (!profile) {
    return {
      champion,
      roles: rolesForChampion,
      playstyles: ['Flexible'],
      mechanics: [],
      items: [],
      runes: [],
      searchText: `${champion.name} ${champion.id} ${champion.tags.join(' ')}`.toLowerCase(),
      score: 0
    };
  }
  const itemNames = sourceBuild?.items?.fullBuild
    ?? profile.coreItems.map((itemId) => findItem(itemId ? Number(itemId) : undefined, items)?.name).filter((name): name is string => Boolean(name));
  const playstyles = inferPlaystyles(champion, profile.damageType, profile.wants);
  const mechanics = inferMechanics(champion, profile.wants, playstyles);
  const runesForChampion = sourceBuild?.runes.primary.concat(sourceBuild.runes.secondary) ?? defaultDiscoveryRunes(profile.damageType, playstyles);
  const stats = getChampionAggregateStats(champion, rolesForChampion[0] ?? 'Mid');
  const searchText = [
    champion.name,
    champion.id,
    champion.tags.join(' '),
    rolesForChampion.join(' '),
    playstyles.join(' '),
    mechanics.join(' '),
    itemNames.join(' '),
    runesForChampion.join(' '),
    profile.wants.join(' ')
  ].join(' ').toLowerCase();

  return {
    champion,
    roles: rolesForChampion,
    playstyles,
    mechanics,
    items: itemNames,
    runes: runesForChampion,
    searchText,
    score: (stats.tier === 'S+' ? 40 : stats.tier === 'S' ? 32 : stats.tier === 'A' ? 24 : 12) + stats.pickRate + stats.winRate / 10
  };
}

function inferPlaystyles(champion: Champion, damageType: string, wants: string[]) {
  const tags = new Set(champion.tags);
  const wanted = new Set(wants);
  const styles = new Set<string>();
  if (tags.has('Assassin')) styles.add('Assassin');
  if (tags.has('Marksman')) styles.add('Marksman');
  if (tags.has('Tank') || damageType === 'Tank') styles.add('Tank');
  if (tags.has('Support') || damageType === 'Enchanter') styles.add('Enchanter');
  if (tags.has('Fighter')) styles.add('Bruiser');
  if (tags.has('Mage')) styles.add(wanted.has('poke') ? 'Poke' : 'Control Mage');
  if (wanted.has('engage')) styles.add('Engage Support');
  if (wanted.has('snowball')) styles.add('Skirmisher');
  if (damageType === 'AP' && tags.has('Assassin')) styles.add('Burst Mage');
  return Array.from(styles).length ? Array.from(styles) : ['Flexible'];
}

function inferMechanics(champion: Champion, wants: string[], playstyles: string[]) {
  const text = `${champion.name} ${champion.tags.join(' ')} ${wants.join(' ')} ${playstyles.join(' ')}`.toLowerCase();
  const mechanics = new Set<string>();
  if (/akali|yasuo|yone|irelia|lee|riven|lucian|kai|samira|fiora|camille|zed|ekko|katarina/.test(text)) mechanics.add('dash');
  if (/mage|poke|xerath|lux|ziggs|vel|jayce|varus|zoe|ezreal/.test(text)) mechanics.add('poke');
  if (/tank|support|engage|cc|leona|nautilus|thresh|blitz|morgana|lissandra|amumu|sejuani/.test(text)) mechanics.add('crowd control');
  if (/soraka|sona|nami|milio|yuumi|healing|enchanter/.test(text)) mechanics.add('healing');
  if (/janna|lulu|karma|milio|shield|enchanter/.test(text)) mechanics.add('shielding');
  if (/kayle|vladimir|aurelion|veigar|nasus|jinx|kog|scaling/.test(text)) mechanics.add('scaling');
  if (/tank|frontline|ornn|sion|malphite|ksante|shen|zac|rammus/.test(text)) mechanics.add('frontline');
  if (/assassin|hook|pick|blitz|thresh|pyke|ahri|elise/.test(text)) mechanics.add('pick potential');
  if (/mage|waveclear|sivir|anivia|ziggs|hwei|brand|malzahar/.test(text)) mechanics.add('waveclear');
  return Array.from(mechanics);
}

function defaultDiscoveryRunes(damageType: string, playstyles: string[]) {
  if (playstyles.includes('Marksman')) return ['Lethal Tempo', 'Absorb Life', 'Legend: Alacrity'];
  if (playstyles.includes('Assassin')) return ['Electrocute', 'Sudden Impact', 'Treasure Hunter'];
  if (playstyles.includes('Tank')) return ['Aftershock', 'Bone Plating', 'Overgrowth'];
  if (playstyles.includes('Enchanter')) return ['Summon Aery', 'Manaflow Band', 'Revitalize'];
  if (damageType === 'AP') return ['Arcane Comet', 'Manaflow Band', 'Transcendence'];
  return ['Conqueror', 'Triumph', 'Last Stand'];
}

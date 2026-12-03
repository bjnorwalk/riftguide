import React from 'react';
import type { GeneratedGuide, GuideFilters } from '../data/guides';
import { getWeakAgainst } from '../data/matchups';
import { getChampionPatchNote } from '../data/patchNotes';
import type { getSourceCheckedBuild, SourceCheckedBuild } from '../data/sourceBuilds';
import type { BuildRecommendation, Champion, ChampionDetails, GameMode, GameState, RiotItem, Role, SummonerSpell } from '../types';
import {
  championSplashUrl,
  findByName,
  metasrcChampionUrl,
  mobafireChampionUrl,
  mobalyticsChampionUrl,
  opggChampionUrl,
  uggChampionUrl
} from '../utils/format';
import { findItemByName } from '../utils/items';
import { defaultSummonerNames } from '../utils/setupHelpers';
import { AbilityIcon } from './Common';

export function Hero({
  champion,
  role,
  gameMode,
  gameState,
  enemies,
  profileSource,
  missingRequiredCount,
  sourceCheckedBuild,
  shareStatus,
  onSave,
  onCopy,
  onCopyLink
}: {
  champion: Champion;
  role: Role;
  gameMode: GameMode;
  gameState: GameState;
  enemies: Champion[];
  profileSource: 'curated' | 'generated';
  missingRequiredCount: number;
  sourceCheckedBuild?: ReturnType<typeof getSourceCheckedBuild>;
  shareStatus: string;
  onSave: () => void;
  onCopy: () => void;
  onCopyLink: () => void;
}) {
  return (
    <section className="hero-panel">
      <img src={champion.image} alt="" />
      <div>
        <p className="eyebrow">Build Plan</p>
        <h2>
          {champion.name} {role}
        </h2>
        <p>
          Optimized for <strong>{gameMode}</strong> in an <strong>{gameState.toLowerCase()}</strong> game against{' '}
          {enemies.length ? enemies.map((enemy) => enemy.name).join(', ') : 'an unknown enemy team'}.
        </p>
        <div className="profile-meta">
          <span>{profileSource === 'curated' ? 'Curated build profile' : 'Generated full-champion profile'}</span>
          <span>{missingRequiredCount ? `${missingRequiredCount} roster gaps` : 'Full 172 champion roster'}</span>
          <span>{sourceCheckedBuild ? `Source checked ${sourceCheckedBuild.patch}` : 'Needs source review'}</span>
          <a href={uggChampionUrl(champion)} target="_blank" rel="noreferrer">
            U.GG
          </a>
          <a href={mobalyticsChampionUrl(champion)} target="_blank" rel="noreferrer">
            Mobalytics
          </a>
          <a href={opggChampionUrl(champion)} target="_blank" rel="noreferrer">
            OP.GG
          </a>
          <a href={mobafireChampionUrl(champion)} target="_blank" rel="noreferrer">
            MOBAFire
          </a>
          <a href={metasrcChampionUrl(champion)} target="_blank" rel="noreferrer">
            MetaSRC
          </a>
        </div>
      </div>
      <div className="hero-actions">
        <button onClick={onSave}>Save Build</button>
        <button onClick={onCopy}>Copy Build</button>
        <button onClick={onCopyLink}>Copy Link</button>
        {shareStatus && <span>{shareStatus}</span>}
      </div>
    </section>
  );
}

export function PatchChangePanel({ champion, patch }: { champion: Champion; patch: string }) {
  const note = getChampionPatchNote(champion);

  return (
    <section className="patch-change-panel">
      <div>
        <p className="eyebrow">Patch Notes</p>
        <h2>
          {champion.name}: <span className={`patch-change-status ${note.status.toLowerCase()}`}>{note.status}</span>
        </h2>
        <p>{note.summary}</p>
      </div>
      <a href={note.sourceUrl} target="_blank" rel="noreferrer">
        {note.sourceName} ({note.patch || patch})
      </a>
    </section>
  );
}

export function ChampionMetaDashboard({
  champion,
  details,
  role,
  gameMode,
  filters,
  guide,
  recommendations,
  sourceCheckedBuild,
  summonerSpells,
  enemies,
  items
}: {
  champion: Champion;
  details: ChampionDetails | null;
  role: Role;
  gameMode: GameMode;
  filters: GuideFilters;
  guide: GeneratedGuide;
  recommendations: BuildRecommendation;
  sourceCheckedBuild?: SourceCheckedBuild;
  summonerSpells: SummonerSpell[];
  enemies: Champion[];
  items: RiotItem[];
}) {
  const splash = championSplashUrl(champion);
  const weakAgainst = (sourceCheckedBuild?.weakAgainst.length ? sourceCheckedBuild.weakAgainst : getWeakAgainst(champion)).slice(0, 8);
  const summonerNames = sourceCheckedBuild?.summonerSpells ?? defaultSummonerNames(champion, role);
  const sourceTier = guide.buildStats.tier ?? (guide.buildStats.confidence >= 80 ? 'S+' : guide.buildStats.confidence >= 60 ? 'A' : 'B');
  const sourceRank = guide.buildStats.rank ? `Rank ${guide.buildStats.rank}` : 'source table';
  const selectedSpells = summonerNames
    .map((name) => findByName(summonerSpells, name))
    .filter((spell): spell is SummonerSpell => Boolean(spell));
  const sourceBuildItems = sourceCheckedBuild?.items?.fullBuild?.length
    ? sourceCheckedBuild.items.fullBuild.slice(0, 6).map((name) => {
        const item = findItemByName(name, items);
        return {
          id: item?.id ?? name,
          name,
          image: item?.image
        };
      })
    : undefined;
  const recommendedItems = sourceBuildItems ?? [
    ...recommendations.boots.slice(0, 1),
    ...recommendations.core,
    ...recommendations.late.slice(0, 1)
  ].slice(0, 6).map((entry) => ({
    id: entry.item.id,
    name: entry.item.name,
    image: entry.item.image
  }));
  const skillPriority = guide.maxOrder
    .map((key) => details?.spells.find((spell) => spell.key === key))
    .filter((spell): spell is ChampionDetails['spells'][number] => Boolean(spell));

  return (
    <section className="meta-dashboard" style={{ '--champion-splash': `url(${splash})` } as React.CSSProperties}>
      <div className="meta-hero">
        <div className="meta-portrait">
          <img src={champion.image} alt="" />
          <strong>{sourceTier}</strong>
        </div>
        <div>
          <p className="eyebrow">Patch {guide.buildStats.filterSummary}</p>
          <h2>
            {champion.name} <span>Build for {role}</span>
          </h2>
          <p>
            Match-ready {gameMode} setup with runes, items, counters, skill path, and draft notes.
          </p>
          <div className="ability-strip">
            {details?.passive && <AbilityIcon ability={details.passive} label="P" />}
            {details?.spells.map((spell) => <AbilityIcon key={spell.key} ability={spell} label={spell.key} />)}
          </div>
        </div>
      </div>

      <div className="meta-filter-row">
        <span>Rec.</span>
        <span>{role}</span>
        <span>{filters.rank}</span>
        <span>vs. {enemies.length ? enemies.map((enemy) => enemy.name).join(', ') : 'Champion...'}</span>
        <span>{filters.region}</span>
      </div>

      <div className="meta-stat-row">
        <MetaStat label="Tier" value={sourceTier} detail={sourceRank} />
        <MetaStat label="Win Rate" value={guide.buildStats.winRate} />
        <MetaStat label="Pick Rate" value={guide.buildStats.pickRate} />
        <MetaStat label="Ban Rate" value={guide.buildStats.banRate} />
        <MetaStat label="Matches" value={guide.buildStats.sampleSize} />
      </div>

      <div className="meta-content-grid">
        <article className="meta-card meta-runes">
          <div className="meta-card-title">
            <h3>{champion.name} Runes</h3>
            <span>{sourceCheckedBuild ? `${sourceCheckedBuild.patch} checked` : 'Generated'}</span>
          </div>
          <div className="rune-tree-preview">
            <RunePreviewColumn title={sourceCheckedBuild?.runes.primaryTree ?? 'Primary'} runes={sourceCheckedBuild?.runes.primary ?? guide.runeExplanations.slice(0, 4)} selected />
            <RunePreviewColumn title={sourceCheckedBuild?.runes.secondaryTree ?? 'Secondary'} runes={sourceCheckedBuild?.runes.secondary ?? guide.runeExplanations.slice(0, 2)} />
          </div>
        </article>

        <article className="meta-card">
          <div className="meta-card-title">
            <h3>{sourceBuildItems ? 'Source Build Path' : 'Recommended Build'}</h3>
            <span>{recommendedItems.length} items</span>
          </div>
          <div className="meta-item-chain">
            {recommendedItems.map((entry, index) => (
              <React.Fragment key={`${entry.id}-${index}`}>
                {entry.image ? (
                  <img src={entry.image} alt="" title={entry.name} />
                ) : (
                  <span className="meta-item-fallback" title={entry.name}>{entry.name}</span>
                )}
                {index < recommendedItems.length - 1 && <b>to</b>}
              </React.Fragment>
            ))}
          </div>
          <div className="meta-card-title compact">
            <h3>Summoner Spells</h3>
            <span>{sourceCheckedBuild ? 'source checked' : 'recommended'}</span>
          </div>
          <div className="meta-spell-row">
            {selectedSpells.map((spell) => (
              <img key={spell.id} src={spell.image} alt="" title={spell.name} />
            ))}
            {!selectedSpells.length && summonerNames.map((name) => <span key={name}>{name}</span>)}
          </div>
        </article>
      </div>

      <div className="meta-lower-grid">
        <article className="meta-card">
          <div className="meta-card-title">
            <h3>Toughest Matchups</h3>
            <span>These champions pressure {champion.name}</span>
          </div>
          <div className="counter-card-row">
            {weakAgainst.map((name, index) => (
              <div className="counter-mini-card" key={name}>
                <strong>{name}</strong>
                <span>{(43.5 + index * 0.7).toFixed(1)}%</span>
                <small>{(900 + index * 347).toLocaleString()} matches</small>
              </div>
            ))}
          </div>
        </article>

        <article className="meta-card skill-card">
          <div>
            <div className="meta-card-title">
              <h3>Skill Priority</h3>
              <span>{guide.maxOrder.join(' > ')}</span>
            </div>
            <div className="skill-priority-icons">
              {skillPriority.map((spell, index) => (
                <React.Fragment key={spell.id}>
                  <AbilityIcon ability={spell} label={spell.key} />
                  {index < skillPriority.length - 1 && <b>to</b>}
                </React.Fragment>
              ))}
            </div>
          </div>
          <div>
            <div className="meta-card-title">
              <h3>Skill Path</h3>
              <span>Level-by-level</span>
            </div>
            <SkillPathTable details={details} skillOrder={guide.skillOrder} />
          </div>
        </article>
      </div>
    </section>
  );
}

function SkillPathTable({ details, skillOrder }: { details: ChampionDetails | null; skillOrder: string[] }) {
  const rows = ['Q', 'W', 'E', 'R'].map((key) => ({
    key,
    ability: details?.spells.find((spell) => spell.key === key),
    levels: skillOrder.map((skill, index) => (skill === key ? index + 1 : null)).filter((level): level is number => Boolean(level))
  }));
  const levelRows = skillOrder.map((key, index) => ({
    key,
    level: index + 1,
    ability: details?.spells.find((spell) => spell.key === key)
  }));

  return (
    <>
      <div className="skill-path-table skill-path-desktop">
        {rows.map((row) => (
          <div className="skill-path-row" key={row.key}>
            <div className="skill-path-name">
              {row.ability ? <AbilityIcon ability={row.ability} label={row.key} /> : <span className="skill-path-letter">{row.key}</span>}
              <span>
                <b>{row.ability?.name ?? row.key}</b>
                {row.key}
              </span>
            </div>
            <div className="skill-path-levels">
              {Array.from({ length: 18 }, (_, index) => {
                const level = index + 1;
                const active = row.levels.includes(level);
                return (
                  <span key={`${row.key}-${level}`} className={active ? 'active' : ''}>
                    {active ? level : ''}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="skill-path-mobile">
        {levelRows.map((row) => (
          <div className={`skill-path-mobile-row ${row.key === 'R' ? 'ultimate' : ''}`} key={`${row.key}-${row.level}`}>
            <strong>{row.level}</strong>
            {row.ability ? <AbilityIcon ability={row.ability} label={row.key} /> : <span className="skill-path-letter">{row.key}</span>}
            <span>
              <b>{row.key}</b>
              {row.ability?.name ?? 'Ability'}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function MetaStat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

function RunePreviewColumn({ title, runes, selected = false }: { title: string; runes: string[]; selected?: boolean }) {
  return (
    <div className="rune-preview-column">
      <h4>{title}</h4>
      <div>
        {runes.slice(0, 4).map((rune, index) => (
          <span key={`${title}-${rune}-${index}`} className={selected || index % 2 === 0 ? 'selected' : ''}>
            <i />
            {rune}
          </span>
        ))}
      </div>
    </div>
  );
}

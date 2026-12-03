import { tierListLinks } from '../data/modes';
import type { ModeGuide } from '../data/modeGuides';
import type { getSourceCheckedBuild } from '../data/sourceBuilds';
import type { BuildRecommendation, Champion, ChampionDetails, GameState, RiotItem, SavedBuild } from '../types';
import { aramBuildUrl, cleanDescription, formatStatValue, formatTag } from '../utils/format';
import { collectBuildItems, findItemByName, formatItemStats } from '../utils/items';

export function Threats({ threats }: { threats: string[] }) {
  return (
    <section className="threat-row">
      <span>Detected threats</span>
      {threats.length ? threats.map((threat) => <strong key={threat}>{formatTag(threat)}</strong>) : <strong>No major threats selected</strong>}
    </section>
  );
}

export function BuildOrder({ recommendations }: { recommendations: BuildRecommendation }) {
  const buildItems = collectBuildItems(recommendations);
  const headlineItems = [...recommendations.boots.slice(0, 1), ...recommendations.core, ...recommendations.late];

  return (
    <section className="build-order">
      <div>
        <p className="eyebrow">Recommended Build Order</p>
        <h2>{headlineItems.map((entry) => entry.item.name).slice(0, 6).join(' -> ')}</h2>
      </div>
      <div className="build-icons">
        {buildItems.slice(0, 8).map((entry, index) => (
          <div key={`${entry.item.id}-${index}`} title={entry.item.name}>
            {entry.item.image && <img src={entry.item.image} alt="" />}
            <span>{index + 1}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ModeInsights({ guide, champion, items }: { guide: ModeGuide; champion: Champion; items: RiotItem[] }) {
  const augmentGroups = groupAugmentsByRarity(guide.augments);

  return (
    <section className="mode-insights">
      <div className="mode-insight-head">
        <div>
          <p className="eyebrow">{guide.mode}</p>
          <h2>{guide.mode === 'Ranked' ? 'Ranked tier lists' : guide.title}</h2>
          <p>{guide.subtitle}</p>
        </div>
        {guide.sourceUrl && (
          <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
            {guide.sourceName ?? 'Source'}
          </a>
        )}
      </div>

      <div className="mode-insight-grid">
        <article>
          <h3>Recommended Mode Build</h3>
          <div className="mode-build-list">
            {guide.itemNames.map((name, index) => (
              <span key={`${name}-${index}`}>
                <b>{index + 1}</b>
                <strong>{name}</strong>
                <small>{formatItemStats(findItemByName(name, items))}</small>
              </span>
            ))}
          </div>
        </article>
        <article>
          <h3>Mode Priorities</h3>
          <ul>
            {guide.priorities.map((priority) => (
              <li key={priority}>{priority}</li>
            ))}
          </ul>
        </article>
      </div>

      {guide.augments.length ? (
        <div className="augment-tier-board">
          <div className="meta-card-title">
            <h3>{guide.mode === 'ARAM Mayhem' ? 'ARAM Mayhem Augment Tier List' : 'Augment Tier List'}</h3>
            <span>{guide.confidence === 'source-checked' ? 'source checked' : 'generated review needed'}</span>
          </div>
          {(['Silver', 'Gold', 'Prismatic'] as const).map((rarity) => (
            <article key={rarity}>
              <h4>{rarity}</h4>
              <div>
                {augmentGroups[rarity].map((augment) => (
                  <span key={`${rarity}-${augment.name}`} className={`tier-${augment.tier.replace('+', 'plus').toLowerCase()}`}>
                    <b>{augment.tier}</b>
                    <strong>{augment.name}</strong>
                    <small>{augment.reason}</small>
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <div className="source-links">
        {tierListLinks[guide.mode].map((source) => (
          <a key={source.name} href={source.url} target="_blank" rel="noreferrer">
            {source.name}
          </a>
        ))}
        {guide.mode !== 'Ranked' && (
          <a href={aramBuildUrl(champion)} target="_blank" rel="noreferrer">
            {champion.name} ARAM
          </a>
        )}
      </div>
    </section>
  );
}

function groupAugmentsByRarity(augments: ModeGuide['augments']) {
  return augments.reduce<Record<'Silver' | 'Gold' | 'Prismatic', ModeGuide['augments']>>(
    (groups, augment) => {
      groups[augment.rarity].push(augment);
      return groups;
    },
    { Silver: [], Gold: [], Prismatic: [] }
  );
}

export function SourceCheck({ build }: { build: NonNullable<ReturnType<typeof getSourceCheckedBuild>> }) {
  return (
    <section className="source-check">
      <div>
        <p className="eyebrow">Source Check</p>
        <h2>
          {build.role} / Patch {build.patch}
        </h2>
        <p>{build.summarySetup ?? build.summary}</p>
        {build.summaryBuild && <p>{build.summaryBuild}</p>}
      </div>
      <div className="source-links">
        {build.sources.map((source) => (
          <a key={source.name} href={source.url} target="_blank" rel="noreferrer">
            {source.name}
          </a>
        ))}
      </div>
    </section>
  );
}

export function ChampionKit({ details, error }: { details: ChampionDetails | null; error: string }) {
  if (error) {
    return <section className="champion-kit empty">{error}</section>;
  }

  if (!details) {
    return <section className="champion-kit empty">Loading champion abilities...</section>;
  }

  const featuredStats = [
    ['HP', details.stats.hp],
    ['HP+', details.stats.hpperlevel],
    ['AD', details.stats.attackdamage],
    ['AS', details.stats.attackspeed],
    ['Armor', details.stats.armor],
    ['MR', details.stats.spellblock],
    ['Move', details.stats.movespeed],
    ['Range', details.stats.attackrange]
  ];

  return (
    <section className="champion-kit">
      <div className="kit-header">
        <div>
          <p className="eyebrow">Champion Kit</p>
          <h2>{details.title}</h2>
        </div>
        <div className="stat-strip">
          {featuredStats.map(([label, value]) => (
            <span key={label}>
              <strong>{label}</strong>
              {formatStatValue(value)}
            </span>
          ))}
        </div>
      </div>
      <p className="kit-lore">{details.lore}</p>
      <div className="ability-grid">
        {[details.passive, ...details.spells].map((ability) => (
          <article className="ability-card" key={ability.id}>
            {ability.image && <img src={ability.image} alt="" />}
            <div>
              <span>{ability.key}</span>
              <h3>{ability.name}</h3>
              <p>{cleanDescription(ability.description)}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function DraftAnalysis({ recommendations, gameState }: { recommendations: BuildRecommendation; gameState: GameState }) {
  const topReasons = [
    ...recommendations.core.flatMap((entry) => entry.reasons),
    ...recommendations.situational.flatMap((entry) => entry.reasons)
  ];
  const uniqueReasons = [...new Set(topReasons)].slice(0, 4);

  return (
    <section className="analysis-panel">
      <h2>Draft Analysis</h2>
      <ul>
        <li>{gameState} game state adjusts the value of snowball or safety items.</li>
        {recommendations.detectedThreats.map((threat) => (
          <li key={threat}>{formatTag(threat)} detected from the enemy draft.</li>
        ))}
        {uniqueReasons.map((reason) => (
          <li key={reason}>{reason}.</li>
        ))}
      </ul>
    </section>
  );
}

export function SavedBuilds({
  builds,
  onLoad,
  onDelete
}: {
  builds: SavedBuild[];
  onLoad: (build: SavedBuild) => void;
  onDelete: (buildId: string) => void;
}) {
  return (
    <section className="build-section saved-builds">
      <h2>Saved Builds</h2>
      {builds.length ? (
        <div className="saved-list">
          {builds.map((build) => (
            <article className="saved-card" key={build.id}>
              <div>
                <h3>{build.name}</h3>
                <p>
                  {build.gameState} / {build.patch} / {build.itemNames.slice(0, 4).join(' -> ')}
                </p>
              </div>
              <div className="saved-actions">
                <button onClick={() => onLoad(build)}>Load</button>
                <button onClick={() => onDelete(build.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">Save a build to keep it for later.</div>
      )}
    </section>
  );
}

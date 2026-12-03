import type { GeneratedGuide } from '../data/guides';
import type { ModeGuide } from '../data/modeGuides';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import type { BuildRecommendation, Champion, RiotItem } from '../types';
import { findItemByName, formatItemStats } from '../utils/items';
import { NamedList } from './Common';

export function MatchReadyPanel({
  champion,
  recommendations,
  guide,
  sourceCheckedBuild,
  items
}: {
  champion: Champion;
  recommendations: BuildRecommendation;
  guide: GeneratedGuide | null;
  sourceCheckedBuild?: SourceCheckedBuild;
  items: RiotItem[];
}) {
  const starterNames = sourceCheckedBuild?.items?.starter ?? recommendations.starters.slice(0, 2).map((entry) => entry.item.name);
  const bootNames = sourceCheckedBuild?.items?.boots
    ? [sourceCheckedBuild.items.boots]
    : recommendations.boots.slice(0, 2).map((entry) => entry.item.name);
  const coreNames = sourceCheckedBuild?.items?.core ?? recommendations.core.slice(0, 3).map((entry) => entry.item.name);
  const situationalNames = recommendations.situational.slice(0, 4).map((entry) => entry.item.name);
  const fullPath = sourceCheckedBuild?.items?.fullBuild.length
    ? sourceCheckedBuild.items.fullBuild.map((name, index) => ({
        name,
        item: findItemByName(name, items),
        reason: index === 0 ? sourceCheckedBuild.summarySetup ?? sourceCheckedBuild.summary : sourceCheckedBuild.summaryBuild ?? sourceCheckedBuild.summary
      }))
    : [
        ...recommendations.starters.slice(0, 1),
        ...recommendations.boots.slice(0, 1),
        ...recommendations.core,
        ...recommendations.late.slice(0, 2)
      ].map((entry) => ({
        name: entry.item.name,
        item: entry.item,
        reason: entry.reasons[0] ?? `${entry.item.gold.toLocaleString()} gold breakpoint`
      }));
  const firstCore = recommendations.core[0];

  return (
    <section className="panel match-ready-panel">
      <div className="match-ready-head">
        <img src={champion.image} alt="" />
        <div>
          <p className="eyebrow">Match Plan</p>
          <h2>{champion.name}</h2>
          <span>{firstCore ? `First spike: ${firstCore.item.name}` : 'Build path ready'}</span>
        </div>
      </div>

      <div className="match-ready-block featured">
        <h3>Full Build Path</h3>
        <div className="named-build-chain">
          {fullPath.map((entry, index) => (
            <article key={`${entry.name}-${index}`}>
              {entry.item?.image && <img src={entry.item.image} alt="" />}
              <div>
                <b>{index + 1}. {entry.name}</b>
                <span>{formatItemStats(entry.item)}</span>
                <em>{entry.reason}</em>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="match-ready-grid">
        <NamedList title="Start" items={starterNames} />
        <NamedList title="Boots" items={bootNames} />
        <NamedList title="Core" items={coreNames} />
        <NamedList title="Situational" items={situationalNames} />
      </div>

      {guide && (
        <div className="match-ready-block">
          <div className="match-ready-title-row">
            <h3>Skill Path</h3>
            <span>{guide.maxOrder.join(' > ')}</span>
          </div>
          <div className="compact-skill-path">
            {guide.skillOrder.map((skill, index) => (
              <span key={`${skill}-${index}`} className={skill === 'R' ? 'ultimate' : ''}>
                <b>{index + 1}</b>
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function ModeReadyPanel({ guide }: { guide: ModeGuide }) {
  const topAugments = guide.augments.filter((augment) => augment.tier === 'S+').slice(0, 6);

  return (
    <section className={`panel mode-ready-panel ${guide.mode === 'ARAM Mayhem' ? 'mayhem' : ''}`}>
      <div className="match-ready-title-row">
        <div>
          <p className="eyebrow">{guide.mode}</p>
          <h2>{guide.title}</h2>
        </div>
        <span className={`confidence-pill ${guide.confidence}`}>{guide.confidence}</span>
      </div>
      <p>{guide.subtitle}</p>

      {guide.stats?.length ? (
        <div className="mode-stat-strip">
          {guide.stats.map((stat) => (
            <span key={stat.label}>
              <b>{stat.value}</b>
              {stat.label}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mode-mini-section">
        <h3>Mode Priorities</h3>
        {guide.priorities.slice(0, 3).map((priority) => (
          <span key={priority}>{priority}</span>
        ))}
      </div>

      {guide.augments.length ? (
        <div className="mode-mini-section">
          <h3>{guide.mode === 'ARAM Mayhem' ? 'Best Mayhem Augments' : 'Best Augments'}</h3>
          <div className="augment-chip-grid">
            {(topAugments.length ? topAugments : guide.augments.slice(0, 6)).map((augment) => (
              <span key={`${augment.rarity}-${augment.name}`}>
                <b>{augment.tier}</b>
                {augment.name}
                <small>{augment.rarity}</small>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mode-mini-section">
        <h3>Spells</h3>
        <div className="mode-pill-row">
          {guide.summonerSpells.map((spell) => (
            <span key={spell}>{spell}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

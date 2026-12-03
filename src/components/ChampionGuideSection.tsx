import type { GeneratedGuide } from '../data/guides';
import { getWeakAgainst } from '../data/matchups';
import type { getSourceCheckedBuild } from '../data/sourceBuilds';
import { sourceCheckedTierRows } from '../data/sourceTierStats';
import type { Champion, Role } from '../types';
import { findChampionByDisplayName, normalizeName } from '../utils/format';
import { MetricCard } from './Common';

export function ChampionGuide({ guide }: { guide: GeneratedGuide }) {
  return (
    <section className="champion-guide">
      <div className="guide-header">
        <div>
          <p className="eyebrow">Champion Guide</p>
          <h2>Skill order, spikes, and decisions</h2>
        </div>
        <div className="confidence-meter" title={guide.buildStats.sampleSize}>
          <span>{guide.buildStats.confidence}% confidence</span>
          <div>
            <i style={{ width: `${guide.buildStats.confidence}%` }} />
          </div>
        </div>
      </div>

      <div className="guide-metrics">
        <MetricCard label="Win Rate" value={guide.buildStats.winRate} detail={guide.buildStats.filterSummary} />
        <MetricCard label="Pick Rate" value={guide.buildStats.pickRate} detail={guide.buildStats.sampleSize} />
        <MetricCard label="Ban Rate" value={guide.buildStats.banRate} detail="patch tracked" />
        <MetricCard label="Max Order" value={guide.maxOrder.join(' > ')} detail={`Level 1 ${guide.levelOne}, level 2 ${guide.levelTwo}`} />
      </div>

      <div className="skill-order-panel">
        <div>
          <h3>Level-by-Level Skill Order</h3>
          <div className="level-order">
            {guide.skillOrder.map((ability, index) => (
              <span key={`${ability}-${index}`}>
                <strong>{index + 1}</strong>
                {ability}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3>Skill Notes</h3>
          <ul>
            {guide.skillNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="variant-grid">
        {guide.variants.map((variant) => (
          <article key={variant.title}>
            <h3>{variant.title}</h3>
            <div className="mini-icons">
              {variant.items.map((entry) => (
                entry.item.image ? <img key={entry.item.id} src={entry.item.image} alt="" title={entry.item.name} /> : null
              ))}
            </div>
            <p>{variant.note}</p>
          </article>
        ))}
      </div>

      <GuideList title="Itemization Decision Tree" items={guide.decisionTree} />
      <GuideList title="Rune Explanations" items={guide.runeExplanations} />
      <GuideList title="Matchup Tips" items={guide.matchupTips} />

      <div className="timeline-grid">
        {guide.timeline.map((entry) => (
          <article key={entry.phase}>
            <span>{entry.timing}</span>
            <h3>{entry.phase}</h3>
            <p>{entry.note}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function GuideList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="guide-list">
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function Matchups({
  champion,
  role,
  build,
  champions
}: {
  champion: Champion;
  role: Role;
  build?: NonNullable<ReturnType<typeof getSourceCheckedBuild>>;
  champions: Champion[];
}) {
  const weakAgainst = build?.weakAgainst.length ? build.weakAgainst : getWeakAgainst(champion);
  const strongAgainst = build?.strongAgainst?.length ? build.strongAgainst : inferStrongAgainst(champion);
  const hardRows = createMatchupRows(weakAgainst, champions, role, 'Hard');
  const evenRows = createMatchupRows(inferEvenMatchups(champion, champions), champions, role, 'Even');
  const strongRows = createMatchupRows(strongAgainst, champions, role, 'Strong');

  return (
    <section className="matchups matchup-panel">
      <div className="matchup-head">
        <div>
          <p className="eyebrow">Lane Matchups</p>
          <h2>{champion.name} matchup table</h2>
          <span>{role} / local source and archetype data</span>
        </div>
        <strong>{hardRows.length + evenRows.length + strongRows.length} rows</strong>
      </div>

      <div className="matchup-summary-grid">
        <MatchupTableColumn title="Hard Counters" tone="danger" rows={hardRows} />
        <MatchupTableColumn title="Even Skill Checks" tone="gold" rows={evenRows} />
        <MatchupTableColumn title="Strong Against" tone="green" rows={strongRows} />
      </div>

      <div className="matchup-advice-row">
        {hardRows.slice(0, 3).map((row) => (
          <article key={`tip-${row.name}`}>
            <strong>vs {row.name}</strong>
            <span>{createMatchupAdvice(champion, row.name, row.difficulty)}</span>
          </article>
        ))}
      </div>
    </section>
  );
}

function MatchupTableColumn({ title, tone, rows }: { title: string; tone: 'danger' | 'gold' | 'green'; rows: ReturnType<typeof createMatchupRows> }) {
  return (
    <article className={`matchup-table-card ${tone}`}>
      <h3>{title}</h3>
      {rows.map((row) => (
        <div key={`${title}-${row.name}`}>
          {row.image ? <img src={row.image} alt="" /> : <i>{row.name.slice(0, 2)}</i>}
          <span>
            <strong>{row.name}</strong>
            <small>{row.note}</small>
          </span>
          <em>{row.displayWinRate}</em>
        </div>
      ))}
    </article>
  );
}

function createMatchupRows(names: string[], champions: Champion[], role: Role, difficulty: 'Hard' | 'Even' | 'Strong') {
  return names.slice(0, 8).map((name, index) => {
    const matchedChampion = findChampionByDisplayName(champions, name);
    const stat = getSourceTierStatByDisplayName(name, role);
    const estimatedWinRate = difficulty === 'Hard'
      ? 43.4 + index * 0.7
      : difficulty === 'Even'
        ? 49.1 + index * 0.3
        : 52.1 + index * 0.6;
    return {
      name,
      image: matchedChampion?.image,
      difficulty,
      displayWinRate: `${(stat?.winRate ?? estimatedWinRate).toFixed(1)}%`,
      note: stat ? `${stat.matches.toLocaleString()} source matches / ${stat.tier} tier` : `${difficulty.toLowerCase()} local matchup estimate`
    };
  });
}

function getSourceTierStatByDisplayName(championName: string, role: Role) {
  const normalized = normalizeName(championName);
  return sourceCheckedTierRows.find((row) => normalizeName(row.championName) === normalized && row.role === role);
}

function inferEvenMatchups(champion: Champion, champions: Champion[]) {
  const tags = new Set(champion.tags);
  const candidates = champions.filter((entry) => entry.id !== champion.id && entry.tags.some((tag) => tags.has(tag)));
  return candidates.slice(0, 6).map((entry) => entry.name);
}

function inferStrongAgainst(champion: Champion) {
  const tags = new Set(champion.tags);
  if (tags.has('Marksman')) return ['Ezreal', 'Aphelios', "Kai'Sa", 'Xayah', 'Sivir'];
  if (tags.has('Mage')) return ['Twisted Fate', 'Orianna', 'Viktor', 'Lux', 'Azir'];
  if (tags.has('Assassin')) return ['Lux', 'Xerath', 'Ziggs', 'Azir', 'Twisted Fate'];
  if (tags.has('Tank')) return ['Zed', 'Talon', 'Qiyana', 'Yasuo', 'Tryndamere'];
  if (tags.has('Support')) return ['Soraka', 'Janna', 'Nami', 'Lulu', 'Yuumi'];
  if (tags.has('Fighter')) return ['Sion', 'Ornn', 'Nasus', "Cho'Gath", 'Malphite'];
  return ['Lux', 'Ashe', 'Annie', 'Morgana', 'Jax'];
}

function createMatchupAdvice(champion: Champion, opponent: string, difficulty: string) {
  if (difficulty === 'Hard') {
    return `Respect ${opponent}'s first engage window, trim waves before trading, and use defensive item swaps earlier than usual.`;
  }
  if (champion.tags.includes('Marksman')) return `Keep the wave near your support and punish ${opponent} when their main cooldown misses.`;
  if (champion.tags.includes('Mage')) return `Thin the wave first, then use range advantage to force ${opponent} into bad recalls.`;
  return `Trade around cooldown advantage and avoid fighting ${opponent} before your first item spike.`;
}

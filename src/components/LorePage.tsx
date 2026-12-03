import type { Champion, ChampionDetails } from '../types';
import { cleanDescription, formatStatValue } from '../utils/format';

export function LorePage({ champion, details, error }: { champion: Champion; details: ChampionDetails | null; error: string }) {
  if (error) {
    return <section className="lore-page empty">{error}</section>;
  }

  if (!details) {
    return <section className="lore-page empty">Loading champion lore...</section>;
  }

  return (
    <section className="lore-page">
      <div className="lore-hero">
        <img src={champion.image} alt="" />
        <div>
          <p className="eyebrow">Champion Lore</p>
          <h2>{champion.name}</h2>
          <h3>{details.title}</h3>
        </div>
      </div>
      <p className="lore-body">{details.lore}</p>
      <div className="lore-section-grid">
        <article>
          <h3>Identity</h3>
          <p>{champion.tags.join(' / ')}</p>
        </article>
        <article>
          <h3>Combat Range</h3>
          <p>{formatStatValue(details.stats.attackrange)} range / {formatStatValue(details.stats.movespeed)} move speed</p>
        </article>
        <article>
          <h3>Baseline Stats</h3>
          <p>
            {formatStatValue(details.stats.hp)} HP, {formatStatValue(details.stats.attackdamage)} AD, {formatStatValue(details.stats.armor)} armor,{' '}
            {formatStatValue(details.stats.spellblock)} MR
          </p>
        </article>
      </div>
      <div className="ability-grid lore-abilities">
        {[details.passive, ...details.spells].map((ability) => (
          <article className="ability-card" key={`lore-${ability.id}`}>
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

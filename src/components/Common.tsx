import React from 'react';
import type { ChampionDetails, Role } from '../types';
import { cleanDescription } from '../utils/format';

export type ResultView =
  | 'Build'
  | 'Items'
  | 'Item DB'
  | 'Tier List'
  | 'Discover'
  | 'Esports'
  | 'Player'
  | 'Tools'
  | 'Quick Guide'
  | 'Lore';

export type TierSortKey = 'rankScore' | 'winRate' | 'pickRate' | 'banRate' | 'games';
export type TierRoleFilter = Role | 'All';

export function Panel({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`.trim()}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <input
      className="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
    />
  );
}

export function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

export function ResultTabs({ activeView, onChange }: { activeView: ResultView; onChange: (view: ResultView) => void }) {
  const views: ResultView[] = ['Build', 'Items', 'Item DB', 'Tier List', 'Discover', 'Esports', 'Player', 'Tools', 'Quick Guide', 'Lore'];

  return (
    <nav className="result-tabs" aria-label="Champion result sections">
      {views.map((view) => (
        <button key={view} className={activeView === view ? 'active' : ''} onClick={() => onChange(view)}>
          {view}
        </button>
      ))}
    </nav>
  );
}

export function NamedList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="named-list">
      <h3>{title}</h3>
      {items.length ? (
        items.map((item) => <span key={`${title}-${item}`}>{item}</span>)
      ) : (
        <span>No recommendation</span>
      )}
    </div>
  );
}

export function AbilityIcon({ ability, label }: { ability: ChampionDetails['spells'][number] | ChampionDetails['passive']; label: string }) {
  const description = cleanDescription(ability.description);

  return (
    <span className="ability-icon" tabIndex={0} aria-label={`${label}: ${ability.name}. ${description}`}>
      {ability.image && <img src={ability.image} alt="" />}
      <b>{label}</b>
      <span className="ability-tooltip" role="tooltip">
        <strong>
          {label}: {ability.name}
        </strong>
        <small>{description || 'Ability details unavailable.'}</small>
      </span>
    </span>
  );
}

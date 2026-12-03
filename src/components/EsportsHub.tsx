import { useState } from 'react';
import { esportsEndpointPlan, esportsSources, seededEsportsTeams } from '../data/esports';
import { normalizeName } from '../utils/format';
import { SearchBox } from './Common';

export function EsportsHub() {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('All');
  const regions = ['All', ...Array.from(new Set(seededEsportsTeams.map((team) => team.region)))];
  const teams = seededEsportsTeams.filter((team) => {
    const matchesRegion = region === 'All' || team.region === region;
    const matchesQuery = !query.trim() || normalizeName(`${team.name} ${team.league} ${team.region}`).includes(normalizeName(query));
    return matchesRegion && matchesQuery;
  });

  return (
    <section className="esports-hub">
      <div className="database-head">
        <div>
          <p className="eyebrow">Competitive Teams</p>
          <h2>Rosters, schedule, results, and performance hub</h2>
          <p>The UI is ready for live esports data. Seeded cards show the layout while the live source/API key is connected.</p>
        </div>
        <span>{teams.length} teams</span>
      </div>

      <div className="database-controls">
        <SearchBox value={query} onChange={setQuery} placeholder="Search team, league, region..." />
        <div className="segmented esports-filters">
          {regions.map((entry) => (
            <button key={entry} className={region === entry ? 'active' : ''} onClick={() => setRegion(entry)}>
              {entry}
            </button>
          ))}
        </div>
      </div>

      <div className="esports-source-grid">
        {esportsSources.map((source) => (
          <a key={source.name} href={source.url} target="_blank" rel="noreferrer">
            <strong>{source.name}</strong>
            <span>{source.note}</span>
          </a>
        ))}
      </div>

      <div className="endpoint-plan">
        {esportsEndpointPlan.map((entry) => (
          <span key={entry.label}>
            <b>{entry.label}</b>
            {entry.endpoint}
          </span>
        ))}
      </div>

      <div className="esports-team-grid">
        {teams.map((team) => (
          <article className="esports-team-card" key={team.slug}>
            <div className="team-card-head">
              <div>
                <span>#{team.rank} / {team.league}</span>
                <h3>{team.name}</h3>
              </div>
              <b>{team.region}</b>
            </div>
            <div className="team-metric-row">
              <span><b>{team.winRate}</b>Win rate</span>
              <span><b>{team.form}</b>Form</span>
              <span><b>{team.objectiveControl}</b>Objectives</span>
            </div>
            <div className="team-roster">
              <h4>Roster</h4>
              {team.roster.map((slot) => (
                <span key={`${team.slug}-${slot.role}`}>
                  <b>{slot.role}</b>
                  {slot.player}
                </span>
              ))}
            </div>
            <div className="team-schedule">
              <h4>Schedule / Results</h4>
              {team.matches.map((match) => (
                <span key={`${team.slug}-${match.date}-${match.opponent}`}>
                  <b>{match.date}</b>
                  {match.league} vs {match.opponent} / {match.result}
                  <small>{match.note}</small>
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

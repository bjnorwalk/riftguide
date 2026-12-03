import { useState } from 'react';
import { dataRegions, gameLengthFilters, rankBrackets } from '../data/guides';
import type { DataRegion, GameLengthFilter, GuideFilters, RankBracket } from '../data/guides';
import type { Champion } from '../types';

export function ChampionSearchBar({
  champions,
  selectedChampion,
  value,
  onChange,
  onSelect,
  onSubmit
}: {
  champions: Champion[];
  selectedChampion?: Champion;
  value: string;
  onChange: (value: string) => void;
  onSelect: (championId: string) => void;
  onSubmit: () => void;
}) {
  const suggestions = champions.slice(0, 6);
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div
      className="champion-search"
      role="search"
      aria-label="Champion search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
      }}
      onFocus={() => setIsFocused(true)}
    >
      <div className="champion-search-input">
        {selectedChampion?.image && <img src={selectedChampion.image} alt="" />}
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onSubmit();
            }
          }}
          placeholder="Search champion..."
          aria-label="Search champion"
        />
        <button type="button" onClick={onSubmit}>
          Search
        </button>
      </div>
      {isFocused && value.trim() && (
        <div className="champion-search-suggestions">
          {suggestions.length ? (
            suggestions.map((champion) => (
              <button
                key={champion.id}
                className={selectedChampion?.id === champion.id ? 'active' : ''}
                type="button"
                onClick={() => onSelect(champion.id)}
              >
                <img src={champion.image} alt="" />
                <span>{champion.name}</span>
              </button>
            ))
          ) : (
            <span>No champion found</span>
          )}
        </div>
      )}
    </div>
  );
}

export function DataFilters({ filters, onChange }: { filters: GuideFilters; onChange: (filters: GuideFilters) => void }) {
  return (
    <div className="data-filters">
      <label>
        Rank
        <select value={filters.rank} onChange={(event) => onChange({ ...filters, rank: event.target.value as RankBracket })}>
          {rankBrackets.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </label>
      <label>
        Region
        <select value={filters.region} onChange={(event) => onChange({ ...filters, region: event.target.value as DataRegion })}>
          {dataRegions.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </label>
      <label>
        Game Length
        <select value={filters.gameLength} onChange={(event) => onChange({ ...filters, gameLength: event.target.value as GameLengthFilter })}>
          {gameLengthFilters.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

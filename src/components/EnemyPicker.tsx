import type { Champion } from '../types';

export function ChampionGrid({
  champions,
  selectedIds,
  onSelect
}: {
  champions: Champion[];
  selectedIds: string[];
  onSelect: (championId: string) => void;
}) {
  return (
    <div className="champion-grid">
      {champions.map((champion) => (
        <button
          key={champion.id}
          className={`champion-button ${selectedIds.includes(champion.id) ? 'selected' : ''}`}
          onClick={() => onSelect(champion.id)}
          title={champion.name}
        >
          <img src={champion.image} alt="" />
          <span>{champion.name}</span>
        </button>
      ))}
    </div>
  );
}

export function SelectedEnemies({
  enemies,
  onRemove,
  onClear
}: {
  enemies: Champion[];
  onRemove: (championId: string) => void;
  onClear: () => void;
}) {
  if (!enemies.length) {
    return <div className="selected-enemies empty-inline">No enemies selected</div>;
  }

  return (
    <div className="selected-enemies">
      {enemies.map((enemy) => (
        <button key={enemy.id} onClick={() => onRemove(enemy.id)} title={`Remove ${enemy.name}`}>
          <img src={enemy.image} alt="" />
          <span>{enemy.name}</span>
        </button>
      ))}
      <button className="clear-enemies" onClick={onClear}>
        Clear
      </button>
    </div>
  );
}

import { useMemo, useState } from 'react';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import type { Recommendation, RiotItem } from '../types';
import { normalizeName } from '../utils/format';
import { cleanItemText, findItemByName, formatItemStats, itemMatchesItemDbFilter } from '../utils/items';
import type { ItemDbFilter } from '../utils/items';
import { SearchBox } from './Common';

export function BuildSection({ title, items }: { title: string; items: Recommendation[] }) {
  return (
    <section className="build-section">
      <h2>{title}</h2>
      <div className="item-grid">
        {items.length ? (
          items.map((recommendation) => <ItemCard key={`${title}-${recommendation.item.id}`} recommendation={recommendation} />)
        ) : (
          <div className="empty">
            No items matched this section. Try a different role or check whether Riot changed item IDs this patch.
          </div>
        )}
      </div>
    </section>
  );
}

export function SourceItemSections({ build, items }: { build: SourceCheckedBuild; items: RiotItem[] }) {
  const sections = [
    { title: 'Starting Items', names: build.items?.starter ?? [] },
    { title: 'Boots', names: build.items?.boots ? [build.items.boots] : [] },
    { title: 'Core Build', names: build.items?.core ?? [] },
    { title: 'Full Build Path', names: build.items?.fullBuild ?? [] }
  ];

  return (
    <>
      {sections.map((section) => (
        <section className="build-section" key={section.title}>
          <h2>{section.title}</h2>
          <div className="item-grid">
            {section.names.map((name, index) => {
              const item = findItemByName(name, items);
              return (
                <article className="item-card" key={`${section.title}-${name}-${index}`}>
                  <div className="item-heading">
                    {item?.image && <img src={item.image} alt="" />}
                    <div>
                      <h3>{name}</h3>
                      <span>{item ? `${item.gold.toLocaleString()} gold` : 'Source-checked item'}</span>
                    </div>
                  </div>
                  <p className="item-statline">{formatItemStats(item)}</p>
                  {index === 0 && <p className="item-description">{build.summarySetup ?? build.summary}</p>}
                  {section.title === 'Full Build Path' && <p className="item-description">{build.summaryBuild}</p>}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function ItemCard({ recommendation }: { recommendation: Recommendation }) {
  const exactStats = formatItemStats(recommendation.item);
  const effectText = cleanItemText(recommendation.item.description || recommendation.item.plaintext);

  return (
    <article className="item-card">
      <div className="item-heading">
        {recommendation.item.image && <img src={recommendation.item.image} alt="" />}
        <div>
          <h3>{recommendation.item.name}</h3>
          <span>{recommendation.item.gold.toLocaleString()} gold / score {recommendation.score}</span>
        </div>
      </div>
      <p className="item-statline">{exactStats}</p>
      {effectText && effectText !== exactStats && <p className="item-description">{effectText}</p>}
      <ul>
        {recommendation.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </article>
  );
}

export function ItemDatabase({ items }: { items: RiotItem[] }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ItemDbFilter>('All');
  const visibleItems = useMemo(() => {
    const normalizedQuery = normalizeName(query);
    return items
      .filter((item) => item.purchasable && item.maps['11'] !== false && item.gold > 0)
      .filter((item) => !normalizedQuery || normalizeName(`${item.name} ${item.plaintext} ${formatItemStats(item)}`).includes(normalizedQuery))
      .filter((item) => itemMatchesItemDbFilter(item, filter))
      .sort((a, b) => b.gold - a.gold || a.name.localeCompare(b.name));
  }, [items, query, filter]);

  return (
    <section className="item-database">
      <div className="database-head">
        <div>
          <p className="eyebrow">Item Database</p>
          <h2>Search every item and compare stat benefits</h2>
          <p>Uses Data Dragon item stats first, then cleaned item text for effects like lifesteal, penetration, shields, and actives.</p>
        </div>
        <span>{visibleItems.length}/{items.length} items</span>
      </div>
      <div className="database-controls">
        <SearchBox value={query} onChange={setQuery} placeholder="Search item, stat, or effect..." />
        <div className="segmented item-db-filters">
          {(['All', 'Damage', 'AP', 'Tank', 'Support', 'Boots'] as const).map((entry) => (
            <button key={entry} className={filter === entry ? 'active' : ''} onClick={() => setFilter(entry)}>
              {entry}
            </button>
          ))}
        </div>
      </div>
      <div className="item-database-grid">
        {visibleItems.map((item) => (
          <article className="database-item-card" key={item.id}>
            <div className="item-heading">
              {item.image && <img src={item.image} alt="" />}
              <div>
                <h3>{item.name}</h3>
                <span>{item.gold.toLocaleString()} gold</span>
              </div>
            </div>
            <p className="item-statline">{formatItemStats(item)}</p>
            <p className="item-description">{cleanItemText(item.description || item.plaintext)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

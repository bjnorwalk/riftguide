import React, { useState } from 'react';
import type { Champion } from '../types';
import { formatBotKey } from '../utils/buildBot';
import type { BotItem, BotTab, BuildBotGuide } from '../utils/buildBot';

export function AIBuildBot({ guide, champion }: { guide: BuildBotGuide; champion: Champion }) {
  const tabs: BotTab[] = ['Overview', 'Runes', 'Items', 'Game Plan', 'Tips'];
  const [activeTab, setActiveTab] = useState<BotTab>('Overview');

  return (
    <section className="ai-bot-panel">
      <div className="ai-bot-header">
        <img src={champion.image} alt="" />
        <div>
          <p className="eyebrow">Quick Guide</p>
          <h2>
            {guide.champion} {guide.role} match plan
          </h2>
          <p>
            {guide.title} / {guide.playstyle} / Patch {guide.patch}
          </p>
          <div className="ai-bot-tags">
            <span>{guide.tier} Tier</span>
            <span>{guide.archetype}</span>
            <span>{guide.difficulty}</span>
            <span>{guide.lane}</span>
          </div>
        </div>
        <div className="ai-summoner-stack">
          <span>Summoners</span>
          <strong>{guide.summoners.primary}</strong>
          <strong>{guide.summoners.secondary}</strong>
        </div>
      </div>

      <div className="ai-tabs" role="tablist" aria-label="AI build bot sections">
        {tabs.map((tab) => (
          <button key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>
            {tab}
          </button>
        ))}
      </div>

      <div className="ai-tab-body">
        {activeTab === 'Overview' && <AIBotOverview guide={guide} />}
        {activeTab === 'Runes' && <AIBotRunes guide={guide} />}
        {activeTab === 'Items' && <AIBotItems guide={guide} />}
        {activeTab === 'Game Plan' && <AIBotGamePlan guide={guide} />}
        {activeTab === 'Tips' && <AIBotTips guide={guide} />}
      </div>
    </section>
  );
}

function AIBotOverview({ guide }: { guide: BuildBotGuide }) {
  return (
    <div className="ai-section-stack">
      <BotSection title="Skill Order">
        <div className="skill-max-grid">
          {[
            ['Max 1', guide.skillOrder.max1],
            ['Max 2', guide.skillOrder.max2],
            ['Max 3', guide.skillOrder.max3],
            ['Ult', '6 / 11 / 16']
          ].map(([label, value]) => (
            <article key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
        <div className="ai-note-grid">
          <InfoCard title="Level 1" body={`${guide.skillOrder.level1}: ${guide.skillOrder.level1Why}`} />
          <InfoCard title="Why this order" body={guide.skillOrder.maxOrderWhy} />
        </div>
      </BotSection>
      <BotSection title="Matchup Table">
        <div className="matchup-table-grid">
          <MatchupColumn title="Hard counters" tone="danger" entries={guide.counters.hardCounters} />
          <MatchupColumn title="Even / skill" tone="gold" entries={guide.counters.softCounters} />
          <MatchupColumn title="Strong against" tone="green" entries={guide.counters.strongAgainst} />
        </div>
      </BotSection>
      <BotSection title="Power Spike Timeline">
        <div className="spike-list">
          {guide.powerSpikes.map((spike) => (
            <article key={spike.timing}>
              <strong>{spike.timing}</strong>
              <span>{spike.description}</span>
            </article>
          ))}
        </div>
      </BotSection>
      <BotSection title="Summoner Spell Alternatives">
        <p className="ai-muted">{guide.summoners.note}</p>
        <div className="ai-chip-list">
          {guide.summoners.alternatives.map((spell) => (
            <span key={spell}>{spell}</span>
          ))}
        </div>
      </BotSection>
    </div>
  );
}

function AIBotRunes({ guide }: { guide: BuildBotGuide }) {
  return (
    <div className="ai-section-stack">
      <BotSection title={`Primary Tree: ${guide.runes.primaryTree}`}>
        <RuneRow name={guide.runes.keystone} why={guide.runes.keystoneWhy} keystone />
        {guide.runes.primaryRunes.map((rune) => (
          <RuneRow key={rune.name} name={rune.name} why={rune.why} />
        ))}
      </BotSection>
      <BotSection title={`Secondary Tree: ${guide.runes.secondaryTree}`}>
        {guide.runes.secondaryRunes.map((rune) => (
          <RuneRow key={rune.name} name={rune.name} why={rune.why} />
        ))}
      </BotSection>
      <BotSection title="Stat Shards">
        <div className="ai-chip-list">
          {guide.runes.shards.map((shard) => (
            <span key={shard}>{shard}</span>
          ))}
        </div>
      </BotSection>
      <BotSection title="Alternative Keystone">
        <RuneRow name={guide.runes.altKeystone} why={guide.runes.altKeystoneWhy} />
      </BotSection>
    </div>
  );
}

function AIBotItems({ guide }: { guide: BuildBotGuide }) {
  return (
    <div className="ai-section-stack">
      <BotSection title="Starting Items">
        <div className="bot-item-list">
          {guide.items.startingItems.map((item) => (
            <BotItemRow key={item.name} item={item} />
          ))}
        </div>
        <h4 className="ai-subhead">Situational start</h4>
        <div className="bot-item-list">
          {guide.items.startingAlternative.map((item) => (
            <BotItemRow key={item.name} item={item} />
          ))}
        </div>
      </BotSection>
      <BotSection title="First Back Targets">
        <div className="first-back-grid">
          <InfoCard title="Ideal" body={guide.items.firstBack.ideal} />
          <InfoCard title="Minimum" body={guide.items.firstBack.minimum} />
        </div>
        <p className="ai-muted">{guide.items.firstBack.note}</p>
      </BotSection>
      <BotSection title="Core Items">
        <div className="bot-item-list">
          {guide.items.coreItems.map((item) => (
            <BotItemRow key={item.name} item={item} order={item.order} />
          ))}
        </div>
      </BotSection>
      <BotSection title="Boots">
        <div className="first-back-grid">
          <InfoCard title={guide.items.boots.standard} body={guide.items.boots.standardWhy} />
          <InfoCard title={guide.items.boots.alternative} body={guide.items.boots.alternativeWhy} />
        </div>
      </BotSection>
      <BotSection title="Situational Items">
        <div className="bot-item-list">
          {guide.items.situationalItems.map((item) => (
            <BotItemRow key={`${item.name}-${item.when}`} item={item} />
          ))}
        </div>
      </BotSection>
      <BotSection title="Full Build Order">
        <div className="build-arrow-chain">
          {guide.items.fullBuildOrder.map((item, index) => (
            <React.Fragment key={`${item}-${index}`}>
              <span>{item}</span>
              {index < guide.items.fullBuildOrder.length - 1 && <b>to</b>}
            </React.Fragment>
          ))}
        </div>
      </BotSection>
    </div>
  );
}

function AIBotGamePlan({ guide }: { guide: BuildBotGuide }) {
  const laneRows = [
    ['Early Game', guide.lanePhase.earlyGame],
    ['Trading Pattern / Combo', guide.lanePhase.tradingPattern],
    ['Back Timing', guide.lanePhase.backTiming],
    ['Warding Spots', guide.lanePhase.warding],
    ['Mid Game Macro', guide.midGame],
    ['Late Game Positioning', guide.lateGame],
    ['Teamfight Role', guide.teamfightRole]
  ];

  return (
    <div className="ai-section-stack">
      <BotSection title="Game Plan">
        <div className="gameplan-list">
          {laneRows.map(([title, body]) => (
            <InfoCard key={title} title={title} body={body} />
          ))}
        </div>
      </BotSection>
      <BotSection title="Matchup-Specific Adjustments">
        <div className="gameplan-list">
          {Object.entries(guide.matchupTips).map(([title, body]) => (
            <InfoCard key={title} title={formatBotKey(title)} body={body} />
          ))}
        </div>
      </BotSection>
    </div>
  );
}

function AIBotTips({ guide }: { guide: BuildBotGuide }) {
  return (
    <div className="ai-section-stack">
      <BotSection title="Pro Tips">
        <ol className="numbered-tip-list">
          {guide.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ol>
      </BotSection>
      <BotSection title="Common Mistakes to Avoid">
        <ul className="mistake-list">
          {guide.commonMistakes.map((mistake) => (
            <li key={mistake}>{mistake}</li>
          ))}
        </ul>
      </BotSection>
    </div>
  );
}

function BotSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bot-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function InfoCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="info-card">
      <strong>{title}</strong>
      <p>{body}</p>
    </article>
  );
}

function MatchupColumn({ title, tone, entries }: { title: string; tone: 'danger' | 'gold' | 'green'; entries: string[] }) {
  return (
    <article className={`matchup-column ${tone}`}>
      <h4>{title}</h4>
      {entries.map((entry) => (
        <span key={entry}>{entry}</span>
      ))}
    </article>
  );
}

function RuneRow({ name, why, keystone = false }: { name: string; why: string; keystone?: boolean }) {
  return (
    <article className={`rune-row ${keystone ? 'keystone' : ''}`}>
      <strong>{name}</strong>
      <p>{why}</p>
    </article>
  );
}

function BotItemRow({ item, order }: { item: BotItem; order?: number }) {
  return (
    <article className="bot-item-row">
      {order ? <strong className="item-order">{order}</strong> : <span className="item-marker" />}
      <div>
        <div className="item-row-title">
          <strong>{item.name}</strong>
          {item.cost ? <span>{item.cost.toLocaleString()}g</span> : null}
          {item.priority ? <em className={`priority-${item.priority.toLowerCase()}`}>{item.priority}</em> : null}
        </div>
        <p>{item.when ? `${item.when}: ${item.why}` : item.why}</p>
      </div>
    </article>
  );
}

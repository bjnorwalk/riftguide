import { useState } from 'react';
import { inferRoles } from '../data/archetypes';
import { championBuildSlug } from '../data/championCatalog';
import { roadmapSections, roadmapStatusLabels } from '../data/roadmap';
import { getSourceCheckedBuild } from '../data/sourceBuilds';
import type { Champion, RiotItem, Role } from '../types';
import { roles } from '../urlState';
import { sourceLinksForChampion } from '../utils/format';
import {
  createSourceRoleCoverage,
  sourceBuildJsonTemplate,
  sourceBuildTypeScriptEntry,
  sourceCandidateForChampion,
  sourceCompactPacketForChampion,
  sourceReviewTemplate,
  validateSourceBuildJson
} from '../utils/sourceReview';
import type { TierRoleFilter } from './Common';

export function RoadmapTracker() {
  const counts = roadmapSections
    .flatMap((section) => section.items)
    .reduce(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      { completed: 0, partial: 0, next: 0, planned: 0 }
    );

  return (
    <section className="roadmap-tracker">
      <div className="roadmap-header">
        <div>
          <p className="eyebrow">Roadmap Tracker</p>
          <h2>What is done, partial, next, and still planned</h2>
        </div>
        <div className="roadmap-summary">
          <span>{counts.completed} done</span>
          <span>{counts.partial} partial</span>
          <span>{counts.next} next</span>
          <span>{counts.planned} planned</span>
        </div>
      </div>
      <div className="roadmap-grid">
        {roadmapSections.map((section) => (
          <article key={section.category}>
            <h3>{section.category}</h3>
            <ul>
              {section.items.map((item) => (
                <li className={`roadmap-${item.status}`} key={`${section.category}-${item.title}`}>
                  <strong>{item.title}</strong>
                  <span>{roadmapStatusLabels[item.status]}</span>
                  <p>{item.detail}</p>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

export function SourceCoverageMatrix({ champions }: { champions: Champion[] }) {
  const [copied, setCopied] = useState('');
  const rows = roles.map((roleName) => {
    const eligible = champions.filter((champion) => inferRoles(champion).includes(roleName));
    const checked = eligible.filter((champion) => Boolean(getSourceCheckedBuild(champion.id, roleName)));
    const missing = eligible.filter((champion) => !getSourceCheckedBuild(champion.id, roleName));
    return {
      role: roleName,
      eligible,
      checked,
      missing,
      percent: eligible.length ? Math.round((checked.length / eligible.length) * 100) : 0
    };
  });

  async function copyMissing(roleName: Role) {
    const row = rows.find((entry) => entry.role === roleName);
    if (!row) return;
    const payload = row.missing.map((champion) => ({
      championId: champion.id,
      championName: champion.name,
      role: roleName,
      ugg: `https://u.gg/lol/champions/${championBuildSlug(champion)}/build/${roleName.toLowerCase()}`,
      opgg: `https://op.gg/lol/champions/${championBuildSlug(champion)}/build/${roleName.toLowerCase()}`,
      mobalytics: `https://mobalytics.gg/lol/champions/${championBuildSlug(champion)}/build`
    }));
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(`${roleName} missing batch copied`);
    } catch {
      setCopied('Copy failed');
    }
  }

  return (
    <section className="source-coverage-matrix">
      <div className="database-head">
        <div>
          <p className="eyebrow">Source Coverage</p>
          <h2>Role-by-role verification matrix</h2>
          <p>Batch source reviews by actual playable role instead of checking champions one at a time.</p>
        </div>
        {copied && <span>{copied}</span>}
      </div>
      <div className="coverage-role-grid">
        {rows.map((row) => (
          <article key={row.role}>
            <div>
              <strong>{row.role}</strong>
              <span>{row.checked.length}/{row.eligible.length} checked</span>
            </div>
            <div className="coverage-bar"><i style={{ width: `${row.percent}%` }} /></div>
            <small>{row.percent}% verified / {row.missing.length} missing</small>
            <button onClick={() => copyMissing(row.role)} disabled={!row.missing.length}>Copy Missing {row.role}</button>
          </article>
        ))}
      </div>
    </section>
  );
}

export function SourceReviewQueue({
  champions,
  items,
  selectedChampion,
  patch
}: {
  champions: Champion[];
  items: RiotItem[];
  selectedChampion: Champion;
  patch: string;
}) {
  const uncheckedAll = champions.filter((champion) => !getSourceCheckedBuild(champion.id));
  const [copyStatus, setCopyStatus] = useState('');
  const [batchSize, setBatchSize] = useState(12);
  const [reviewRole, setReviewRole] = useState<TierRoleFilter>('All');
  const filteredUnchecked = reviewRole === 'All'
    ? uncheckedAll
    : uncheckedAll.filter((champion) => inferRoles(champion).includes(reviewRole));
  const uncheckedChampions = filteredUnchecked.slice(0, batchSize);
  const selectedNeedsReview = !getSourceCheckedBuild(selectedChampion.id);
  const templateChampion = selectedNeedsReview ? selectedChampion : filteredUnchecked[0] ?? uncheckedAll[0] ?? selectedChampion;
  const checkedCount = champions.length - uncheckedAll.length;
  const coveragePercent = champions.length ? Math.round((checkedCount / champions.length) * 100) : 0;
  const candidateCoveragePercent = champions.length ? Math.round((champions.length / champions.length) * 100) : 0;
  const roleCoverage = createSourceRoleCoverage(champions);
  const [sourceJson, setSourceJson] = useState(sourceBuildJsonTemplate(templateChampion, patch));
  const validation = validateSourceBuildJson(sourceJson, champions);

  async function handleCopyBatch() {
    const template = uncheckedChampions.map(sourceReviewTemplate).join('\n\n');

    try {
      await navigator.clipboard.writeText(template);
      setCopyStatus('Batch copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  async function handleCopyManifest() {
    const manifest = uncheckedAll.map((champion) => ({
      championId: champion.id,
      championName: champion.name,
      likelyRoles: inferRoles(champion),
      sources: sourceLinksForChampion(champion)
    }));

    try {
      await navigator.clipboard.writeText(JSON.stringify(manifest, null, 2));
      setCopyStatus('Missing manifest copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  async function handleCopyCandidateBatch(all = false) {
    const targetChampions = all ? uncheckedAll : uncheckedChampions;
    const candidates = targetChampions.map((champion) => sourceCandidateForChampion(champion, items, patch));

    try {
      await navigator.clipboard.writeText(JSON.stringify(candidates, null, 2));
      setCopyStatus(all ? 'All candidates copied' : 'Candidate batch copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  async function handleCopyCompactPacket() {
    const packet = uncheckedChampions.map((champion) => sourceCompactPacketForChampion(champion, patch));

    try {
      await navigator.clipboard.writeText(JSON.stringify(packet, null, 2));
      setCopyStatus('Compact review packet copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  async function handleCopySelectedCandidate() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(sourceCandidateForChampion(templateChampion, items, patch), null, 2));
      setCopyStatus(`${templateChampion.name} candidate copied`);
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  async function handleCopyEntry() {
    if (!validation.valid || !validation.entry) {
      setCopyStatus('Fix JSON before copying');
      return;
    }

    try {
      await navigator.clipboard.writeText(sourceBuildTypeScriptEntry(validation.entry));
      setCopyStatus(Array.isArray(validation.entry) ? `${validation.entry.length} TypeScript entries copied` : 'TypeScript entry copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  function handleUseTemplate(champion: Champion) {
    setSourceJson(sourceBuildJsonTemplate(champion, patch));
    setCopyStatus(`Template loaded for ${champion.name}`);
  }

  return (
    <section className="source-review">
      <div className="review-header">
        <div>
          <p className="eyebrow">High Priority Source Review</p>
          <h2>{checkedCount}/{champions.length} champions source checked</h2>
          <p>{coveragePercent}% verified. {candidateCoveragePercent}% have generated candidates ready for source review.</p>
        </div>
        <div className="review-actions">
          <button disabled={!uncheckedChampions.length} onClick={handleCopyBatch}>
            Copy Review Batch
          </button>
          <button disabled={!uncheckedAll.length} onClick={handleCopyManifest}>
            Copy Missing Manifest
          </button>
          <button disabled={!uncheckedChampions.length} onClick={() => handleCopyCandidateBatch(false)}>
            Copy Candidate Batch
          </button>
          <button disabled={!uncheckedChampions.length} onClick={handleCopyCompactPacket}>
            Copy Compact Packet
          </button>
          <button disabled={!uncheckedAll.length} onClick={() => handleCopyCandidateBatch(true)}>
            Copy All Candidates
          </button>
          {copyStatus && <span>{copyStatus}</span>}
        </div>
      </div>
      <div className="source-progress" aria-label="Source checked coverage">
        <i style={{ width: `${coveragePercent}%` }} />
      </div>
      <div className="source-review-stats">
        {roleCoverage.map((entry) => (
          <article key={entry.role}>
            <strong>{entry.role}</strong>
            <span>{entry.checked}/{entry.total}</span>
            <i style={{ width: `${entry.percent}%` }} />
          </article>
        ))}
      </div>
      <div className="source-workbench">
        <div>
          <h3>Verification Steps</h3>
          <ol>
            <li>Copy candidates for a batch or the full missing roster.</li>
            <li>Open at least two source links for each champion and role.</li>
            <li>Replace candidate values with confirmed item order, runes, spells, weak matchups, role, and patch.</li>
            <li>Paste the verified JSON here and copy the generated TypeScript entry.</li>
            <li>Add verified entries to <code>src/data/sourceBuilds.ts</code>, then mirror item IDs in <code>src/data/profiles.ts</code>.</li>
          </ol>
          <p className="compact-review-note">
            Lowest-token path: use <b>Copy Compact Packet</b>, fill only role, stats, spells, runes, counters, skill, and item IDs from U.GG/OP.GG/MetaSRC, then paste the compact JSON back here.
          </p>
          <div className="review-controls">
            <label>
              Role batch
              <select value={reviewRole} onChange={(event) => setReviewRole(event.target.value as TierRoleFilter)}>
                {(['All', ...roles] as TierRoleFilter[]).map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              Batch size
              <select value={batchSize} onChange={(event) => setBatchSize(Number(event.target.value))}>
                {[6, 12, 24, 48].map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <span>{filteredUnchecked.length} missing in this queue</span>
          </div>
          <div className="review-actions inline-actions">
            <button onClick={() => handleUseTemplate(templateChampion)}>
              Load {templateChampion.name} Template
            </button>
            <button onClick={handleCopySelectedCandidate}>
              Copy {templateChampion.name} Candidate
            </button>
            <button disabled={!validation.valid} onClick={handleCopyEntry}>
              Copy TypeScript {Array.isArray(validation.entry) ? 'Entries' : 'Entry'}
            </button>
          </div>
          <div className={validation.valid ? 'source-validation valid' : 'source-validation'}>
            {validation.message}
          </div>
        </div>
        <label>
          Source-checked JSON
          <textarea value={sourceJson} onChange={(event) => setSourceJson(event.target.value)} spellCheck={false} />
        </label>
      </div>
      <div className="review-grid">
        {uncheckedChampions.map((champion) => (
          <article className="review-card" key={champion.id}>
            <div>
              <strong>{champion.name}</strong>
              <span>{inferRoles(champion).join(' / ')}</span>
            </div>
            <div className="source-links">
              {sourceLinksForChampion(champion).map((source) => (
                <a key={source.name} href={source.url} target="_blank" rel="noreferrer">
                  {source.name}
                </a>
              ))}
              <button onClick={() => handleUseTemplate(champion)}>Template</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { sourceCheckedBuilds } from '../data/sourceBuilds';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import {
  loadCommunitySubmissions,
  loadCustomBuildDrafts,
  saveCommunitySubmissions,
  saveCustomBuildDrafts
} from '../storage';
import type { BuildRecommendation, Champion, CommunityBuildSubmission, CustomBuildDraft, RiotItem, Role } from '../types';
import { normalizeName, normalizePatchForSource } from '../utils/format';
import { createCustomBuildPayload, createLeagueItemSet, findItem, formatItemStats } from '../utils/items';
import { SearchBox } from './Common';

export function CustomBuildCreator({ items, selectedChampion, role, patch }: { items: RiotItem[]; selectedChampion: Champion; role: Role; patch: string }) {
  const [query, setQuery] = useState('');
  const [build, setBuild] = useState<RiotItem[]>([]);
  const [drafts, setDrafts] = useState<CustomBuildDraft[]>(() => loadCustomBuildDrafts());
  const [importValue, setImportValue] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  useEffect(() => {
    saveCustomBuildDrafts(drafts);
  }, [drafts]);
  const candidates = useMemo(() => {
    const normalizedQuery = normalizeName(query);
    return items
      .filter((item) => item.purchasable && item.maps['11'] !== false && item.gold > 0)
      .filter((item) => !build.some((entry) => entry.id === item.id))
      .filter((item) => !normalizedQuery || normalizeName(`${item.name} ${item.plaintext} ${formatItemStats(item)}`).includes(normalizedQuery))
      .sort((a, b) => a.gold - b.gold || a.name.localeCompare(b.name))
      .slice(0, 18);
  }, [build, items, query]);
  const totalGold = build.reduce((sum, item) => sum + item.gold, 0);
  const selectedDrafts = drafts
    .filter((draft) => draft.championId === selectedChampion.id && draft.role === role)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  function addItem(item: RiotItem) {
    setBuild((current) => current.length >= 6 ? current : [...current, item]);
  }

  function removeItem(itemId: string) {
    setBuild((current) => current.filter((item) => item.id !== itemId));
  }

  function moveItem(fromIndex: number, toIndex: number) {
    setBuild((current) => {
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }

  async function copyBuild() {
    const payload = createCustomBuildPayload(selectedChampion, role, patch, totalGold, build);
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopyStatus('Build JSON copied');
    } catch {
      setCopyStatus('Copy failed');
    }
  }

  function saveDraft() {
    if (!build.length) return;
    const now = Date.now();
    const draft: CustomBuildDraft = {
      id: `${selectedChampion.id}-${role}-${now}`,
      name: `${selectedChampion.name} ${role} custom ${new Date(now).toLocaleDateString()}`,
      championId: selectedChampion.id,
      championName: selectedChampion.name,
      role,
      patch,
      itemIds: build.map((item) => item.id),
      itemNames: build.map((item) => item.name),
      totalGold,
      createdAt: now,
      updatedAt: now
    };
    setDrafts((current) => [draft, ...current].slice(0, 30));
    setCopyStatus('Draft saved');
  }

  function loadDraft(draft: CustomBuildDraft) {
    setBuild(draft.itemIds.map((id) => items.find((item) => item.id === id)).filter((item): item is RiotItem => Boolean(item)));
    setCopyStatus(`Loaded ${draft.name}`);
  }

  function deleteDraft(draftId: string) {
    setDrafts((current) => current.filter((draft) => draft.id !== draftId));
  }

  function importDraft() {
    try {
      const parsed = JSON.parse(importValue) as Partial<ReturnType<typeof createCustomBuildPayload>>;
      const importedItems = (parsed.items ?? [])
        .map((entry) => items.find((item) => item.id === entry.id || item.name === entry.name))
        .filter((item): item is RiotItem => Boolean(item))
        .slice(0, 6);
      if (!importedItems.length) {
        setCopyStatus('Import needs item ids or names');
        return;
      }
      setBuild(importedItems);
      setImportValue('');
      setCopyStatus('Imported build');
    } catch {
      setCopyStatus('Import JSON is invalid');
    }
  }

  return (
    <section className="custom-build-creator">
      <div className="database-head">
        <div>
          <p className="eyebrow">Build Creator</p>
          <h2>Assemble and export a custom item path</h2>
          <p>Drag items in the build path to reorder them, then copy a clean JSON export for notes, Discord, or future community build submissions.</p>
        </div>
        <span>{build.length}/6 items / {totalGold.toLocaleString()} gold</span>
      </div>

      <div className="custom-build-path">
        {Array.from({ length: 6 }).map((_, index) => {
          const item = build[index];
          return (
            <article
              key={item?.id ?? `empty-${index}`}
              className={item ? 'filled' : ''}
              draggable={Boolean(item)}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) moveItem(dragIndex, index);
                setDragIndex(null);
              }}
            >
              {item ? (
                <>
                  {item.image && <img src={item.image} alt="" />}
                  <div>
                    <strong>{index + 1}. {item.name}</strong>
                    <span>{formatItemStats(item)}</span>
                  </div>
                  <button onClick={() => removeItem(item.id)}>Remove</button>
                </>
              ) : (
                <span>Slot {index + 1}</span>
              )}
            </article>
          );
        })}
      </div>

      <div className="database-controls">
        <SearchBox value={query} onChange={setQuery} placeholder="Search item to add..." />
        <button className="lookup-button" onClick={copyBuild} disabled={!build.length}>Copy JSON</button>
        <button className="lookup-button" onClick={saveDraft} disabled={!build.length}>Save Draft</button>
        <button className="lookup-button secondary" onClick={() => setBuild([])} disabled={!build.length}>Clear</button>
        {copyStatus && <span>{copyStatus}</span>}
      </div>

      <div className="build-import-row">
        <textarea value={importValue} onChange={(event) => setImportValue(event.target.value)} placeholder="Paste exported build JSON to import..." />
        <button className="lookup-button secondary" onClick={importDraft} disabled={!importValue.trim()}>Import JSON</button>
      </div>

      {selectedDrafts.length ? (
        <div className="custom-draft-list">
          <h3>Saved versions for {selectedChampion.name} {role}</h3>
          {selectedDrafts.map((draft) => (
            <article key={draft.id}>
              <div>
                <strong>{draft.name}</strong>
                <span>{draft.itemNames.join(' -> ')}</span>
                <small>{new Date(draft.updatedAt).toLocaleString()} / {draft.totalGold.toLocaleString()} gold</small>
              </div>
              <button onClick={() => loadDraft(draft)}>Load</button>
              <button onClick={() => deleteDraft(draft.id)}>Delete</button>
            </article>
          ))}
        </div>
      ) : null}

      <div className="creator-item-grid">
        {candidates.map((item) => (
          <button key={item.id} onClick={() => addItem(item)} disabled={build.length >= 6}>
            {item.image && <img src={item.image} alt="" />}
            <span>
              <strong>{item.name}</strong>
              <small>{formatItemStats(item)}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function LeagueClientExportPanel({
  champion,
  role,
  sourceCheckedBuild,
  recommendations,
  items
}: {
  champion: Champion;
  role: Role;
  sourceCheckedBuild?: SourceCheckedBuild;
  recommendations: BuildRecommendation;
  items: RiotItem[];
}) {
  const [status, setStatus] = useState('');
  const itemSet = createLeagueItemSet(champion, role, sourceCheckedBuild, recommendations, items);

  async function copyItemSet() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(itemSet, null, 2));
      setStatus('League item set JSON copied');
    } catch {
      setStatus('Copy failed');
    }
  }

  return (
    <section className="lcu-export-panel">
      <div className="database-head">
        <div>
          <p className="eyebrow">League Client Export</p>
          <h2>Item set JSON for {champion.name} {role}</h2>
          <p>Browser-safe export now; an Electron/LCU companion can later POST this payload directly into the local League client.</p>
        </div>
        {status && <span>{status}</span>}
      </div>
      <div className="lcu-block-grid">
        {itemSet.blocks.map((block) => (
          <article key={block.type}>
            <h3>{block.type}</h3>
            {block.items.map((entry) => {
              const item = findItem(Number(entry.id), items);
              return (
                <span key={`${block.type}-${entry.id}`}>
                  {item?.image && <img src={item.image} alt="" />}
                  {item?.name ?? entry.id}
                </span>
              );
            })}
          </article>
        ))}
      </div>
      <button className="lookup-button" onClick={copyItemSet}>Copy Item Set JSON</button>
    </section>
  );
}

export function PatchMetaTracker({ patch, selectedChampion }: { patch: string; selectedChampion: Champion }) {
  const [lastSeenPatch, setLastSeenPatch] = useState(() => {
    try {
      return localStorage.getItem('riftguide-last-seen-patch') ?? '';
    } catch {
      return '';
    }
  });
  const normalizedPatch = normalizePatchForSource(patch);
  const staleBuilds = sourceCheckedBuilds.filter((build) => normalizePatchForSource(build.patch) !== normalizedPatch);
  const currentChampionBuilds = sourceCheckedBuilds.filter((build) => build.championId === selectedChampion.id || build.championKey === selectedChampion.id);
  const currentChampionFresh = currentChampionBuilds.some((build) => normalizePatchForSource(build.patch) === normalizedPatch);
  const patchChanged = Boolean(lastSeenPatch && lastSeenPatch !== patch);

  function markPatchSeen() {
    try {
      localStorage.setItem('riftguide-last-seen-patch', patch);
    } catch {
      // Patch tracking remains usable even when localStorage is unavailable.
    }
    setLastSeenPatch(patch);
  }

  return (
    <section className="patch-meta-tracker">
      <div className="database-head">
        <div>
          <p className="eyebrow">Patch & Meta Tracking</p>
          <h2>Patch freshness dashboard</h2>
          <p>Tracks the loaded Data Dragon version against source-checked build patches so stale recommendations are easy to prioritize.</p>
        </div>
        <span>{patch || 'Loading patch'}</span>
      </div>

      <div className="patch-metric-grid">
        <article>
          <span>Loaded Patch</span>
          <strong>{patch || 'Unknown'}</strong>
          <small>{patchChanged ? `Changed since ${lastSeenPatch}` : 'Marked current locally'}</small>
        </article>
        <article>
          <span>Fresh Source Builds</span>
          <strong>{sourceCheckedBuilds.length - staleBuilds.length}/{sourceCheckedBuilds.length}</strong>
          <small>Compared against {normalizedPatch || 'current patch'}</small>
        </article>
        <article>
          <span>{selectedChampion.name}</span>
          <strong>{currentChampionFresh ? 'Fresh' : currentChampionBuilds.length ? 'Stale' : 'Unverified'}</strong>
          <small>{currentChampionBuilds.map((build) => `${build.role} ${build.patch}`).join(', ') || 'No source build yet'}</small>
        </article>
      </div>

      <div className="patch-actions">
        <button className="lookup-button" onClick={markPatchSeen}>Mark Patch Seen</button>
        <a href="https://www.leagueoflegends.com/en-us/news/tags/patch-notes/" target="_blank" rel="noreferrer">Official Patch Notes</a>
        <a href="https://www.leagueofgraphs.com/champions/builds/patch" target="_blank" rel="noreferrer">Patch Trends</a>
        <a href="https://u.gg/lol/tier-list" target="_blank" rel="noreferrer">Current Tier List</a>
      </div>

      {staleBuilds.length ? (
        <div className="stale-build-list">
          <h3>Source builds needing patch review</h3>
          {staleBuilds.slice(0, 18).map((build) => (
            <span key={`${build.championId}-${build.role}`}>
              <b>{build.championId}</b>
              {build.role} / {build.patch}
            </span>
          ))}
        </div>
      ) : (
        <div className="stale-build-list">
          <h3>All source-checked builds match this patch family</h3>
          <p>No stale source build patches detected.</p>
        </div>
      )}
    </section>
  );
}

export function LocalCommunityBoard({ selectedChampion, role }: { selectedChampion: Champion; role: Role }) {
  const [submissions, setSubmissions] = useState<CommunityBuildSubmission[]>(() => loadCommunitySubmissions());
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('Local Player');
  const [itemsText, setItemsText] = useState('');
  const [notes, setNotes] = useState('');
  const [commentTextById, setCommentTextById] = useState<Record<string, string>>({});
  const championSubmissions = submissions
    .filter((submission) => submission.championId === selectedChampion.id && submission.role === role)
    .sort((a, b) => (b.upvotes - b.downvotes) - (a.upvotes - a.downvotes) || b.createdAt - a.createdAt);

  useEffect(() => {
    saveCommunitySubmissions(submissions);
  }, [submissions]);

  function createSubmission() {
    const items = itemsText.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 6);
    if (!title.trim() || !items.length) return;
    const now = Date.now();
    const submission: CommunityBuildSubmission = {
      id: `${selectedChampion.id}-${role}-${now}`,
      championId: selectedChampion.id,
      championName: selectedChampion.name,
      role,
      title: title.trim(),
      author: author.trim() || 'Local Player',
      items,
      notes: notes.trim(),
      upvotes: 0,
      downvotes: 0,
      comments: [],
      createdAt: now
    };
    setSubmissions((current) => [submission, ...current].slice(0, 60));
    setTitle('');
    setItemsText('');
    setNotes('');
  }

  function vote(submissionId: string, delta: 1 | -1) {
    setSubmissions((current) => current.map((submission) => {
      if (submission.id !== submissionId) return submission;
      return delta > 0
        ? { ...submission, upvotes: submission.upvotes + 1 }
        : { ...submission, downvotes: submission.downvotes + 1 };
    }));
  }

  function addComment(submissionId: string) {
    const body = commentTextById[submissionId]?.trim();
    if (!body) return;
    setSubmissions((current) => current.map((submission) => {
      if (submission.id !== submissionId) return submission;
      return {
        ...submission,
        comments: [
          ...submission.comments,
          { id: `${submissionId}-${Date.now()}`, author: author.trim() || 'Local Player', body, createdAt: Date.now() }
        ]
      };
    }));
    setCommentTextById((current) => ({ ...current, [submissionId]: '' }));
  }

  return (
    <section className="community-board">
      <div className="database-head">
        <div>
          <p className="eyebrow">Community Prototype</p>
          <h2>Local build submissions for {selectedChampion.name} {role}</h2>
          <p>Offline submissions, votes, and comments mirror the future community system without requiring auth or a database yet.</p>
        </div>
        <span>{championSubmissions.length} builds</span>
      </div>

      <div className="community-form">
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Build title" />
        <input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Author" />
        <input value={itemsText} onChange={(event) => setItemsText(event.target.value)} placeholder="Items separated by commas" />
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Why this build works..." />
        <button className="lookup-button" onClick={createSubmission} disabled={!title.trim() || !itemsText.trim()}>Submit Build</button>
      </div>

      <div className="community-submission-list">
        {championSubmissions.length ? championSubmissions.map((submission) => (
          <article key={submission.id}>
            <div className="community-votes">
              <button onClick={() => vote(submission.id, 1)}>Up</button>
              <strong>{submission.upvotes - submission.downvotes}</strong>
              <button onClick={() => vote(submission.id, -1)}>Down</button>
            </div>
            <div>
              <h3>{submission.title}</h3>
              <span>By {submission.author} / {new Date(submission.createdAt).toLocaleDateString()}</span>
              <p>{submission.items.join(' -> ')}</p>
              {submission.notes && <small>{submission.notes}</small>}
              <div className="community-comments">
                {submission.comments.map((comment) => (
                  <p key={comment.id}><b>{comment.author}:</b> {comment.body}</p>
                ))}
                <div>
                  <input
                    value={commentTextById[submission.id] ?? ''}
                    onChange={(event) => setCommentTextById((current) => ({ ...current, [submission.id]: event.target.value }))}
                    placeholder="Add a comment..."
                  />
                  <button onClick={() => addComment(submission.id)}>Comment</button>
                </div>
              </div>
            </div>
          </article>
        )) : (
          <p className="empty-community">No local submissions for this champion and role yet.</p>
        )}
      </div>
    </section>
  );
}

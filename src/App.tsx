import { useEffect, useMemo, useState } from 'react';
import { BuildOrder, ChampionKit, DraftAnalysis, ModeInsights, SavedBuilds, SourceCheck, Threats } from './components/BuildDetailsSection';
import { CustomBuildCreator, LeagueClientExportPanel, LocalCommunityBoard, PatchMetaTracker } from './components/BuildToolsSection';
import { ChampionGuide, Matchups } from './components/ChampionGuideSection';
import { ChampionSearchBar, DataFilters } from './components/ChampionSearchBar';
import { Panel, ResultTabs, SearchBox } from './components/Common';
import type { ResultView } from './components/Common';
import { ChampionGrid, SelectedEnemies } from './components/EnemyPicker';
import { EsportsHub } from './components/EsportsHub';
import { GuideSetup } from './components/GuideSetupSection';
import { ChampionMetaDashboard, Hero, PatchChangePanel } from './components/HeroSection';
import { BuildSection, ItemDatabase, SourceItemSections } from './components/ItemsSection';
import { LorePage } from './components/LorePage';
import { MatchReadyPanel, ModeReadyPanel } from './components/MatchReadyPanel';
import { PlayerAnalytics } from './components/PlayerAnalytics';
import { PlayerLookup } from './components/PlayerLookup';
import { AIBuildBot } from './components/QuickGuideSection';
import { RoadmapTracker, SourceCoverageMatrix, SourceReviewQueue } from './components/SourceReviewSection';
import { ChampionDiscovery, ChampionTierList } from './components/TierListSection';
import { inferRoles } from './data/archetypes';
import { findMissingRequiredChampions, requiredChampionCount } from './data/championCatalog';
import { createChampionGuide } from './data/guides';
import type { GeneratedGuide, GuideFilters } from './data/guides';
import { createModeGuide } from './data/modeGuides';
import type { ModeGuide } from './data/modeGuides';
import { gameModes } from './data/modes';
import { championProfiles } from './data/profiles';
import { getChampionAggregateStats } from './data/sampleStats';
import { getSourceCheckedBuild, getSourceCoverage } from './data/sourceBuilds';
import { fetchChampionDetails, fetchChampions, fetchItems, fetchLatestPatch, fetchRunes, fetchSummonerSpells } from './dataDragon';
import { getChampionProfile, recommendBuild } from './recommender';
import type { RiotAggregateBuildData, RiotHighEloBuilds, RiotLeaderboard, RiotProfile } from './riotApi';
import type { RiotRegion } from './riotId';
import { loadSavedBuilds, saveSavedBuilds } from './storage';
import type {
  BuildRecommendation,
  Champion,
  ChampionDetails,
  GameMode,
  GameState,
  RiotItem,
  Role,
  Rune,
  SavedBuild,
  SummonerSpell
} from './types';
import { gameStates, readStateFromUrl, roles, writeStateToUrl } from './urlState';
import { createBuildBotGuide } from './utils/buildBot';
import type { BuildBotGuide } from './utils/buildBot';
import { filterChampions } from './utils/format';
import { collectBuildItems, createBuildSummary } from './utils/items';

export function App() {
  const initialState = useMemo(() => readStateFromUrl(), []);
  const [patch, setPatch] = useState('');
  const [champions, setChampions] = useState<Champion[]>([]);
  const [items, setItems] = useState<RiotItem[]>([]);
  const [summonerSpells, setSummonerSpells] = useState<SummonerSpell[]>([]);
  const [runes, setRunes] = useState<Rune[]>([]);
  const [selectedChampionId, setSelectedChampionId] = useState(initialState.championId);
  const [role, setRole] = useState<Role>(initialState.role);
  const [gameState, setGameState] = useState<GameState>(initialState.gameState);
  const [gameMode, setGameMode] = useState<GameMode>(initialState.gameMode);
  const [guideFilters, setGuideFilters] = useState<GuideFilters>({
    rank: 'All Ranks',
    region: 'Global',
    gameLength: 'All Lengths'
  });
  const [enemyIds, setEnemyIds] = useState<string[]>(initialState.enemyIds);
  const [championSearch, setChampionSearch] = useState('');
  const [enemySearch, setEnemySearch] = useState('');
  const [resultView, setResultView] = useState<ResultView>('Build');
  const [riotId, setRiotId] = useState('');
  const [riotRegion, setRiotRegion] = useState<RiotRegion>('na1');
  const [riotProfile, setRiotProfile] = useState<RiotProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<RiotLeaderboard | null>(null);
  const [highEloBuilds, setHighEloBuilds] = useState<RiotHighEloBuilds | null>(null);
  const [riotAggregateData, setRiotAggregateData] = useState<RiotAggregateBuildData | null>(null);
  const [championDetails, setChampionDetails] = useState<ChampionDetails | null>(null);
  const [championDetailsError, setChampionDetailsError] = useState('');
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() => loadSavedBuilds());
  const [shareStatus, setShareStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const latest = await fetchLatestPatch();
        const [championData, itemData, spellData, runeData] = await Promise.all([
          fetchChampions(latest),
          fetchItems(latest),
          fetchSummonerSpells(latest),
          fetchRunes(latest)
        ]);
        setPatch(latest);
        setChampions(championData);
        setItems(itemData);
        setSummonerSpells(spellData);
        setRunes(runeData);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load League data.');
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  useEffect(() => {
    saveSavedBuilds(savedBuilds);
  }, [savedBuilds]);

  useEffect(() => {
    writeStateToUrl(selectedChampionId, role, gameState, gameMode, enemyIds);
  }, [selectedChampionId, role, gameState, gameMode, enemyIds]);

  useEffect(() => {
    if (!champions.length) return;
    if (!champions.some((champion) => champion.id === selectedChampionId)) {
      setSelectedChampionId('Ahri');
    }
    setEnemyIds((current) => current.filter((id) => champions.some((champion) => champion.id === id)).slice(0, 5));
  }, [champions, selectedChampionId]);

  const selectedChampion = useMemo(
    () => champions.find((champion) => champion.id === selectedChampionId) ?? champions[0],
    [champions, selectedChampionId]
  );

  const enemies = useMemo(
    () => enemyIds.map((id) => champions.find((champion) => champion.id === id)).filter((champion): champion is Champion => Boolean(champion)),
    [champions, enemyIds]
  );

  const availableRoles = useMemo(() => {
    const profile = championProfiles.find((entry) => entry.championId === selectedChampionId);
    if (profile) return profile.roles;
    return selectedChampion ? inferRoles(selectedChampion) : roles;
  }, [selectedChampion, selectedChampionId]);

  useEffect(() => {
    if (!availableRoles.includes(role)) {
      setRole(availableRoles[0] ?? 'Mid');
    }
  }, [availableRoles, role]);

  useEffect(() => {
    if (!patch || !selectedChampion) return;
    let ignore = false;
    setChampionDetails(null);
    setChampionDetailsError('');

    fetchChampionDetails(patch, selectedChampion.id)
      .then((details) => {
        if (!ignore) setChampionDetails(details);
      })
      .catch((detailsError) => {
        if (!ignore) {
          setChampionDetailsError(
            detailsError instanceof Error ? detailsError.message : 'Unable to load champion abilities.'
          );
        }
      });

    return () => {
      ignore = true;
    };
  }, [patch, selectedChampion]);

  const recommendations = useMemo<BuildRecommendation | null>(() => {
    if (!selectedChampion || !items.length) return null;
    return recommendBuild({ champion: selectedChampion, role, gameState, enemies, items });
  }, [selectedChampion, role, gameState, enemies, items]);

  const sourceCheckedBuild = useMemo(
    () => (selectedChampion ? getSourceCheckedBuild(selectedChampion.id, role) : undefined),
    [role, selectedChampion]
  );

  const championGuide = useMemo<GeneratedGuide | null>(() => {
    if (!selectedChampion || !recommendations) return null;
    const aggregateStats = getChampionAggregateStats(selectedChampion, role, highEloBuilds, riotAggregateData);
    return createChampionGuide({
      champion: selectedChampion,
      details: championDetails,
      role,
      gameState,
      enemies,
      recommendations,
      sourceCheckedBuild,
      aggregateStats,
      filters: guideFilters
    });
  }, [selectedChampion, recommendations, championDetails, role, gameState, enemies, sourceCheckedBuild, highEloBuilds, riotAggregateData, guideFilters]);

  const buildBotGuide = useMemo<BuildBotGuide | null>(() => {
    if (!selectedChampion || !recommendations) return null;
    return createBuildBotGuide({
      champion: selectedChampion,
      details: championDetails,
      role,
      gameState,
      enemies,
      recommendations,
      sourceCheckedBuild,
      guide: championGuide,
      patch
    });
  }, [selectedChampion, recommendations, championDetails, role, gameState, enemies, sourceCheckedBuild, championGuide, patch]);

  const modeGuide = useMemo<ModeGuide | null>(() => {
    if (!selectedChampion || !recommendations) return null;
    return createModeGuide(gameMode, selectedChampion, recommendations, items);
  }, [gameMode, selectedChampion, recommendations, items]);

  const coverage = useMemo(() => {
    const curated = champions.filter((champion) => championProfiles.some((profile) => profile.championId === champion.id)).length;
    const missingRequired = findMissingRequiredChampions(champions);
    return {
      curated,
      generated: Math.max(0, champions.length - curated),
      missingRequired,
      required: requiredChampionCount,
      source: getSourceCoverage(champions.map((champion) => champion.id)),
      total: champions.length
    };
  }, [champions]);

  const filteredChampions = useMemo(
    () => filterChampions(champions, championSearch),
    [champions, championSearch]
  );

  const filteredEnemies = useMemo(
    () => filterChampions(champions, enemySearch),
    [champions, enemySearch]
  );

  function handleChampionSelect(championId: string) {
    const selected = champions.find((champion) => champion.id === championId);
    setSelectedChampionId(championId);
    if (selected) setChampionSearch(selected.name);
    const nextProfile = getChampionProfile(championId, role, selected);
    if (!nextProfile?.roles.includes(role)) {
      setRole(nextProfile?.roles[0] ?? 'Mid');
    }
  }

  function handleChampionSearchSubmit() {
    const query = championSearch.trim().toLowerCase();
    if (!query) return;

    const exactMatch = champions.find(
      (champion) => champion.name.toLowerCase() === query || champion.id.toLowerCase() === query
    );
    const nextChampion = exactMatch ?? filteredChampions[0];
    if (nextChampion) handleChampionSelect(nextChampion.id);
  }

  function toggleEnemy(championId: string) {
    setEnemyIds((current) => {
      if (current.includes(championId)) return current.filter((id) => id !== championId);
      if (current.length >= 5) return [...current.slice(1), championId];
      return [...current, championId];
    });
  }

  function removeEnemy(championId: string) {
    setEnemyIds((current) => current.filter((id) => id !== championId));
  }

  function clearEnemies() {
    setEnemyIds([]);
  }

  function handleSaveBuild() {
    if (!selectedChampion || !recommendations) return;
    const buildItems = collectBuildItems(recommendations);
    const saved: SavedBuild = {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}`,
      name: `${selectedChampion.name} ${role} vs ${enemies.length ? enemies.map((enemy) => enemy.name).slice(0, 2).join('/') : 'draft'}`,
      championId: selectedChampion.id,
      championName: selectedChampion.name,
      role,
      gameState,
      enemyIds,
      enemyNames: enemies.map((enemy) => enemy.name),
      itemIds: buildItems.map((entry) => entry.item.id),
      itemNames: buildItems.map((entry) => entry.item.name),
      patch,
      createdAt: Date.now()
    };
    setSavedBuilds((current) => [saved, ...current.filter((entry) => entry.name !== saved.name)].slice(0, 8));
    setShareStatus('Build saved');
  }

  async function handleCopySummary() {
    if (!selectedChampion || !recommendations) return;
    const summary = createBuildSummary(selectedChampion, role, gameState, enemies, recommendations, patch, sourceCheckedBuild);
    try {
      await navigator.clipboard.writeText(summary);
      setShareStatus('Build copied');
    } catch {
      setShareStatus('Copy failed');
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareStatus('Link copied');
    } catch {
      setShareStatus('Link copy failed');
    }
  }

  function handleLoadSavedBuild(saved: SavedBuild) {
    setSelectedChampionId(saved.championId);
    setRole(saved.role);
    setGameState(saved.gameState);
    setEnemyIds(saved.enemyIds);
    setShareStatus(`Loaded ${saved.name}`);
  }

  function handleDeleteSavedBuild(savedId: string) {
    setSavedBuilds((current) => current.filter((entry) => entry.id !== savedId));
  }

  if (loading) {
    return <div className="loading">Loading Riot Data Dragon...</div>;
  }

  if (error) {
    return (
      <div className="loading error">
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>Retry</button>
      </div>
    );
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand-block">
          <p className="eyebrow">RiftGuide</p>
          <h1>Smarter builds for every match</h1>
        </div>
        <ChampionSearchBar
          champions={filteredChampions}
          selectedChampion={selectedChampion}
          value={championSearch}
          onChange={setChampionSearch}
          onSelect={handleChampionSelect}
          onSubmit={handleChampionSearchSubmit}
        />
        <div className="topbar-meta">
          <div className="patch-pill">Data Dragon {patch}</div>
          <div className={`patch-pill ${coverage.missingRequired.length ? 'coverage-warning' : ''}`}>
            {coverage.total}/{coverage.required} champion builds
          </div>
          <div className="patch-pill">{coverage.source.checked}/{coverage.source.total} source checked</div>
        </div>
      </header>

      <section className="layout">
        <aside className="controls">
          {selectedChampion && recommendations && (
            <MatchReadyPanel
              champion={selectedChampion}
              recommendations={recommendations}
              guide={championGuide}
              sourceCheckedBuild={sourceCheckedBuild}
              items={items}
            />
          )}

          {modeGuide && <ModeReadyPanel guide={modeGuide} />}

          <Panel title="Mode">
            <div className="segmented mode-segmented">
              {gameModes.map((entry) => (
                <button key={entry} className={entry === gameMode ? 'active' : ''} onClick={() => setGameMode(entry)}>
                  {entry}
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Data Filters" className="focus-hidden">
            <DataFilters filters={guideFilters} onChange={setGuideFilters} />
          </Panel>

          <Panel title="Riot ID" className="focus-hidden">
            <PlayerLookup
              riotId={riotId}
              region={riotRegion}
              profile={riotProfile}
              leaderboard={leaderboard}
              champions={champions}
              patch={patch}
              onProfileChange={setRiotProfile}
              onLeaderboardChange={setLeaderboard}
              onHighEloBuildsChange={setHighEloBuilds}
              onAggregateChange={setRiotAggregateData}
              onRiotIdChange={setRiotId}
              onRegionChange={setRiotRegion}
            />
          </Panel>

          <Panel title="Role">
            <div className="segmented">
              {roles.map((entry) => (
                <button
                  key={entry}
                  className={entry === role ? 'active' : ''}
                  disabled={!availableRoles.includes(entry)}
                  onClick={() => setRole(entry)}
                >
                  {entry}
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Game State">
            <div className="segmented">
              {gameStates.map((entry) => (
                <button key={entry} className={entry === gameState ? 'active' : ''} onClick={() => setGameState(entry)}>
                  {entry}
                </button>
              ))}
            </div>
          </Panel>

          <Panel title={`Enemy Team (${enemyIds.length}/5)`}>
            <SearchBox value={enemySearch} onChange={setEnemySearch} placeholder="Search enemies" />
            <SelectedEnemies enemies={enemies} onRemove={removeEnemy} onClear={clearEnemies} />
            <div className="champion-count">{filteredEnemies.length} champions</div>
            <ChampionGrid champions={filteredEnemies} selectedIds={enemyIds} onSelect={toggleEnemy} />
          </Panel>
        </aside>

        <section className="results">
          {selectedChampion && recommendations && (
            <>
              <Hero
                champion={selectedChampion}
                role={role}
                gameMode={gameMode}
                gameState={gameState}
                enemies={enemies}
                profileSource={recommendations.profile.source}
                missingRequiredCount={coverage.missingRequired.length}
                sourceCheckedBuild={sourceCheckedBuild}
                shareStatus={shareStatus}
                onSave={handleSaveBuild}
                onCopy={handleCopySummary}
                onCopyLink={handleCopyLink}
              />
              {championGuide && (
                <ChampionMetaDashboard
                  champion={selectedChampion}
                  details={championDetails}
                  role={role}
                  gameMode={gameMode}
                  filters={guideFilters}
                  guide={championGuide}
                  recommendations={recommendations}
                  sourceCheckedBuild={sourceCheckedBuild}
                  summonerSpells={summonerSpells}
                  enemies={enemies}
                  items={items}
                />
              )}
              <ResultTabs activeView={resultView} onChange={setResultView} />
              {resultView === 'Build' ? (
                <>
                  <GuideSetup champion={selectedChampion} role={role} build={sourceCheckedBuild} summonerSpells={summonerSpells} runes={runes} />
                  <PatchChangePanel champion={selectedChampion} patch={patch} />
                  {championGuide && <ChampionGuide guide={championGuide} />}
                  <Matchups champion={selectedChampion} role={role} build={sourceCheckedBuild} champions={champions} />
                  <Threats threats={recommendations.detectedThreats} />
                  {!sourceCheckedBuild?.items && <BuildOrder recommendations={recommendations} />}
                  {modeGuide && <ModeInsights guide={modeGuide} champion={selectedChampion} items={items} />}
                  {sourceCheckedBuild && <SourceCheck build={sourceCheckedBuild} />}
                  <ChampionKit details={championDetails} error={championDetailsError} />
                  <DraftAnalysis recommendations={recommendations} gameState={gameState} />
                  <SavedBuilds builds={savedBuilds} onLoad={handleLoadSavedBuild} onDelete={handleDeleteSavedBuild} />
                </>
              ) : resultView === 'Items' ? (
                <>
                  {sourceCheckedBuild?.items ? (
                    <SourceItemSections build={sourceCheckedBuild} items={items} />
                  ) : (
                    <>
                      <BuildSection title="Starting Items" items={recommendations.starters} />
                      <BuildSection title="Boots" items={recommendations.boots} />
                      <BuildSection title="Core Build" items={recommendations.core} />
                      <BuildSection title="Late Build" items={recommendations.late} />
                      <BuildSection title="Situational Options" items={recommendations.situational} />
                    </>
                  )}
                </>
              ) : resultView === 'Item DB' ? (
                <ItemDatabase items={items} />
              ) : resultView === 'Tier List' ? (
                <ChampionTierList
                  champions={champions}
                  selectedChampion={selectedChampion}
                  selectedRole={role}
                  filters={guideFilters}
                  highEloBuilds={highEloBuilds}
                  aggregateData={riotAggregateData}
                  onChampionSelect={handleChampionSelect}
                />
              ) : resultView === 'Discover' ? (
                <ChampionDiscovery
                  champions={champions}
                  items={items}
                  runes={runes}
                  selectedChampion={selectedChampion}
                  onChampionSelect={handleChampionSelect}
                />
              ) : resultView === 'Esports' ? (
                <EsportsHub />
              ) : resultView === 'Player' ? (
                <PlayerAnalytics
                  profile={riotProfile}
                  leaderboard={leaderboard}
                  highEloBuilds={highEloBuilds}
                  aggregateData={riotAggregateData}
                  items={items}
                  summonerSpells={summonerSpells}
                  runes={runes}
                  selectedChampion={selectedChampion}
                  recommendations={recommendations}
                  champions={champions}
                  patch={patch}
                />
              ) : resultView === 'Tools' ? (
                <>
                  <CustomBuildCreator items={items} selectedChampion={selectedChampion} role={role} patch={patch} />
                  <LeagueClientExportPanel
                    champion={selectedChampion}
                    role={role}
                    sourceCheckedBuild={sourceCheckedBuild}
                    recommendations={recommendations}
                    items={items}
                  />
                  <LocalCommunityBoard selectedChampion={selectedChampion} role={role} />
                  <PatchMetaTracker patch={patch} selectedChampion={selectedChampion} />
                  <RoadmapTracker />
                  <SourceCoverageMatrix champions={champions} />
                  <SourceReviewQueue champions={champions} items={items} selectedChampion={selectedChampion} patch={patch} />
                </>
              ) : resultView === 'Quick Guide' ? (
                buildBotGuide && <AIBuildBot guide={buildBotGuide} champion={selectedChampion} />
              ) : (
                <LorePage champion={selectedChampion} details={championDetails} error={championDetailsError} />
              )}
            </>
          )}
        </section>
      </section>
      <footer className="riot-legal-footer">
        <strong>RiftGuide is not endorsed by Riot Games.</strong>
        <span>
          Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
          Riot ID lookups use the server proxy so API keys are never exposed in browser code.
        </span>
      </footer>
    </main>
  );
}

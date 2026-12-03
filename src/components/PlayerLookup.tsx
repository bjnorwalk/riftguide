import { useState } from 'react';
import { fetchHighEloBuilds, fetchLeaderboard, fetchRiotAggregateBuildData, fetchRiotProfile } from '../riotApi';
import type { RiotAggregateBuildData, RiotHighEloBuilds, RiotLeaderboard, RiotProfile } from '../riotApi';
import { riotProfileLinks, riotRegions } from '../riotId';
import type { RiotRegion } from '../riotId';
import type { Champion } from '../types';
import { championNameByKey, parseRiotIdForLookup, profileIconUrl, winRate } from '../utils/format';
import { getRankedEntries } from '../utils/playerAnalytics';

export function PlayerLookup({
  riotId,
  region,
  profile,
  leaderboard,
  champions,
  patch,
  onProfileChange,
  onLeaderboardChange,
  onHighEloBuildsChange,
  onAggregateChange,
  onRiotIdChange,
  onRegionChange
}: {
  riotId: string;
  region: RiotRegion;
  profile: RiotProfile | null;
  leaderboard: RiotLeaderboard | null;
  champions: Champion[];
  patch: string;
  onProfileChange: (profile: RiotProfile | null) => void;
  onLeaderboardChange: (leaderboard: RiotLeaderboard | null) => void;
  onHighEloBuildsChange: (builds: RiotHighEloBuilds | null) => void;
  onAggregateChange: (aggregate: RiotAggregateBuildData | null) => void;
  onRiotIdChange: (value: string) => void;
  onRegionChange: (value: RiotRegion) => void;
}) {
  const links = riotProfileLinks(riotId, region);
  const parsedRiotId = parseRiotIdForLookup(riotId);
  const [lookupStatus, setLookupStatus] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [leaderboardStatus, setLeaderboardStatus] = useState('');
  const [highEloStatus, setHighEloStatus] = useState('');
  const [aggregateStatus, setAggregateStatus] = useState('');

  async function handleRiotLookup() {
    if (!parsedRiotId) {
      setLookupError('Enter Riot ID as Name#TAG.');
      return;
    }

    setLookupStatus('Loading recent matches...');
    setLookupError('');
    onProfileChange(null);

    try {
      const nextProfile = await fetchRiotProfile(parsedRiotId.gameName, parsedRiotId.tagLine, region);
      onProfileChange(nextProfile);
      setLookupStatus('Recent matches loaded');
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : 'Unable to load Riot profile.');
      setLookupStatus('');
    }
  }

  async function handleLoadLeaderboard() {
    setLeaderboardStatus('Loading leaderboard...');
    setLookupError('');

    try {
      const nextLeaderboard = await fetchLeaderboard('RANKED_SOLO_5x5', region);
      onLeaderboardChange(nextLeaderboard);
      setLeaderboardStatus('Leaderboard loaded');
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : 'Unable to load leaderboard.');
      setLeaderboardStatus('');
    }
  }

  async function handleLoadHighEloBuilds() {
    setHighEloStatus('Sampling high-elo builds...');
    setLookupError('');

    try {
      const nextBuilds = await fetchHighEloBuilds('RANKED_SOLO_5x5', region);
      onHighEloBuildsChange(nextBuilds);
      setHighEloStatus(`Sampled ${nextBuilds.sampledMatches} matches`);
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : 'Unable to load high-elo builds.');
      setHighEloStatus('');
    }
  }

  async function handleLoadAggregate(refresh = false) {
    setAggregateStatus(refresh ? 'Refreshing aggregate cache...' : 'Loading aggregate cache...');
    setLookupError('');

    try {
      const aggregate = await fetchRiotAggregateBuildData('RANKED_SOLO_5x5', refresh, region);
      onAggregateChange(aggregate);
      setAggregateStatus(`${aggregate.cacheHit ? 'Loaded cached' : 'Built'} aggregate: ${aggregate.sampledMatches} matches`);
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : 'Unable to load Riot aggregate data.');
      setAggregateStatus('');
    }
  }

  return (
    <div className="player-lookup">
      <div className="lookup-form">
        <input
          className="search"
          value={riotId}
          onChange={(event) => onRiotIdChange(event.target.value)}
          placeholder="lain#frog"
        />
        <select value={region} onChange={(event) => onRegionChange(event.target.value as RiotRegion)}>
          {riotRegions.map((entry) => (
            <option key={entry} value={entry}>
              {entry.toUpperCase()}
            </option>
          ))}
        </select>
      </div>
      <div className="lookup-actions">
        <button className="lookup-button" disabled={!parsedRiotId} onClick={handleRiotLookup}>
          Load Riot Data
        </button>
        <button className="lookup-button secondary" onClick={handleLoadLeaderboard}>
          Leaderboard
        </button>
        <button className="lookup-button secondary" onClick={handleLoadHighEloBuilds}>
          High-Elo Builds
        </button>
        <button className="lookup-button secondary" onClick={() => handleLoadAggregate(false)}>
          Aggregate Stats
        </button>
        <button className="lookup-button secondary" onClick={() => handleLoadAggregate(true)}>
          Refresh Stats
        </button>
      </div>
      <div className="source-links player-links">
        {links.length ? (
          links.map((link) => (
            <a key={link.name} href={link.url} target="_blank" rel="noreferrer">
              {link.name}
            </a>
          ))
        ) : (
          <span>Enter Riot ID as Name#TAG</span>
        )}
      </div>
      <p>Loads Riot profile, ranked, mastery, match history, timelines, runes, spells, and item builds through the server proxy.</p>
      {lookupStatus && <span className="lookup-status">{lookupStatus}</span>}
      {leaderboardStatus && <span className="lookup-status">{leaderboardStatus}</span>}
      {highEloStatus && <span className="lookup-status">{highEloStatus}</span>}
      {aggregateStatus && <span className="lookup-status">{aggregateStatus}</span>}
      {lookupError && <span className="lookup-error">{lookupError}</span>}
      {profile && <RiotProfileSummary profile={profile} champions={champions} patch={patch} />}
      {leaderboard && <LeaderboardSummary leaderboard={leaderboard} />}
    </div>
  );
}

function RiotProfileSummary({ profile, champions, patch }: { profile: RiotProfile; champions: Champion[]; patch: string }) {
  const ranked = getRankedEntries(profile);
  const primaryRank = ranked[0];
  const recentWins = profile.matches.filter((match) => match.win).length;
  const topMastery = profile.mastery
    .slice(0, 3)
    .map((entry) => ({ ...entry, championName: championNameByKey(champions, entry.championId) }));

  return (
    <div className="riot-profile-summary">
      <div className="lookup-profile-head">
        {profile.summoner.profileIconId && <img src={profileIconUrl(profile.summoner.profileIconId, patch)} alt="" />}
        <div>
          <h3>{profile.account.gameName}#{profile.account.tagLine}</h3>
          <span>Level {profile.summoner.summonerLevel ?? 'unknown'}</span>
        </div>
      </div>
      <div className="lookup-rank-card">
        <strong>{primaryRank ? `${primaryRank.tier} ${primaryRank.rank}` : 'Unranked'}</strong>
        <span>{primaryRank ? `${primaryRank.leaguePoints} LP / ${primaryRank.wins}W ${primaryRank.losses}L / ${winRate(primaryRank.wins, primaryRank.losses)}% WR` : 'No ranked queue returned by Riot'}</span>
      </div>
      <div className="lookup-mini-grid">
        <span><strong>{profile.matches.length}</strong> games</span>
        <span><strong>{winRate(recentWins, profile.matches.length - recentWins)}%</strong> recent WR</span>
        <span><strong>{profile.championSummary.length}</strong> champs</span>
      </div>
      <div className="profile-champs">
        {profile.championSummary.slice(0, 4).map((entry) => (
          <span key={entry.championName}>{entry.championName}: {entry.wins}/{entry.games} ({entry.winRate}%)</span>
        ))}
      </div>
      <div className="profile-champs">
        {topMastery.map((entry) => (
          <span key={entry.championId}>M{entry.championLevel} {entry.championName}: {entry.championPoints.toLocaleString()} pts</span>
        ))}
      </div>
    </div>
  );
}

function LeaderboardSummary({ leaderboard }: { leaderboard: RiotLeaderboard }) {
  return (
    <div className="riot-profile-summary">
      <h3>
        {leaderboard.tier} {leaderboard.queue}
      </h3>
      <div className="recent-matches">
        {leaderboard.entries.slice(0, 10).map((entry, index) => (
          <article key={entry.summonerId}>
            <strong>
              #{index + 1} {entry.leaguePoints} LP
            </strong>
            <span>
              {entry.wins}W / {entry.losses}L / {entry.winRate}% {entry.hotStreak ? '/ Hot streak' : ''}
            </span>
          </article>
        ))}
      </div>
    </div>
  );
}

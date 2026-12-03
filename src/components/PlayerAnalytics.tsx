import React from 'react';
import type { RiotAggregateBuildData, RiotHighEloBuilds, RiotLeaderboard, RiotProfile } from '../riotApi';
import type { BuildRecommendation, Champion, RiotItem, Rune, SummonerSpell } from '../types';
import {
  average,
  championNameByKey,
  formatDuration,
  formatQueueName,
  formatRole,
  profileIconUrl,
  winRate
} from '../utils/format';
import {
  analyzePersonalBuilds,
  auditRecentBuild,
  buildCoachingNotes,
  createNextGameGoals,
  createPlayerTrackerSummary,
  createPlayerTrends,
  getRankedEntries,
  roleSummary
} from '../utils/playerAnalytics';
import type { BuildAudit, PersonalBuildInsight, PlayerTrackerSummary, PlayerTrend } from '../utils/playerAnalytics';
import { MetricCard } from './Common';

export function PlayerAnalytics({
  profile,
  leaderboard,
  highEloBuilds,
  aggregateData,
  items,
  summonerSpells,
  runes,
  selectedChampion,
  recommendations,
  champions,
  patch
}: {
  profile: RiotProfile | null;
  leaderboard: RiotLeaderboard | null;
  highEloBuilds: RiotHighEloBuilds | null;
  aggregateData: RiotAggregateBuildData | null;
  items: RiotItem[];
  summonerSpells: SummonerSpell[];
  runes: Rune[];
  selectedChampion: Champion;
  recommendations: BuildRecommendation;
  champions: Champion[];
  patch: string;
}) {
  const recent = profile?.matches ?? [];
  const wins = recent.filter((match) => match.win).length;
  const losses = recent.length - wins;
  const avgKda = average(recent.map((match) => (match.kills + match.assists) / Math.max(1, match.deaths)));
  const avgDamage = average(recent.map((match) => match.totalDamageDealtToChampions));
  const avgVision = average(recent.map((match) => match.visionScore));
  const avgCs = average(recent.map((match) => (match.totalMinionsKilled + match.neutralMinionsKilled) / Math.max(1, match.gameDuration / 60)));
  const avgGold = average(recent.map((match) => match.goldEarned / Math.max(1, match.gameDuration / 60)));
  const avgDamagePerMinute = average(recent.map((match) => match.challenges.damagePerMinute ?? match.totalDamageDealtToChampions / Math.max(1, match.gameDuration / 60)));
  const avgVisionPerMinute = average(recent.map((match) => match.challenges.visionScorePerMinute ?? match.visionScore / Math.max(1, match.gameDuration / 60)));
  const playerTrends = profile ? createPlayerTrends(profile) : null;
  const trackerSummary = profile ? createPlayerTrackerSummary(profile) : null;
  const personalBuild = profile ? analyzePersonalBuilds(profile, selectedChampion, recommendations, items) : null;
  const buildAudit = profile ? auditRecentBuild(profile, selectedChampion, recommendations, items) : null;

  return (
    <section className="player-analytics">
      <div className="analytics-header">
        <div>
          <p className="eyebrow">Player Intelligence</p>
          <h2>{profile ? `${profile.account.gameName}#${profile.account.tagLine}` : 'Load Riot data'}</h2>
        </div>
        {profile?.summoner.summonerLevel && <span>Level {profile.summoner.summonerLevel}</span>}
      </div>
      {!profile && !leaderboard && !highEloBuilds && !aggregateData && (
        <div className="empty">
          Load a Riot ID, leaderboard, high-elo sample, or aggregate stats from the sidebar to populate this tab.
        </div>
      )}
      {profile && (
        <>
          <PlayerProfileDashboard profile={profile} champions={champions} patch={patch} />
          {trackerSummary && <PlayerTrackerSummaryCards summary={trackerSummary} />}
          <div className="metric-grid profile-metric-grid">
            <MetricCard label="Recent Win Rate" value={`${winRate(wins, losses)}%`} detail={`${wins}W / ${losses}L`} />
            <MetricCard label="Average KDA" value={avgKda.toFixed(2)} detail="loaded matches" />
            <MetricCard label="CS / Min" value={avgCs.toFixed(1)} detail={`${Math.round(avgGold).toLocaleString()} gold/min`} />
            <MetricCard label="Damage / Min" value={Math.round(avgDamagePerMinute).toLocaleString()} detail={`${Math.round(avgDamage).toLocaleString()} avg damage`} />
            <MetricCard label="Vision / Min" value={avgVisionPerMinute.toFixed(2)} detail={`${Math.round(avgVision)} avg vision`} />
          </div>
          {playerTrends && <PlayerTrendPanel trends={playerTrends} />}
          <CoachingNotes profile={profile} />
          <NextGameGoals profile={profile} />
          {buildAudit && <PostGameBuildAudit audit={buildAudit} />}
          {personalBuild && <PersonalBuildInsights insight={personalBuild} />}
          <MatchHistoryTable matches={recent} items={items} summonerSpells={summonerSpells} runes={runes} />
        </>
      )}
      {leaderboard && <LeaderboardTable leaderboard={leaderboard} />}
      {highEloBuilds && <HighEloBuildTable builds={highEloBuilds} items={items} />}
      {aggregateData && <AggregateDataSummary aggregate={aggregateData} items={items} />}
    </section>
  );
}

function AggregateDataSummary({ aggregate, items }: { aggregate: RiotAggregateBuildData; items: RiotItem[] }) {
  return (
    <div className="high-elo-table">
      <div className="high-elo-header">
        <div>
          <h3>Authoritative Riot Aggregate Cache</h3>
          <p>
            {aggregate.sampledMatches} matches / {aggregate.totalParticipants} participants / {aggregate.platformRouting.toUpperCase()} / {aggregate.cacheHit ? 'cached' : 'fresh'}
          </p>
        </div>
        <span>{new Date(aggregate.generatedAt).toLocaleTimeString()}</span>
      </div>
      {aggregate.rows.slice(0, 8).map((row) => (
        <article key={`${row.championName}-${row.role}`}>
          <div>
            <strong>{row.championName}</strong>
            <span>{row.role} / {row.games} games / {row.winRate}% WR / {row.pickRate}% pick / {row.banRate}% ban</span>
          </div>
          <div className="mini-icons">
            {(row.topItemSequences[0]?.value ?? []).slice(0, 4).map((itemId) => {
              const item = items.find((candidate) => Number(candidate.id) === itemId);
              return item?.image ? <img key={`${row.championName}-${itemId}`} src={item.image} alt="" title={item.name} /> : null;
            })}
          </div>
          <span>{row.confidence}% conf.</span>
          <span>{row.averageDamage.toLocaleString()} dmg</span>
          <span>{row.averageGold.toLocaleString()} gold</span>
        </article>
      ))}
    </div>
  );
}

function PlayerTrackerSummaryCards({ summary }: { summary: PlayerTrackerSummary }) {
  return (
    <div className="tracker-summary-grid">
      <MetricCard label="Main Role" value={summary.mainRole} detail="recent loaded games" />
      <MetricCard label="Best Champion" value={summary.bestChampion} detail={summary.bestChampionDetail} />
      <MetricCard label="Current Streak" value={summary.currentStreak} detail={summary.currentStreakDetail} />
      <MetricCard label="Timeline Coverage" value={summary.timelineCoverage} detail={summary.timelineDetail} />
      <MetricCard label="Match Volume" value={summary.matchVolume} detail={summary.matchVolumeDetail} />
    </div>
  );
}

function PlayerTrendPanel({ trends }: { trends: PlayerTrend[] }) {
  return (
    <div className="trend-panel">
      <div>
        <h3>Recent Form Tracker</h3>
        <p>Last five loaded games compared with the five before that.</p>
      </div>
      <div className="trend-grid">
        {trends.map((trend) => (
          <article className={`trend-card ${trend.direction}`} key={trend.label}>
            <span>{trend.label}</span>
            <strong>{trend.current}</strong>
            <p>
              {trend.delta} vs {trend.previous}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

function PlayerProfileDashboard({ profile, champions, patch }: { profile: RiotProfile; champions: Champion[]; patch: string }) {
  const ranked = getRankedEntries(profile);
  const primaryRank = ranked[0];
  const roleRows = roleSummary(profile.matches);
  const topMastery = profile.mastery
    .slice(0, 6)
    .map((entry) => ({ ...entry, championName: championNameByKey(champions, entry.championId) }));

  return (
    <div className="profile-dashboard">
      <div className="profile-cover">
        <div className="profile-title-row">
          {profile.summoner.profileIconId && <img src={profileIconUrl(profile.summoner.profileIconId, patch)} alt="" />}
          <div>
            <p className="eyebrow">Summoner Profile</p>
            <h3>{profile.account.gameName}#{profile.account.tagLine}</h3>
            <span>Level {profile.summoner.summonerLevel ?? 'unknown'} / {profile.platformRouting.toUpperCase()}</span>
          </div>
        </div>
        <div className="rank-display">
          <strong>{primaryRank ? `${primaryRank.tier} ${primaryRank.rank}` : 'Unranked'}</strong>
          <span>{primaryRank ? `${primaryRank.leaguePoints} LP / ${primaryRank.wins}W ${primaryRank.losses}L / ${winRate(primaryRank.wins, primaryRank.losses)}% WR` : 'No ranked solo/flex entry returned'}</span>
        </div>
      </div>
      <div className="profile-panels">
        <ProfilePanel title="Champion Pool">
          {profile.championSummary.slice(0, 6).map((entry) => (
            <div className="profile-row" key={entry.championName}>
              <strong>{entry.championName}</strong>
              <span>{entry.games} games / {entry.winRate}% WR</span>
            </div>
          ))}
        </ProfilePanel>
        <ProfilePanel title="Champion Mastery">
          {topMastery.map((entry) => (
            <div className="profile-row" key={entry.championId}>
              <strong>{entry.championName}</strong>
              <span>M{entry.championLevel} / {entry.championPoints.toLocaleString()} pts</span>
            </div>
          ))}
        </ProfilePanel>
        <ProfilePanel title="Modes">
          {profile.modeSummary.slice(0, 5).map((entry) => (
            <div className="profile-row" key={entry.gameMode}>
              <strong>{formatQueueName(entry.gameMode)}</strong>
              <span>{entry.wins}W {entry.losses}L / {entry.winRate}%</span>
            </div>
          ))}
        </ProfilePanel>
        <ProfilePanel title="Roles">
          {roleRows.map((entry) => (
            <div className="profile-row" key={entry.role}>
              <strong>{formatRole(entry.role)}</strong>
              <span>{entry.games} games / {entry.winRate}% WR</span>
            </div>
          ))}
        </ProfilePanel>
      </div>
    </div>
  );
}

function ProfilePanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="profile-panel">
      <h4>{title}</h4>
      <div>{children}</div>
    </article>
  );
}

function CoachingNotes({ profile }: { profile: RiotProfile }) {
  const notes = buildCoachingNotes(profile);

  return (
    <div className="coaching-notes">
      <h3>Coaching Notes</h3>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

function NextGameGoals({ profile }: { profile: RiotProfile }) {
  const goals = createNextGameGoals(profile);

  return (
    <div className="next-game-goals">
      <div>
        <h3>Next-Game Goals</h3>
        <span>Generated from recent match history</span>
      </div>
      <div className="goal-card-grid">
        {goals.map((goal) => (
          <article key={goal.title}>
            <strong>{goal.title}</strong>
            <p>{goal.target}</p>
            <small>{goal.reason}</small>
          </article>
        ))}
      </div>
    </div>
  );
}

function PostGameBuildAudit({ audit }: { audit: BuildAudit }) {
  return (
    <div className="post-game-audit">
      <div className="audit-header">
        <div>
          <h3>Post-Game Build Auditor</h3>
          <p>{audit.matchLabel}</p>
        </div>
        <strong>{audit.grade}</strong>
      </div>
      <div className="audit-metrics">
        <MetricCard label="Audit Score" value={`${audit.score}/100`} detail="timeline + item path" />
        <MetricCard label="First Buy" value={audit.firstPurchase} detail="first recorded purchase" />
        <MetricCard label="First Spike" value={audit.firstMajorPurchase} detail="first post-lane purchase" />
        <MetricCard label="Early Deaths" value={audit.earlyDeaths.toString()} detail="before 14 minutes" />
        <MetricCard label="Gold at 14" value={audit.goldAt14} detail="timeline frame" />
        <MetricCard label="CS at 14" value={audit.csAt14} detail="lane + jungle CS" />
        <MetricCard label="Spent by 14" value={audit.spendAt14} detail={`${audit.unspentAt14} unspent`} />
      </div>
      <div className="audit-timeline">
        {audit.purchaseTimeline.map((entry) => (
          <span key={entry}>{entry}</span>
        ))}
      </div>
      <div className="audit-columns">
        <div>
          <h4>Item Timing</h4>
          <ul>
            {audit.itemTiming.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Economy and Death Windows</h4>
          <ul>
            {[...audit.deathWindows, ...audit.economyNotes].map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="audit-columns">
        <div>
          <h4>Audit Notes</h4>
          <ul>
            {audit.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Data Quality</h4>
          <ul>
            <li>{audit.timelineAvailable ? 'Timeline data was loaded, so purchase timing, gold, CS, and death windows are from Riot timeline frames.' : 'Timeline data was not available, so this audit uses final scoreboard estimates.'}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function PersonalBuildInsights({ insight }: { insight: PersonalBuildInsight }) {
  return (
    <div className="personal-build-insights">
      <div className="insight-header">
        <div>
          <h3>Personal Build Intelligence</h3>
          <p>Recent match history compared against the current recommendation.</p>
        </div>
        <span>{insight.championGames ? `${insight.championGames} champion games` : 'No recent champion games'}</span>
      </div>
      <div className="insight-metrics">
        <MetricCard label="Champion Win Rate" value={insight.championGames ? `${insight.championWinRate}%` : 'No sample'} detail="recent loaded matches" />
        <MetricCard label="Build Match" value={`${insight.averageOverlap}%`} detail="recommended item overlap" />
        <MetricCard label="Discipline Score" value={`${insight.disciplineScore}/100`} detail={insight.bestMatchLabel} />
        <MetricCard label="Your First Item" value={insight.mostCommonFirstItem} detail="most common recent rush" />
        <MetricCard label="Recommended First" value={insight.recommendedFirstItem} detail="current app path" />
      </div>
      <div className="build-path-compare">
        <BuildPath title="Recommended Path" items={insight.recommendedItems} />
        <BuildPath title="Your Common Items" items={insight.commonItems} />
      </div>
      <div className="match-comparison-list">
        <h4>Recent Build Comparison</h4>
        {insight.matchComparisons.map((comparison) => (
          <article key={comparison.matchId}>
            <div>
              <strong>{comparison.championName}</strong>
              <span>{comparison.result} / first item: {comparison.firstItem}</span>
            </div>
            <strong>{comparison.overlap}%</strong>
            <span>Missing: {comparison.missingItems.join(', ') || 'None'}</span>
            <span>Extra: {comparison.extraItems.join(', ') || 'None'}</span>
          </article>
        ))}
      </div>
      <div className="insight-columns">
        <div>
          <h4>Item Gaps</h4>
          <ul>
            {insight.itemGaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Action Notes</h4>
          <ul>
            {insight.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function BuildPath({ title, items }: { title: string; items: RiotItem[] }) {
  return (
    <div className="build-path">
      <h4>{title}</h4>
      <div className="mini-icons path-icons">
        {items.length ? (
          items.map((item) => <img key={`${title}-${item.id}`} src={item.image} alt="" title={item.name} />)
        ) : (
          <span>No item sample</span>
        )}
      </div>
    </div>
  );
}

function MatchHistoryTable({
  matches,
  items,
  summonerSpells,
  runes
}: {
  matches: RiotProfile['matches'];
  items: RiotItem[];
  summonerSpells: SummonerSpell[];
  runes: Rune[];
}) {
  return (
    <div className="match-table">
      {matches.map((match) => (
        <article className={`match-row ${match.win ? 'win' : 'loss'}`} key={match.matchId}>
          <div>
            <strong>{match.championName}</strong>
            <span>
              {match.gameMode} / {match.teamPosition || 'Role?'} / {formatDuration(match.gameDuration)}
            </span>
          </div>
          <div>
            <strong>
              {match.kills}/{match.deaths}/{match.assists}
            </strong>
            <span>
              {Math.round(match.totalDamageDealtToChampions).toLocaleString()} dmg / {match.visionScore} vision
            </span>
          </div>
          <div className="mini-icons">
            {match.summonerSpells.map((spellKey) => {
              const spell = summonerSpells.find((entry) => Number(entry.key) === spellKey);
              return spell?.image ? <img key={spellKey} src={spell.image} alt="" title={spell.name} /> : null;
            })}
            {match.perks.selected.slice(0, 2).map((runeId) => {
              const rune = runes.find((entry) => entry.id === runeId);
              return rune?.icon ? <img key={runeId} src={rune.icon} alt="" title={rune.name} /> : null;
            })}
          </div>
          <div className="mini-icons">
            {match.items.slice(0, 7).map((itemId) => {
              const item = items.find((entry) => Number(entry.id) === itemId);
              return item?.image ? <img key={`${match.matchId}-${itemId}`} src={item.image} alt="" title={item.name} /> : null;
            })}
          </div>
        </article>
      ))}
    </div>
  );
}

function LeaderboardTable({ leaderboard }: { leaderboard: RiotLeaderboard }) {
  return (
    <div className="leaderboard-table">
      <h3>
        {leaderboard.tier} {leaderboard.queue}
      </h3>
      {leaderboard.entries.map((entry, index) => (
        <article key={entry.summonerId}>
          <strong>#{index + 1}</strong>
          <span>{entry.leaguePoints} LP</span>
          <span>{entry.winRate}% WR</span>
          <span>{entry.wins}W / {entry.losses}L</span>
          {entry.hotStreak && <em>Hot streak</em>}
        </article>
      ))}
    </div>
  );
}

function HighEloBuildTable({ builds, items }: { builds: RiotHighEloBuilds; items: RiotItem[] }) {
  return (
    <div className="high-elo-table">
      <div className="high-elo-header">
        <div>
          <h3>{builds.tier} High-Elo Build Preview</h3>
          <p>
            {builds.sampledMatches} matches / {builds.sampledPlayers.length} ladder players / {builds.platformRouting.toUpperCase()}
          </p>
        </div>
        <span>{new Date(builds.generatedAt).toLocaleTimeString()}</span>
      </div>
      {builds.builds.length ? (
        builds.builds.slice(0, 8).map((entry) => (
          <article key={`${entry.championName}-${entry.role}-${entry.itemIds.join('-')}`}>
            <div>
              <strong>{entry.championName}</strong>
              <span>{entry.role} / {entry.games} games / {entry.winRate}% WR / {entry.confidence} confidence</span>
            </div>
            <div className="mini-icons">
              {entry.itemIds.map((itemId) => {
                const item = items.find((candidate) => Number(candidate.id) === itemId);
                return item?.image ? <img key={`${entry.championName}-${itemId}`} src={item.image} alt="" title={item.name} /> : null;
              })}
            </div>
            <span>{entry.averageKda} KDA</span>
            <span>{entry.averageDamage.toLocaleString()} dmg</span>
            <span>{entry.averageGold.toLocaleString()} gold</span>
          </article>
        ))
      ) : (
        <div className="empty">No high-elo builds were returned. Riot may have rate-limited the sample or no ranked matches were available.</div>
      )}
    </div>
  );
}

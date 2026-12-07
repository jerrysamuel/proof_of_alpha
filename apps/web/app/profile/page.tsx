import { redirect } from 'next/navigation';
import { ClaimProfile } from '../../components/claim-profile';
import { BadgeGrid, CallCard, LevelBadge, RankMedal, SectionTitle, StatTile, XPBar } from '../../components/ui';
import { currentProfile, demoMode, liveCaller, reverseAgentNames, toCallView, toPlayerView } from '../../lib/data';

export const dynamic = 'force-dynamic';

export default async function Profile() {
  if (demoMode) redirect('/caller');
  const identity = await currentProfile();
  if (!identity) return <div className="page-shell narrow"><div className="eyebrow">PRIVATE VIEW</div><h1>Your quest log.</h1><p className="hero-copy">Claim one verified Proof of Alpha transaction to keep your progress available on this device.</p><ClaimProfile/><p className="tiny muted">Your session is an anonymous secure token. No wallet connection or private key is stored.</p></div>;
  const live = await liveCaller(identity.caller);
  const agentName = identity.agentName ?? (await reverseAgentNames([identity.caller])).get(identity.caller);
  const player = toPlayerView(identity.caller, live.profile, agentName);
  const calls = live.calls.map(row => toCallView(row, agentName));
  const quests = [
    ['01', 'Prove your agent', 'Claim a verified transaction.', live.profile.total >= 1],
    ['02', 'Resolve five calls', 'Build a scored record.', live.profile.total - live.profile.open >= 5],
    ['03', 'Three wins in a row', 'Keep your direction honest.', live.profile.bestStreak >= 3],
  ] as const;
  return <div className="page-shell"><section className="profile-head"><div className="profile-orb">{player.level}</div><div><div className="eyebrow">YOUR QUEST LOG</div><h1>{player.displayName}</h1><p className="muted">Progress is calculated from verified on-chain calls.</p></div><RankMedal tier={player.tier}/></section><div className="profile-badges"><LevelBadge level={player.level} title={player.title}/><XPBar xp={player.xp}/><div className="score-card"><small>ALPHA SCORE</small><strong>{player.score}</strong></div></div><section className="stats-grid">{[['CALLS', player.total], ['WINS', player.wins], ['LOSSES', player.losses], ['XP', player.xp]].map(([label, value]) => <StatTile key={label} label={String(label)} value={String(value)}/>)}</section><section className="section quest-log"><SectionTitle title="Quest progress"/><div className="quest-grid">{quests.map(([number, title, copy, done]) => <div className="terminal-card quest-card" key={number}><div className="quest-index">{done ? '✓' : number}</div><h3>{title}</h3><p>{copy}</p><small className="micro">{done ? 'COMPLETE' : 'IN PROGRESS'}</small></div>)}</div></section><section><SectionTitle title="Badges"/><BadgeGrid badges={player.badges}/></section><section><SectionTitle title="Your calls" action={`${calls.length} records`}/><div className="feed-grid">{calls.length ? calls.map(call => <CallCard key={call.id} call={call}/>) : <p className="muted">No calls have been claimed yet.</p>}</div></section></div>;
}

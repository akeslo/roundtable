/**
 * The Neon Arcade shell: the layout the neon theme gets instead of the classic one.
 *
 * It owns no data. `App` hands it the same `RtState`, sessions, roster rows, selection and seek it
 * hands the classic shell, plus the room itself as a node, so the two layouts can never show two
 * different sessions or two different selections. Dialogs (palette, help, share) stay in `App`.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { agentModel, agentName, MAIN, type RtAgent, type RtState } from '../../store';
import { isRecorded, type RtSession } from '../../ws';
import { clip, clockSec, duration, money, sessionName, tokens } from '../format';
import { peakTokens, type RosterRow } from '../roster';
import { Timeline } from '../Timeline';
import type { ThemeApi } from '../../theme';
import {
  combatLog,
  currentCall,
  currentTool,
  filterLog,
  playerStatus,
  stations,
  type LogEntry,
  type LogFilter,
} from './model';
import './arcade.css';

export type ArcadeProps = {
  state: RtState;
  sessions: RtSession[];
  sessionId: string | null;
  onPick: (id: string) => void;
  connected: boolean;
  replaying: boolean;
  seekTs: number | null;
  onSeek: (ts: number) => void;
  onResumeLive: () => void;
  now: number;
  rows: RosterRow[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  theme: ThemeApi;
  onOpenPalette: () => void;
  onOpenHelp: () => void;
  onShare: () => void;
  shareWhyNot: string | null;
  turns: number;
  dropped: number;
  /** The room (`PixelOffice`), rendered by `App` with the same props the classic stage gets. */
  room: ReactNode;
  /** The inspector for the selected agent, or `null`. Shown as a drawer over the stage. */
  inspector: ReactNode;
  /** The full feed (`Chat`), or the "nothing to observe" panel. Shown in the log drawer. */
  feed: ReactNode;
  /** Whiteboard text: the session's task or why there is none. */
  board: string;
  /** Whether the full-feed drawer is open; `App` owns it so the whiteboard can open it. */
  feedOpen: boolean;
  onFeedOpen: (open: boolean) => void;
  /** The first-visit room guide, or `null`. */
  guide?: ReactNode;
};

const FILTERS: readonly { key: LogFilter; label: string }[] = [
  { key: 'all', label: 'ALL' },
  { key: 'tools', label: 'TOOLS' },
  { key: 'ok', label: '✓OK' },
  { key: 'err', label: 'ERR' },
];

const STATUS_WORD = { working: 'WORKING', waiting: 'WAITING', done: 'DONE', error: 'ERROR' } as const;

const nameOf = (state: RtState, id: string): string =>
  id === 'user' ? 'YOU' : id === MAIN ? 'ORCHESTRATOR' : agentName(state.agents[id], id);

function TopBar(p: ArcadeProps) {
  const live = p.seekTs === null && !p.replaying;
  // The watched session first, then the others the hub knows, most recent first; three cartridges.
  const stages = useMemo(() => {
    const cur = p.sessions.find((s) => s.sessionId === p.sessionId);
    const rest = p.sessions.filter((s) => s.sessionId !== p.sessionId);
    return (cur ? [cur, ...rest] : rest).slice(0, 3);
  }, [p.sessions, p.sessionId]);
  return (
    <header className="arc-top">
      <div className="arc-logo">
        <b>ROUNDTABLE</b>
        <span>AGENT ARENA // OBSERVER</span>
      </div>
      <nav className="arc-stages" aria-label="sessions">
        {stages.map((s, i) => {
          const on = s.sessionId === p.sessionId;
          return (
            <button
              key={s.sessionId}
              type="button"
              className={on ? 'arc-stage on' : 'arc-stage'}
              aria-pressed={on}
              title={s.cwd ?? s.slug}
              onClick={() => p.onPick(s.sessionId)}
            >
              <small>STAGE {String(i + 1).padStart(2, '0')}{s.live ? '' : ' · IDLE'}</small>
              <span>{clip(sessionName(s), 28)}</span>
            </button>
          );
        })}
        {p.sessions.length > 3 && (
          <button type="button" className="arc-stage more" onClick={p.onOpenPalette} title="all sessions (⌘K)">
            <small>+{p.sessions.length - 3}</small>
            <span>MORE</span>
          </button>
        )}
      </nav>
      {!p.connected ? (
        <span className="arc-live off" role="status">OFFLINE</span>
      ) : live ? (
        <span className="arc-live" role="status">{isRecorded() ? '● REPLAY' : '● LIVE'}</span>
      ) : (
        <button type="button" className="arc-live replay" onClick={p.onResumeLive} title="resume live (Esc)">
          ◀ REPLAY{p.seekTs !== null ? ` ${clockSec(p.seekTs)}` : ''}
        </button>
      )}
      <div className="arc-score">
        <small>HI-SCORE (TOKENS)</small>
        <b>{p.state.totalTok.toLocaleString()}</b>
      </div>
      <div className="arc-score">
        <small>CREDITS (COST)</small>
        <b>{p.state.costPartial ? '≥' : ''}{money(p.state.cost)}</b>
      </div>
      <div className="arc-icons">
        <button type="button" onClick={p.theme.cycle} title={`theme: ${p.theme.choice} (T)`} aria-label="cycle theme">◐</button>
        <button type="button" onClick={p.onOpenPalette} title="command palette (⌘K)" aria-label="command palette">⌘K</button>
        <button type="button" onClick={p.onOpenHelp} title="help (?)" aria-label="help">?</button>
      </div>
      <button
        type="button"
        className="arc-share"
        onClick={p.onShare}
        disabled={p.shareWhyNot !== null}
        title={p.shareWhyNot ?? 'share as a GIF or a card (G)'}
      >
        SHARE
      </button>
    </header>
  );
}

function LogCard({ e, state, onSelect }: { e: LogEntry; state: RtState; onSelect: (id: string) => void }) {
  const cls = e.error ? 'arc-log-card err' : e.ok === true ? 'arc-log-card ok' : e.ok === false ? 'arc-log-card bad' : 'arc-log-card';
  const pickable = state.agents[e.agentId] !== undefined;
  return (
    <li>
      <button type="button" className={cls} onClick={() => pickable && onSelect(e.agentId)} disabled={!pickable}>
        <span className="arc-log-hd">
          <time>[{clockSec(e.ts)}]</time>
          {e.kind === 'say' && e.ok !== undefined && <em>{e.ok ? '[OK] CONFIRMED' : '[ERR] REFUTED'}</em>}
          {e.error && <em>[ERR]</em>}
        </span>
        <span className="arc-log-body">
          <span className="tag">[{clip(nameOf(state, e.agentId), 24).toUpperCase()}]</span>{' '}
          <span className="verb">{e.verb}</span> {clip(e.text.replace(/\s+/g, ' '), 180)}
        </span>
      </button>
    </li>
  );
}

function CombatLog(p: ArcadeProps & { onOpenFeed: () => void }) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [paused, setPaused] = useState<LogEntry[] | null>(null);
  const log = useMemo(() => combatLog(p.state), [p.state]);
  const shown = filterLog(paused ?? log, filter).reverse();
  return (
    <section className="arc-panel arc-log" aria-label="session combat log">
      <header className="arc-hd">
        <h2>SESSION COMBAT LOG</h2>
        <small>{p.turns} TURNS · {p.state.tools.length} CALLS</small>
      </header>
      <div className="arc-chips" role="group" aria-label="log filter">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>
      <ol className="arc-log-list">
        {shown.length === 0 ? <li className="arc-empty">No events{filter === 'all' ? ' yet' : ' match this filter'}.</li> : null}
        {shown.map((e) => (
          <LogCard key={e.key} e={e} state={p.state} onSelect={p.onSelect} />
        ))}
      </ol>
      <footer className="arc-log-foot">
        <button type="button" aria-pressed={paused !== null} onClick={() => setPaused(paused ? null : log)}>
          {paused ? '▶ RESUME LOG' : '❚❚ PAUSE LOG'}
        </button>
        <button type="button" onClick={p.onOpenFeed}>FULL FEED</button>
      </footer>
    </section>
  );
}

function Stage(p: ArcadeProps) {
  const main = p.state.agents[MAIN];
  const mainStatus = main ? playerStatus(main, p.now) : null;
  const list = stations(p.state, p.now);
  return (
    <section className="arc-center" aria-label="stage">
      <main className="stage arc-stagebox" style={{ '--strip-h': '0px', '--roster-h': '0px' } as React.CSSProperties}>
        {p.room}
        <div className="arc-float">
          <button type="button" className="arc-float-chip" onClick={() => main && p.onSelect(MAIN)} disabled={!main}>
            ● ORCHESTRATOR: {main ? (main.status ? clip(main.status, 60) : STATUS_WORD[mainStatus!]) : 'NOT SEEN'}
          </button>
          <span className="arc-float-task" title={p.board}>{clip(p.board, 90)}</span>
        </div>
        {p.inspector && <div className="arc-drawer">{p.inspector}</div>}
        {p.guide}
      </main>
      {list.length > 0 && (
        <ul className="arc-stations" aria-label="active agents">
          {list.map((a) => {
            const st = playerStatus(a, p.now);
            const call = currentCall(p.state, a.id);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  className={`arc-station ${st}${p.selected === a.id ? ' sel' : ''}`}
                  onClick={() => p.onSelect(a.id)}
                >
                  <span className="hd">
                    <b>[{clip(agentName(a, a.id), 16).toUpperCase()}]</b>
                    <em>{STATUS_WORD[st]}</em>
                  </span>
                  <span className="cmd">&gt; {call ? clip(call.label, 40) : a.status || 'idle'}</span>
                  <span className="sub">{call?.sub ?? `${a.says} msgs · ${tokens(a.tokens)} tok`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PlayerCard({ a, i, peak, p }: { a: RtAgent; i: number; peak: number; p: ArcadeProps }) {
  const st = playerStatus(a, p.now);
  const share = peak > 0 ? a.tokens / peak : 0;
  const tool = currentTool(p.state, a.id);
  const model = agentModel(a);
  return (
    <li>
      <button
        type="button"
        className={`arc-player ${st}${p.selected === a.id ? ' sel' : ''}`}
        aria-pressed={p.selected === a.id}
        onClick={() => p.onSelect(p.selected === a.id ? null : a.id)}
      >
        <span className="hd">
          <b>P{i + 1}: {clip(a.id === MAIN ? 'ORCHESTRATOR' : agentName(a, a.id), 26).toUpperCase()}</b>
          <em className="pill">{STATUS_WORD[st]}</em>
        </span>
        <span className="role">
          {(a.agentType ?? (a.id === MAIN ? 'main' : 'agent')).toUpperCase()}
          {model ? ` // ${model.toUpperCase()}` : ''}
        </span>
        <span className="meter">
          <span>TOKENS (HP)</span>
          <b>{tokens(a.tokens)}{peak > 0 && a.tokens !== peak ? ` / ${tokens(peak)}` : ''}</b>
        </span>
        <span className="bar" aria-hidden="true">
          <i style={{ width: `${Math.round(share * 100)}%` }} />
        </span>
        <span className="foot">
          <span>TOOL: {tool ?? '—'}</span>
          <span>COST: {money(a.cost)}{a.costPartial ? '+' : ''}</span>
        </span>
      </button>
    </li>
  );
}

function Players(p: ArcadeProps) {
  const peak = peakTokens(p.rows);
  const online = p.rows.filter(({ agent }) => playerStatus(agent, p.now) === 'working').length;
  return (
    <section className="arc-panel arc-players" aria-label="player select">
      <header className="arc-hd">
        <h2>PLAYER SELECT</h2>
        <small className="arc-online">{online}/{p.rows.length} ONLINE</small>
      </header>
      <p className="arc-note">HP bar = share of the busiest agent's tokens</p>
      <ol className="arc-player-list">
        {p.rows.length === 0 && <li className="arc-empty">No agents seen yet.</li>}
        {p.rows.map(({ agent }, i) => (
          <PlayerCard key={agent.id} a={agent} i={i} peak={peak} p={p} />
        ))}
      </ol>
    </section>
  );
}

function Progress(p: ArcadeProps) {
  const { buckets, firstTs, lastTs } = p.state;
  const span = Math.max(0, lastTs - firstTs);
  const at = p.seekTs ?? lastTs;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((at - firstTs) / span) * 100)) : 0;
  // Stepping walks the strip's own buckets: the same seconds the Timeline can seek to.
  const step = (dir: -1 | 1): void => {
    if (buckets.length === 0) return;
    const idx = buckets.findIndex((b) => b.t >= at - 999);
    const from = idx < 0 ? buckets.length - 1 : idx;
    const next = buckets[Math.min(buckets.length - 1, Math.max(0, from + dir))];
    if (dir === 1 && p.seekTs !== null && next.t <= p.seekTs) p.onResumeLive();
    else p.onSeek(next.t);
  };
  return (
    <footer className="arc-bottom" aria-label="stage progress">
      <div className="arc-prog-hd">
        <h2>STAGE PROGRESS</h2>
        <span className="pct">{Math.round(pct)}%</span>
        <span className="elapsed">
          ELAPSED: <b>{duration(Math.max(0, at - firstTs))}</b> / {duration(span)}
        </span>
      </div>
      <div className="arc-prog-bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="arc-transport" role="group" aria-label="transport">
        <button type="button" aria-label="rewind to start" disabled={buckets.length === 0} onClick={() => p.onSeek(buckets[0].t)}>⏮</button>
        <button type="button" aria-label="step back one second" disabled={buckets.length === 0} onClick={() => step(-1)}>◀</button>
        <button type="button" className="play" aria-label={p.seekTs === null ? 'live' : 'resume live'} aria-pressed={p.seekTs === null} onClick={p.onResumeLive}>
          {p.seekTs === null ? 'LIVE' : '▶'}
        </button>
        <button type="button" aria-label="step forward one second" disabled={p.seekTs === null} onClick={() => step(1)}>▶</button>
        <button type="button" aria-label="jump to live" disabled={p.seekTs === null} onClick={p.onResumeLive}>⏭</button>
      </div>
      <div className="arc-timeline">
        <Timeline
          buckets={buckets}
          firstTs={firstTs}
          lastTs={lastTs}
          turns={p.turns}
          dropped={p.dropped}
          seekTs={p.seekTs}
          onSeek={p.onSeek}
        />
      </div>
    </footer>
  );
}

export function Arcade(p: ArcadeProps) {
  const { feedOpen, onFeedOpen: setFeedOpen } = p;
  return (
    <div className="arcade" data-layout="arcade">
      <TopBar {...p} />
      <CombatLog {...p} onOpenFeed={() => setFeedOpen(true)} />
      <Stage {...p} />
      <Players {...p} />
      <Progress {...p} />
      {feedOpen && (
        <div className="arc-feed" role="dialog" aria-label="full feed" onKeyDown={(e) => e.key === 'Escape' && setFeedOpen(false)}>
          <header className="arc-hd">
            <h2>FULL FEED</h2>
            <button type="button" className="btn" onClick={() => setFeedOpen(false)} aria-label="close feed">✕</button>
          </header>
          <div className="arc-feed-body">{p.feed}</div>
        </div>
      )}
    </div>
  );
}

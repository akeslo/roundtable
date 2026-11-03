/**
 * What the arcade layout reads off the store, as pure functions so the layout's claims are tested
 * without a canvas. Nothing here invents a figure: every number is one the classic shell already
 * shows, regrouped.
 */
import { displayPhase, MAIN, type RtAgent, type RtState } from '../../store';
import type { ThemeChoice } from '../../theme';

/** Which shell a theme choice gets. Only neon is the arcade; day, night and auto keep the classic. */
export const layoutFor = (choice: ThemeChoice): 'arcade' | 'classic' => (choice === 'neon' ? 'arcade' : 'classic');

export type LogKind = 'tool' | 'say';
export type LogEntry = {
  key: string;
  ts: number;
  agentId: string;
  kind: LogKind;
  /** The coloured word: a tool name, or the message verdict word. */
  verb: string;
  text: string;
  /** `true` confirmed / tool ok, `false` refuted / tool failed, `undefined` neither (or running). */
  ok?: boolean;
  /** A failed tool call, as opposed to a refuted verdict. */
  error?: boolean;
};

export type LogFilter = 'all' | 'tools' | 'ok' | 'err';

/** The combat log: the store's tool calls and agent messages, oldest first, newest `max` kept. */
export function combatLog(state: RtState, max = 150): LogEntry[] {
  const out: LogEntry[] = [];
  for (const t of state.tools) {
    out.push({
      key: `t${t.id}`,
      ts: t.ts,
      agentId: t.agentId,
      kind: 'tool',
      verb: t.tool,
      text: t.ok === false && t.error ? `${t.label} — ${t.error}` : t.label,
      ok: t.ok,
      error: t.ok === false,
    });
  }
  for (const m of state.msgs) {
    if (m.agentId === 'system' || !m.text.trim()) continue;
    out.push({
      key: `m${m.id}`,
      ts: m.ts,
      agentId: m.agentId,
      kind: 'say',
      verb: m.agentId === 'user' ? 'PROMPT' : m.verdict === 'ok' ? 'CONFIRMED' : m.verdict === 'err' ? 'REFUTED' : 'SAYS',
      text: m.text,
      ok: m.verdict === 'ok' ? true : m.verdict === 'err' ? false : undefined,
    });
  }
  out.sort((a, b) => a.ts - b.ts);
  return out.slice(-max);
}

export function filterLog(log: readonly LogEntry[], f: LogFilter): LogEntry[] {
  if (f === 'tools') return log.filter((e) => e.kind === 'tool');
  if (f === 'ok') return log.filter((e) => e.ok === true);
  if (f === 'err') return log.filter((e) => e.ok === false);
  return [...log];
}

export type PlayerStatus = 'working' | 'waiting' | 'done' | 'error';

/** The pill on a player card, from the same `displayPhase` the classic rail reads. */
export function playerStatus(a: RtAgent, now: number): PlayerStatus {
  const { phase } = displayPhase(a, now);
  if (phase === 'done') return 'done';
  if (a.activeTools === 0 && a.errors > 0 && phase === 'idle') return 'error';
  return phase === 'idle' ? 'waiting' : 'working';
}

/** The tool an agent is on, or last used: its open call if any, else its newest call in the window. */
export function currentTool(state: RtState, agentId: string): string | undefined {
  for (let i = state.tools.length - 1; i >= 0; i--) {
    const t = state.tools[i];
    if (t.agentId === agentId) return t.tool;
  }
  return undefined;
}

/** The latest call line for an agent, for a station card's `> command` line. */
export function currentCall(state: RtState, agentId: string): { label: string; sub?: string } | undefined {
  for (let i = state.tools.length - 1; i >= 0; i--) {
    const t = state.tools[i];
    if (t.agentId !== agentId) continue;
    const sub = t.ok === undefined ? 'running…' : t.ok ? (t.ms !== undefined ? `ok (${Math.round(t.ms)}ms)` : 'ok') : (t.error ?? 'failed');
    return { label: t.label, sub };
  }
  return undefined;
}

/** Stations under the stage: the most recently active agents that are not the orchestrator. */
export function stations(state: RtState, now: number, max = 5): RtAgent[] {
  return state.order
    .map((id) => state.agents[id])
    .filter((a): a is RtAgent => a !== undefined && a.id !== MAIN)
    .sort((a, b) => {
      const wa = playerStatus(a, now) === 'working' ? 1 : 0;
      const wb = playerStatus(b, now) === 'working' ? 1 : 0;
      return wb - wa || b.lastTs - a.lastTs;
    })
    .slice(0, max);
}

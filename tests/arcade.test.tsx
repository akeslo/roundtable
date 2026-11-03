/** @vitest-environment jsdom */

/**
 * The Neon Arcade layout: neon gets the arcade shell (four regions + the room), every other theme
 * keeps the classic shell. The room and the socket are stubbed; everything else is the real App.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ev } from '../shared/events';
import { initialState, reduce, type RtState } from '../src/store';
import { combatLog, filterLog, layoutFor, stations } from '../src/ui/arcade/model';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
  },
});

let SEQ = 0;
const ref = (agentId: string) => ({ sessionId: 's1', agentId });
const T0 = Date.now() - 20_000;
const evs: Ev[] = [
  { kind: 'agentSeen', ref: ref('main'), ts: T0, seq: ++SEQ },
  { kind: 'userMessage', ref: ref('main'), text: 'audit jwt', ts: T0 + 100, seq: ++SEQ },
  { kind: 'agentSeen', ref: ref('scout'), ts: T0 + 200, seq: ++SEQ },
  { kind: 'toolStart', ref: ref('scout'), tool: 'Grep', target: 'verify', toolUseId: 'u1', ts: T0 + 300, seq: ++SEQ },
  { kind: 'toolResult', ref: ref('scout'), toolUseId: 'u1', ok: true, ts: T0 + 900, seq: ++SEQ },
  { kind: 'toolStart', ref: ref('scout'), tool: 'Bash', target: 'vitest', toolUseId: 'u2', ts: T0 + 1000, seq: ++SEQ },
  { kind: 'toolResult', ref: ref('scout'), toolUseId: 'u2', ok: false, error: 'exit 1', ts: T0 + 1500, seq: ++SEQ },
  { kind: 'agentText', ref: ref('scout'), text: 'found 4 matches', ts: T0 + 2000, seq: ++SEQ },
] as Ev[];
const fixture: RtState = evs.reduce(reduce, initialState);

vi.mock('../src/office/PixelOffice', () => ({
  useOffice: () => ({ feed: { ev: () => {}, reset: () => {} } }),
  PixelOffice: () => <div data-testid="room" />,
}));
vi.mock('../src/ws', () => ({
  WS_URL: 'ws://test',
  isRecorded: () => false,
  useRtStream: () => ({
    states: { s1: fixture },
    sessions: [{ sessionId: 's1', slug: 'demo', cwd: '/tmp/demo', live: true, mtime: T0, size: 1 }],
    dropped: {},
    replaying: {},
    notices: {},
    connected: true,
    root: '/tmp',
    rescan: () => {},
  }),
}));

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mountApp(theme: string): Promise<HTMLDivElement> {
  mem.clear();
  mem.set('roundtable.theme', theme);
  mem.set('rt.guide', 'seen');
  const { default: App } = await import('../src/App');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  return host;
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('layoutFor', () => {
  it('is the arcade only for neon', () => {
    expect(layoutFor('neon')).toBe('arcade');
    for (const c of ['day', 'night', 'auto'] as const) expect(layoutFor(c)).toBe('classic');
  });
});

describe('combat log model', () => {
  it('carries tool calls and messages, oldest first, and filters by kind and outcome', () => {
    const log = combatLog(fixture);
    expect(log.map((e) => e.verb)).toEqual(['PROMPT', 'Grep', 'Bash', 'SAYS']);
    expect(filterLog(log, 'tools').map((e) => e.verb)).toEqual(['Grep', 'Bash']);
    expect(filterLog(log, 'ok').map((e) => e.verb)).toEqual(['Grep']);
    expect(filterLog(log, 'err').map((e) => e.verb)).toEqual(['Bash']);
  });
  it('lists stations without the orchestrator', () => {
    expect(stations(fixture, Date.now()).map((a) => a.id)).toEqual(['scout']);
  });
});

describe('App shell by theme', () => {
  it('renders the arcade layout with its four regions under neon', async () => {
    const el = await mountApp('neon');
    expect(el.querySelector('[data-layout="arcade"]')).not.toBeNull();
    expect(el.querySelector('.arc-top')).not.toBeNull();
    expect(el.querySelector('[aria-label="session combat log"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="stage"] [data-testid="room"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="player select"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="stage progress"] .timeline')).not.toBeNull();
    expect(el.querySelector('.dock')).toBeNull();
    // Real data, not a mock-up: the player cards are the store's agents.
    const players = [...el.querySelectorAll('.arc-player .hd b')].map((b) => b.textContent);
    expect(players).toEqual(['P1: ORCHESTRATOR', 'P2: SCOUT']);
    expect(el.querySelectorAll('.arc-log-card').length).toBe(4);
  });

  it('selects an agent from its player card and shows the inspector drawer', async () => {
    const el = await mountApp('neon');
    const card = [...el.querySelectorAll<HTMLButtonElement>('.arc-player')][1];
    await act(async () => card.click());
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.arc-drawer .inspector')).not.toBeNull();
  });

  it.each(['day', 'night', 'auto'])('keeps the classic layout under %s', async (theme) => {
    const el = await mountApp(theme);
    expect(el.querySelector('[data-layout="arcade"]')).toBeNull();
    expect(el.querySelector('.app .dock')).not.toBeNull();
    expect(el.querySelector('.app .stage [data-testid="room"]')).not.toBeNull();
  });
});

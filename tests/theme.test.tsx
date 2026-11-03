// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, THEME_ORDER, useTheme, type ThemeApi } from '../src/theme';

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
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(): { api: () => ThemeApi; unmount: () => void } {
  let cur: ThemeApi | null = null;
  const Probe = (): null => {
    cur = useTheme();
    return null;
  };
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<Probe />));
  return { api: () => cur!, unmount: () => act(() => root.unmount()) };
}

describe('theme', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('cycles auto -> day -> night -> neon -> auto', () => {
    expect(THEME_ORDER).toEqual(['auto', 'day', 'night', 'neon']);
    const t = mount();
    const seen: string[] = [t.api().choice];
    for (let i = 0; i < 4; i++) {
      act(() => t.api().cycle());
      seen.push(t.api().choice);
    }
    expect(seen).toEqual(['auto', 'day', 'night', 'neon', 'auto']);
    t.unmount();
  });

  it('neon resolves dark but writes its own data-theme, and is stored and restored', () => {
    expect(resolve('neon', false)).toBe('dark');
    const t = mount();
    act(() => t.api().set('neon'));
    expect(t.api().resolved).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('neon');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem('roundtable.theme')).toBe('neon');
    t.unmount();
    const again = mount();
    expect(again.api().choice).toBe('neon');
    act(() => again.api().set('night'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    again.unmount();
  });
});

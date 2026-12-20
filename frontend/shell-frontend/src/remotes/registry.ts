import { init } from '@module-federation/enhanced/runtime';
import type { RemoteEntry } from '../types';

let registry: Promise<RemoteEntry[]> | null = null;

/** Fetch remotes.json once and register every remote with the Module Federation runtime. */
export function loadRegistry(): Promise<RemoteEntry[]> {
  registry ??= (async () => {
    const response = await fetch('/remotes.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`remotes.json: HTTP ${response.status}`);
    const remotes = (await response.json()) as RemoteEntry[];
    init({
      name: 'shell',
      remotes: remotes.map(({ name, entry }) => ({ name, entry })),
    });
    return remotes;
  })().catch((err) => {
    registry = null; // allow retry
    throw err;
  });
  return registry;
}

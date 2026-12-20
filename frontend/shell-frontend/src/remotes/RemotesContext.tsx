import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadRegistry } from './registry';
import type { RemoteEntry } from '../types';

interface RemotesValue {
  ready: boolean;
  error: string | null;
  remotes: RemoteEntry[];
}

const RemotesContext = createContext<RemotesValue>({ ready: false, error: null, remotes: [] });

export function RemotesProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<RemotesValue>({ ready: false, error: null, remotes: [] });

  useEffect(() => {
    let cancelled = false;
    loadRegistry()
      .then((remotes) => !cancelled && setValue({ ready: true, error: null, remotes }))
      .catch((err: unknown) =>
        !cancelled &&
        setValue({
          ready: true,
          error: err instanceof Error ? err.message : 'Failed to load app registry',
          remotes: [],
        })
      );
    return () => {
      cancelled = true;
    };
  }, []);

  return <RemotesContext.Provider value={value}>{children}</RemotesContext.Provider>;
}

export function useRemotes(): RemotesValue {
  return useContext(RemotesContext);
}

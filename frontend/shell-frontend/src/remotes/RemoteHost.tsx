import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { loadRemote } from '@module-federation/enhanced/runtime';
import { AlertCircle } from 'lucide-react';
import { API_BASE } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useRemotes } from './RemotesContext';
import type { RemoteModule } from '../types';
import { PageSkeleton } from '@/components/skeletons';

type LoadState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

function Notice({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'error' }) {
  return tone === 'error' ? (
    <div
      role="alert"
      className="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-4 text-sm"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  ) : (
    <div className="bg-card text-muted-foreground rounded-md border p-4 text-sm">{children}</div>
  );
}

/** Loads `<remote>/app` and mounts it into a div inside the shell layout. */
export function RemoteHost() {
  const { name } = useParams<{ name: string }>();
  const { remotes, ready, error: registryError } = useRemotes();
  const { user, getToken } = useAuth();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const remote = remotes.find((r) => r.name === name);
  const allowed =
    !!remote && (!remote.requiredRoles || (!!user && remote.requiredRoles.includes(user.role)));
  const remoteName = remote?.name;

  useEffect(() => {
    const el = containerRef.current;
    if (!remoteName || !allowed || !user || !el) return;

    let cancelled = false;
    let unmount: (() => void) | undefined;
    setState({ status: 'loading' });

    loadRemote<RemoteModule>(`${remoteName}/app`)
      .then((mod) => {
        if (cancelled) return;
        if (!mod || typeof mod.mount !== 'function') {
          throw new Error(`Remote "${remoteName}" does not export mount()`);
        }
        unmount = mod.mount(el, {
          basename: `/apps/${remoteName}`,
          user,
          getToken,
          apiBase: API_BASE,
          navigate: (to) => navigateRef.current(to),
        });
        setState({ status: 'ready' });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Failed to load app',
        });
      });

    return () => {
      cancelled = true;
      try {
        unmount?.();
      } catch {
        /* a failing remote must not break the shell */
      }
    };
  }, [remoteName, allowed, user, getToken]);

  if (!ready) return <PageSkeleton />;
  if (registryError) return <Notice tone="error">{registryError}</Notice>;
  if (!remote) return <Notice>Unknown app "{name}".</Notice>;
  if (!allowed) return <Notice>You do not have access to {remote.label}.</Notice>;

  return (
    <>
      {state.status === 'loading' && <PageSkeleton />}
      {state.status === 'error' && (
        <Notice tone="error">
          Could not load {remote.label}: {state.message}
        </Notice>
      )}
      {/* The remote owns this node's children; React renders nothing inside it. */}
      <div ref={containerRef} />
    </>
  );
}

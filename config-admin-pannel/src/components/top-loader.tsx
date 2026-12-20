'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const START_EVENT = 'top-loader:start';
const MAX_VISIBLE_MS = 15_000;

/**
 * Starts the top progress bar for navigations that do not go through an <a> click
 * (e.g. `router.push` after changing a filter). Link clicks are detected automatically.
 */
export function startTopLoader(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(START_EVENT));
}

function isInternalNavigation(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;

  const anchor = (event.target as Element | null)?.closest?.('a');
  if (!anchor || !anchor.href) return false;
  if (anchor.target && anchor.target !== '_self') return false;
  if (anchor.hasAttribute('download')) return false;

  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // Same page (or just a hash change): nothing will load.
  return url.pathname + url.search !== window.location.pathname + window.location.search;
}

function TopLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = React.useState(0);
  const [visible, setVisible] = React.useState(false);

  const active = React.useRef(false);
  const trickle = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const failsafe = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hide = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = React.useCallback(() => {
    if (trickle.current) clearInterval(trickle.current);
    if (failsafe.current) clearTimeout(failsafe.current);
    trickle.current = null;
    failsafe.current = null;
  }, []);

  const finish = React.useCallback(() => {
    if (!active.current) return;
    active.current = false;
    clearTimers();
    setProgress(100);
    hide.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 250);
  }, [clearTimers]);

  const start = React.useCallback(() => {
    if (active.current) return;
    active.current = true;
    if (hide.current) clearTimeout(hide.current);
    setVisible(true);
    setProgress(8);
    // Ease towards 90% and wait there until the new route has rendered.
    trickle.current = setInterval(() => {
      setProgress((value) => value + (90 - value) * 0.08);
    }, 150);
    failsafe.current = setTimeout(finish, MAX_VISIBLE_MS);
  }, [finish]);

  // New route (or search params) committed: complete the bar.
  React.useEffect(() => {
    finish();
  }, [pathname, searchParams, finish]);

  React.useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (isInternalNavigation(event)) start();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener(START_EVENT, start);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener(START_EVENT, start);
      clearTimers();
      if (hide.current) clearTimeout(hide.current);
    };
  }, [start, clearTimers]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 200ms ease' }}
    >
      <div
        className="h-full bg-foreground shadow-[0_0_8px_var(--foreground)]"
        style={{
          width: `${progress}%`,
          transition: progress === 0 ? 'none' : 'width 200ms ease-out',
        }}
      />
    </div>
  );
}

export function TopLoader() {
  // useSearchParams needs a Suspense boundary.
  return (
    <React.Suspense fallback={null}>
      <TopLoaderInner />
    </React.Suspense>
  );
}

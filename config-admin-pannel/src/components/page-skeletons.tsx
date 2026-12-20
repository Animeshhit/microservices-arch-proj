import { Skeleton } from '@/components/ui/skeleton';

function Shell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function HeaderSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-72 max-w-full" />
      </div>
      {action && <Skeleton className="h-7 w-32" />}
    </div>
  );
}

function RowsSkeleton({ rows, className }: { rows: number; className?: string }) {
  return (
    <ul className={`divide-y divide-border/60 ${className ?? ''}`}>
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
          <Skeleton className="h-3 w-24 shrink-0" />
        </li>
      ))}
    </ul>
  );
}

function MetricsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="size-3.5" />
          </div>
          <Skeleton className="mt-2.5 h-6 w-14" />
        </div>
      ))}
    </div>
  );
}

function PanelSkeleton({ rows, className }: { rows: number; className?: string }) {
  return (
    <section className={`glass-surface overflow-hidden rounded-lg ${className ?? ''}`}>
      <div className="flex items-center justify-between border-b border-border/70 px-3 py-2.5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-12" />
      </div>
      <RowsSkeleton rows={rows} />
    </section>
  );
}

export function OverviewSkeleton() {
  return (
    <Shell label="Loading overview">
      <HeaderSkeleton action />
      <MetricsSkeleton count={4} />
      <div className="grid gap-3 lg:grid-cols-5">
        <PanelSkeleton rows={6} className="lg:col-span-2" />
        <PanelSkeleton rows={8} className="lg:col-span-3" />
      </div>
    </Shell>
  );
}

export function GroupsSkeleton() {
  return (
    <Shell label="Loading groups">
      <HeaderSkeleton />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
      <PanelSkeleton rows={7} />
    </Shell>
  );
}

export function GroupDetailSkeleton() {
  return (
    <Shell label="Loading group">
      <div className="space-y-2">
        <Skeleton className="h-5 w-16" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-5 w-24" />
        </div>
        <Skeleton className="h-3 w-80 max-w-full" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-24" />
      </div>
      <PanelSkeleton rows={8} />
    </Shell>
  );
}

export function LogsSkeleton() {
  return (
    <Shell label="Loading audit logs">
      <HeaderSkeleton />
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-32" />
        <Skeleton className="ml-auto h-8 w-36" />
      </div>
      <div className="glass-surface overflow-hidden rounded-lg">
        <RowsSkeleton rows={10} />
      </div>
    </Shell>
  );
}

export function UsersSkeleton() {
  return (
    <Shell label="Loading users and services">
      <HeaderSkeleton action />
      <MetricsSkeleton count={4} />
      <PanelSkeleton rows={7} />
    </Shell>
  );
}

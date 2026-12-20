import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  Database,
  FolderKanban,
  ScrollText,
} from 'lucide-react';
import { LogsTable } from '@/components/logs-table';
import { ServiceBanner } from '@/components/service-banner';
import { Button } from '@/components/ui/button';
import { fetchGroups, fetchLogs, getServiceStatus } from '@/lib/api';
import { formatDateTime, formatUptime } from '@/lib/format';
import type { ConfigGroup, ConfigLog } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const status = await getServiceStatus();

  let groups: ConfigGroup[] = [];
  let recentLogs: ConfigLog[] = [];
  let totalLogs = 0;
  let fetchError: string | null = null;

  if (status.online) {
    try {
      const [groupsRes, logsRes] = await Promise.all([
        fetchGroups({ includeDeleted: false }),
        fetchLogs({ page: 1, limit: 8 }),
      ]);
      groups = groupsRes;
      recentLogs = logsRes.items;
      totalLogs = logsRes.total;
    } catch (err) {
      fetchError = err instanceof Error ? err.message : 'Failed to load dashboard data';
    }
  } else {
    fetchError = status.error ?? `Unable to reach ${status.baseUrl}`;
  }

  const groupNameById = Object.fromEntries(groups.map((g) => [g.id, g.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Overview
          </h1>
          <p className="text-xs text-muted-foreground">
            Service health, configuration groups, and recent audit activity.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          nativeButton={false}
          render={<Link href="/groups" />}
          className="text-xs"
        >
          Manage Groups
          <ArrowUpRight className="size-3.5" />
        </Button>
      </div>

      {fetchError && <ServiceBanner message={fetchError} />}

      {/* Compact Metrics Strip */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Active Groups</span>
            <FolderKanban className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight">
            {groups.length}
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Audit Entries</span>
            <ScrollText className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight">
            {totalLogs}
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Database</span>
            <Database className="size-3.5" />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
            <span
              className={`size-2 rounded-full ${
                status.dbConnected ? 'bg-emerald-500' : 'bg-destructive'
              }`}
            />
            {status.dbConnected ? 'Connected' : 'Disconnected'}
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Service Uptime</span>
            <Activity className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-sm font-medium">
            {status.online ? formatUptime(status.uptime) : 'Offline'}
          </p>
        </div>
      </div>

      {/* Groups & Recent Logs */}
      <div className="grid gap-3 lg:grid-cols-5">
        <section className="glass-surface overflow-hidden rounded-lg lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <h2 className="text-xs font-semibold tracking-tight">Groups</h2>
            <Link
              href="/groups"
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              View all
            </Link>
          </div>
          {groups.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              No active groups yet.
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {groups.slice(0, 6).map((group) => (
                <li key={group.id}>
                  <Link
                    href={`/groups/${group.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-accent/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {group.name}
                      </p>
                      <p className="truncate font-mono text-[10.5px] text-muted-foreground">
                        {group.slug}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {formatDateTime(group.updatedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="glass-surface overflow-hidden rounded-lg lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <h2 className="text-xs font-semibold tracking-tight">Recent Activity</h2>
            <Link
              href="/logs"
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              View all
            </Link>
          </div>
          <LogsTable
            logs={recentLogs}
            groupNameById={groupNameById}
            emptyMessage="No recent configuration changes."
          />
        </section>
      </div>
    </div>
  );
}

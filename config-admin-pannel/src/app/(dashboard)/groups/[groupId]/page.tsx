import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GroupDetailClient } from '@/components/group-detail-client';
import { ServiceBanner } from '@/components/service-banner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  fetchConfigs,
  fetchGroup,
  fetchGroupLogs,
  fetchGroupMap,
} from '@/lib/api';
import type { ConfigEntry, ConfigGroup, ConfigLog, ConfigValue } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Group Detail',
};

export const dynamic = 'force-dynamic';

export default async function GroupDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ includeDeleted?: string }>;
}) {
  const { groupId } = await params;
  const query = await searchParams;
  const includeDeleted = query.includeDeleted === 'true';

  let group: ConfigGroup | null = null;
  let entries: ConfigEntry[] = [];
  let logs: ConfigLog[] = [];
  let resolvedMap: Record<string, ConfigValue> = {};
  let fetchError: string | null = null;

  try {
    const [fetchedGroup, fetchedEntries, logsRes] = await Promise.all([
      fetchGroup(groupId, true),
      fetchConfigs(groupId, { includeDeleted }),
      fetchGroupLogs(groupId, { page: 1, limit: 50 }),
    ]);

    group = fetchedGroup;
    entries = fetchedEntries;
    logs = logsRes.items;

    if (!fetchedGroup.isDeleted) {
      const mapRes = await fetchGroupMap(groupId);
      resolvedMap = mapRes.config;
    }
  } catch (err) {
    fetchError =
      err instanceof Error ? err.message : 'Group not found or service unavailable';
  }

  if (fetchError || !group) {
    return (
      <div className="space-y-3">
        <Button
          variant="ghost"
          size="xs"
          nativeButton={false}
          render={<Link href="/groups" />}
          className="-ml-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" />
          Back to Groups
        </Button>
        <ServiceBanner
          title="Could not load configuration group"
          message={fetchError ?? 'Group not found'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="xs"
            nativeButton={false}
            render={<Link href="/groups" />}
            className="-ml-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            Groups
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {group.name}
            </h1>
            <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {group.slug}
            </span>
            {group.isDeleted && (
              <Badge
                variant="outline"
                className="h-5 border-destructive/30 bg-destructive/10 px-1.5 text-[10px] text-destructive"
              >
                Soft Deleted
              </Badge>
            )}
          </div>
          {group.description && (
            <p className="text-xs text-muted-foreground">{group.description}</p>
          )}
        </div>
      </div>

      <GroupDetailClient
        group={group}
        entries={entries}
        resolvedMap={resolvedMap}
        logs={logs}
        includeDeleted={includeDeleted}
      />
    </div>
  );
}

import type { Metadata } from 'next';
import { LogsFilters } from '@/components/logs-filters';
import { LogsTable } from '@/components/logs-table';
import { ServiceBanner } from '@/components/service-banner';
import { fetchGroups, fetchLogs } from '@/lib/api';
import type { ConfigGroup, LogAction, LogEntityType, PaginatedLogs } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Audit Logs',
};

export const dynamic = 'force-dynamic';

const VALID_ENTITY_TYPES: LogEntityType[] = ['group', 'config'];
const VALID_ACTIONS: LogAction[] = ['create', 'update', 'soft_delete', 'restore'];

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{
    groupId?: string;
    entityType?: string;
    action?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const entityType = VALID_ENTITY_TYPES.includes(params.entityType as LogEntityType)
    ? (params.entityType as LogEntityType)
    : undefined;
  const action = VALID_ACTIONS.includes(params.action as LogAction)
    ? (params.action as LogAction)
    : undefined;

  let groups: ConfigGroup[] = [];
  let logsRes: PaginatedLogs = {
    items: [],
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  };
  let fetchError: string | null = null;

  try {
    const [g, l] = await Promise.all([
      fetchGroups({ includeDeleted: true }),
      fetchLogs({
        groupId: params.groupId,
        entityType,
        action,
        page,
        limit: 25,
      }),
    ]);
    groups = g;
    logsRes = l;
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Failed to load audit logs';
  }

  const groupNameById = Object.fromEntries(groups.map((g) => [g.id, g.name]));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          Audit Logs
        </h1>
        <p className="text-xs text-muted-foreground">
          Immutable change snapshots across all groups and keys. Actor field stays empty until auth is wired.
        </p>
      </div>

      {fetchError && <ServiceBanner message={fetchError} />}

      <LogsFilters
        groups={groups}
        page={logsRes.page}
        totalPages={logsRes.totalPages}
        total={logsRes.total}
      />

      <div className="glass-surface overflow-hidden rounded-lg">
        <LogsTable logs={logsRes.items} groupNameById={groupNameById} />
      </div>
    </div>
  );
}

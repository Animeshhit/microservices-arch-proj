import type { Metadata } from 'next';
import { GroupsManager } from '@/components/groups-manager';
import { ServiceBanner } from '@/components/service-banner';
import { fetchGroups } from '@/lib/api';
import type { ConfigGroup } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Groups',
};

export const dynamic = 'force-dynamic';

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ includeDeleted?: string; search?: string }>;
}) {
  const params = await searchParams;
  const includeDeleted = params.includeDeleted === 'true';
  const search = params.search ?? '';

  let groups: ConfigGroup[] = [];
  let fetchError: string | null = null;

  try {
    groups = await fetchGroups({ includeDeleted, search });
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Failed to load groups';
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          Configuration Groups
        </h1>
        <p className="text-xs text-muted-foreground">
          Create, edit, soft-delete, and restore groups that map microservice key-value pairs.
        </p>
      </div>

      {fetchError && <ServiceBanner message={fetchError} />}

      <GroupsManager
        groups={groups}
        includeDeleted={includeDeleted}
        initialSearch={search}
      />
    </div>
  );
}

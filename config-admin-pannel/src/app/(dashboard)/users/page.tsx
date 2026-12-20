import { ServiceBanner } from '@/components/service-banner';
import { UsersServicesManager } from '@/components/users-services-manager';
import { fetchServicesHealth, fetchUsersAndServices } from '@/lib/api';
import { getAdminEmail, getSessionUser, isAdminWriter } from '@/lib/auth';
import type { AuthUserRecord, ServicesHealthResponse, UsersSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';

const EMPTY_SUMMARY: UsersSummary = {
  totalUsers: 0,
  activeUsers: 0,
  deletedUsers: 0,
  totalServices: 0,
  activeServices: 0,
  inactiveServices: 0,
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ includeDeleted?: string }>;
}) {
  const user = await getSessionUser();
  const adminEmail = getAdminEmail();

  if (!user || !isAdminWriter(user.email)) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          Users &amp; Services
        </h1>
        <ServiceBanner
          message={`Admin access required. Please sign in as ${adminEmail} to register accounts, view all users/services, or manage statuses.`}
        />
      </div>
    );
  }

  const sp = await searchParams;
  const includeDeleted = sp.includeDeleted === 'true';

  let accounts: AuthUserRecord[] = [];
  let summary: UsersSummary = EMPTY_SUMMARY;
  let health: ServicesHealthResponse | null = null;
  let fetchError: string | null = null;

  try {
    const [usersRes, healthRes] = await Promise.all([
      fetchUsersAndServices({ includeDeleted }),
      fetchServicesHealth(),
    ]);
    accounts = usersRes.items;
    summary = usersRes.summary;
    health = healthRes;
  } catch (err) {
    fetchError =
      err instanceof Error ? err.message : 'Failed to load users and services';
  }

  return (
    <div className="space-y-4">
      {fetchError && <ServiceBanner message={fetchError} />}
      <UsersServicesManager
        accounts={accounts}
        summary={summary}
        health={health}
        includeDeleted={includeDeleted}
        adminEmail={adminEmail}
      />
    </div>
  );
}

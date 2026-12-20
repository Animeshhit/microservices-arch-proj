import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { getServiceStatus } from '@/lib/api';
import { getSessionUser, isAdminWriter } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const status = await getServiceStatus();

  return (
    <AppShell
      status={status}
      user={user}
      canWrite={isAdminWriter(user.email)}
    >
      {children}
    </AppShell>
  );
}

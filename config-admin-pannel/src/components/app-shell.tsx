'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Database,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { logoutAction } from '@/app/actions';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { ThemeToggle } from '@/components/theme-toggle';
import type { ServiceStatus, SessionUser } from '@/lib/types';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Overview',
    icon: LayoutDashboard,
    match: (p) => p === '/',
  },
  {
    href: '/groups',
    label: 'Groups',
    icon: FolderKanban,
    match: (p) => p === '/groups' || p.startsWith('/groups/'),
  },
  {
    href: '/logs',
    label: 'Audit Logs',
    icon: ScrollText,
    match: (p) => p === '/logs' || p.startsWith('/logs/'),
  },
  {
    href: '/users',
    label: 'Users & Services',
    icon: Users,
    match: (p) => p === '/users' || p.startsWith('/users/'),
  },
];

function SidebarContent({
  status,
  user,
  canWrite,
  pathname,
  onNavigate,
}: {
  status: ServiceStatus;
  user: SessionUser;
  canWrite: boolean;
  pathname: string;
  onNavigate?: () => void;
}) {
  const isHealthy = status.online && status.dbConnected;

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-12 shrink-0 items-center gap-2.5 px-3.5">
        <div className="flex size-7 items-center justify-center rounded-md border border-border bg-foreground text-background shadow-xs">
          <SlidersHorizontal className="size-3.5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold tracking-tight">
              Config Admin
            </span>
            <span className="rounded border border-border px-1 py-px font-mono text-[9px] text-muted-foreground">
              v1
            </span>
          </div>
          <p className="truncate text-[10px] text-muted-foreground">
            Control Plane
          </p>
        </div>
      </div>

      <Separator className="opacity-70" />

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 p-2" aria-label="Main navigation">
        <p className="px-2 pb-1 pt-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                'flex h-8 items-center gap-2 rounded-md px-2.5 text-[12.5px] font-medium transition-colors',
                active
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/10%)] ring-1 ring-border/70'
                  : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground'
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <Separator className="opacity-70" />

      {/* Service Status & User Footer */}
      <div className="space-y-2 p-2.5">
        <div className="rounded-md border border-border/80 bg-background/45 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  isHealthy
                    ? 'bg-emerald-500'
                    : status.online
                      ? 'bg-amber-500'
                      : 'bg-destructive'
                )}
              />
              {isHealthy
                ? 'Connected'
                : status.online
                  ? 'DB Degraded'
                  : 'Offline'}
            </span>
            <Database className="size-3 text-muted-foreground" />
          </div>
          <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
            {status.baseUrl}
          </p>
        </div>

        <div className="rounded-md border border-border/80 bg-background/45 p-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-foreground">
                {user.name}
              </p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                {user.email}
              </p>
            </div>
            <span className="shrink-0 rounded border border-border px-1 py-px font-mono text-[9px] text-muted-foreground">
              {canWrite ? 'admin' : 'read'}
            </span>
          </div>
          <form action={logoutAction} className="mt-2">
            <Button
              type="submit"
              variant="outline"
              size="xs"
              className="w-full justify-center gap-1.5 text-[10.5px]"
            >
              <LogOut className="size-3" />
              Sign out
            </Button>
          </form>
        </div>

        <div className="flex items-center justify-between px-1">
          <span className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
            <Activity className="size-3" />
            admin-service
          </span>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  status,
  user,
  canWrite,
  children,
}: {
  status: ServiceStatus;
  user: SessionUser;
  canWrite: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const pageLabel = pathname === '/'
    ? 'Overview'
    : pathname.startsWith('/groups/')
      ? 'Group Configuration'
      : pathname === '/groups'
        ? 'Groups'
        : pathname.startsWith('/logs')
          ? 'Audit Logs'
          : pathname.startsWith('/users')
            ? 'Users & Services'
            : 'Config Admin';

  return (
    <div className="flex min-h-screen w-full">
      {/* Desktop Sidebar */}
      <aside className="glass-sidebar sticky top-0 hidden h-screen w-56 shrink-0 lg:block">
        <SidebarContent
          status={status}
          user={user}
          canWrite={canWrite}
          pathname={pathname}
        />
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-header sticky top-0 z-30 flex h-11 shrink-0 items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden"
                    aria-label="Open navigation menu"
                  />
                }
              >
                <Menu className="size-4" />
              </SheetTrigger>
              <SheetContent side="left" className="w-60 p-0">
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <SidebarContent
                  status={status}
                  user={user}
                  canWrite={canWrite}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            <span className="truncate text-xs font-medium tracking-tight text-foreground">
              {pageLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-md border border-border/80 bg-background/50 px-2 py-0.5 font-mono text-[10.5px] text-muted-foreground sm:flex">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  status.online && status.dbConnected
                    ? 'bg-emerald-500'
                    : status.online
                      ? 'bg-amber-500'
                      : 'bg-destructive'
                )}
              />
              {status.online && status.dbConnected ? 'MongoDB Ready' : status.online ? 'MongoDB Down' : 'API Unreachable'}
            </span>
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-3 sm:p-5">
          {children}
        </main>
      </div>
    </div>
  );
}

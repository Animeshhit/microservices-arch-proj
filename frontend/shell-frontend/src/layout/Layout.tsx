import { NavLink, Outlet } from 'react-router-dom';
import { Home, Layers, LogOut } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useRemotes } from '../remotes/RemotesContext';
import { ThemeToggle } from '../theme/ThemeToggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NavSkeleton } from '@/components/skeletons';
import { cn } from '@/lib/utils';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
    isActive
      ? 'bg-primary/10 text-primary before:bg-interactive before:absolute before:top-2 before:bottom-2 before:left-0 before:w-0.5 before:rounded-full'
      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
  );

function initials(name: string | undefined, email: string | undefined): string {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Layout() {
  const { user, logout } = useAuth();
  const { remotes, ready, error } = useRemotes();
  const visible = remotes.filter(
    (r) => !r.requiredRoles || (!!user && r.requiredRoles.includes(user.role))
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-card sheen flex h-14 items-center justify-between border-b px-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
        <div className="flex items-center gap-2 font-semibold">
          <span className="gloss bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <Layers className="size-4" />
          </span>
          Dashboard
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="hover:ring-interactive/60 focus-visible:ring-ring rounded-full outline-none transition-shadow hover:ring-2 focus-visible:ring-2"
              >
                <Avatar>
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                    {initials(user?.name, user?.email)}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="space-y-1">
                <div className="truncate text-sm font-medium">{user?.email}</div>
                <Badge variant="secondary">{user?.role}</Badge>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={logout}>
                <LogOut className="size-4" /> Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label="Apps"
          className="bg-card flex gap-1 overflow-x-auto border-b p-3 md:w-56 md:flex-col md:border-r md:border-b-0"
        >
          <NavLink to="/" end className={linkClass}>
            <Home className="size-4" /> Home
          </NavLink>
          {!ready && <NavSkeleton />}
          {visible.map((r) => (
            <NavLink key={r.name} to={`/apps/${r.name}`} className={linkClass}>
              <Layers className="size-4" /> {r.label}
            </NavLink>
          ))}
          {error && <span className="text-destructive px-3 text-xs">{error}</span>}
        </nav>
        <main className="min-w-0 flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

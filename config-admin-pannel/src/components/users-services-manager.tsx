'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { startTopLoader } from '@/components/top-loader';
import {
  Activity,
  Database,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  registerAccountAction,
  restoreUserAction,
  softDeleteUserAction,
  updateAccountAction,
  updateServiceStatusAction,
} from '@/app/actions';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDateTime, formatUptime } from '@/lib/format';
import type {
  AccountStatus,
  AuthUserRecord,
  ServicesHealthResponse,
  UsersSummary,
} from '@/lib/types';

function statusBadgeVariant(status: AccountStatus): 'default' | 'secondary' | 'destructive' {
  if (status === 'active') return 'default';
  if (status === 'inactive') return 'secondary';
  return 'destructive';
}

export function UsersServicesManager({
  accounts,
  summary,
  health,
  includeDeleted,
  adminEmail,
}: {
  accounts: AuthUserRecord[];
  summary: UsersSummary;
  health: ServicesHealthResponse | null;
  includeDeleted: boolean;
  adminEmail: string;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  // Register dialog
  const [registerOpen, setRegisterOpen] = React.useState(false);
  const [regRole, setRegRole] = React.useState<'service' | 'user'>('service');
  const [regName, setRegName] = React.useState('');
  const [regEmail, setRegEmail] = React.useState('');
  const [regPassword, setRegPassword] = React.useState('');
  const [regServiceUrl, setRegServiceUrl] = React.useState('');

  // Edit dialog
  const [editing, setEditing] = React.useState<AuthUserRecord | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editEmail, setEditEmail] = React.useState('');
  const [editPassword, setEditPassword] = React.useState('');
  const [editServiceUrl, setEditServiceUrl] = React.useState('');

  // Soft delete dialog (normal users only)
  const [deleting, setDeleting] = React.useState<AuthUserRecord | null>(null);

  const normalizedSearch = search.trim().toLowerCase();

  const serviceAccounts = React.useMemo(() => {
    return accounts
      .filter((a) => a.role === 'service')
      .filter(
        (a) =>
          !normalizedSearch ||
          a.name.toLowerCase().includes(normalizedSearch) ||
          a.email.toLowerCase().includes(normalizedSearch)
      );
  }, [accounts, normalizedSearch]);

  const userAccounts = React.useMemo(() => {
    return accounts
      .filter((a) => a.role !== 'service')
      .filter(
        (a) =>
          !normalizedSearch ||
          a.name.toLowerCase().includes(normalizedSearch) ||
          a.email.toLowerCase().includes(normalizedSearch)
      );
  }, [accounts, normalizedSearch]);

  function openRegister(defaultRole: 'service' | 'user') {
    setRegRole(defaultRole);
    setRegName('');
    setRegEmail('');
    setRegPassword('');
    setRegServiceUrl('');
    setRegisterOpen(true);
  }

  function openEdit(account: AuthUserRecord) {
    setEditing(account);
    setEditName(account.name);
    setEditEmail(account.email);
    setEditPassword('');
    setEditServiceUrl(account.serviceUrl ?? '');
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim() || regPassword.length < 6) {
      toast.error('Name, valid email, and password (min 6 chars) are required.');
      return;
    }

    setBusy(true);
    const res = await registerAccountAction({
      role: regRole,
      name: regName,
      email: regEmail,
      password: regPassword,
      serviceUrl: regRole === 'service' ? regServiceUrl : undefined,
    });
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Failed to register account');
      return;
    }

    toast.success(
      regRole === 'service'
        ? `Service "${res.data?.name}" registered`
        : `User "${res.data?.name}" registered`
    );
    setRegisterOpen(false);
    router.refresh();
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (!editName.trim() || !editEmail.trim()) {
      toast.error('Name and email are required.');
      return;
    }
    if (editPassword && editPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    const res = await updateAccountAction(editing.id, {
      name: editName,
      email: editEmail,
      password: editPassword || undefined,
      serviceUrl: editing.role === 'service' ? editServiceUrl || null : undefined,
    });
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Failed to update account');
      return;
    }

    toast.success(`Updated "${res.data?.name}"`);
    setEditing(null);
    router.refresh();
  }

  async function handleStatusChange(service: AuthUserRecord, status: AccountStatus) {
    setBusy(true);
    const res = await updateServiceStatusAction(service.id, status);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Failed to update service status');
      return;
    }

    toast.success(`"${service.name}" status set to ${status}`);
    router.refresh();
  }

  async function handleSoftDelete() {
    if (!deleting) return;
    setBusy(true);
    const res = await softDeleteUserAction(deleting.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Failed to delete user');
      return;
    }

    toast.success(`Soft deleted user "${deleting.name}"`);
    setDeleting(null);
    router.refresh();
  }

  async function handleRestore(user: AuthUserRecord) {
    setBusy(true);
    const res = await restoreUserAction(user.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Failed to restore user');
      return;
    }

    toast.success(`Restored user "${user.name}"`);
    router.refresh();
  }

  function handleToggleIncludeDeleted(checked: boolean) {
    const params = new URLSearchParams();
    if (checked) params.set('includeDeleted', 'true');
    startTopLoader();
    router.push(params.toString() ? `/users?${params.toString()}` : '/users');
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Users &amp; Services
          </h1>
          <p className="text-xs text-muted-foreground">
            Register microservices and users, monitor live service health &amp; DB connections, and manage credentials.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.refresh()}
            className="text-xs"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => openRegister('service')}
            className="text-xs"
          >
            <Plus className="size-3.5" />
            Register Account
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Total Services</span>
            <Server className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight">
            {health ? health.totalServices : summary.totalServices}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {summary.totalServices} registered credential{summary.totalServices === 1 ? '' : 's'}
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Services Online</span>
            <Activity className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight">
            {health ? `${health.onlineServices}/${health.totalServices}` : '—'}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {summary.activeServices} active / {summary.inactiveServices} inactive
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>DB Connections</span>
            <Database className="size-3.5" />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
            <span
              className={`size-2 rounded-full ${
                health?.authDbConnected ? 'bg-emerald-500' : 'bg-destructive'
              }`}
            />
            {health
              ? `${health.dbConnectedServices}/${health.totalServices} Connected`
              : 'Unavailable'}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            Auth Postgres: {health?.authDbConnected ? 'Connected' : 'Disconnected'}
          </p>
        </div>

        <div className="glass-surface rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Total Users</span>
            <Users className="size-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight">
            {summary.totalUsers}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {summary.activeUsers} active / {summary.deletedUsers} deleted
          </p>
        </div>
      </div>

      {/* Live Microservice Health & DB Status */}
      {health && (
        <section className="glass-surface overflow-hidden rounded-lg">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <h2 className="text-xs font-semibold tracking-tight">
              Live Service Status &amp; DB Connections
            </h2>
            <span className="font-mono text-[10px] text-muted-foreground">
              Checked {formatDateTime(health.checkedAt)}
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[11px]">Service</TableHead>
                <TableHead className="text-[11px]">Endpoint</TableHead>
                <TableHead className="text-[11px]">Status</TableHead>
                <TableHead className="text-[11px]">Database</TableHead>
                <TableHead className="text-[11px]">Uptime</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {health.services.map((svc) => (
                <TableRow key={`${svc.name}-${svc.url}`}>
                  <TableCell className="text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <span>{svc.name}</span>
                      <Badge variant="outline" className="text-[9.5px] font-mono">
                        {svc.source}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {svc.url}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        className={`size-1.5 rounded-full ${
                          svc.online && svc.dbConnected
                            ? 'bg-emerald-500'
                            : svc.online
                              ? 'bg-amber-500'
                              : 'bg-destructive'
                        }`}
                      />
                      {svc.statusLabel}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={svc.dbConnected ? 'default' : 'destructive'}
                      className="text-[10px]"
                    >
                      {svc.dbConnected ? 'connected' : 'disconnected'}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {svc.online ? formatUptime(svc.uptime) : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {/* Search & Soft-Deleted Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            checked={includeDeleted}
            onCheckedChange={handleToggleIncludeDeleted}
          />
          Show deleted users
        </label>
      </div>

      {/* Tabs for Services & Users */}
      <Tabs defaultValue="services" className="space-y-3">
        <TabsList>
          <TabsTrigger value="services" className="text-xs">
            Service Accounts ({serviceAccounts.length})
          </TabsTrigger>
          <TabsTrigger value="users" className="text-xs">
            Users ({userAccounts.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="services" className="glass-surface overflow-hidden rounded-lg">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <p className="text-xs text-muted-foreground">
              Service credentials authenticate microservices with <code className="font-mono text-[11px]">POST /v1/auth/login</code>. Control availability with <strong>Status</strong>.
            </p>
            <Button size="xs" variant="outline" onClick={() => openRegister('service')}>
              <Plus className="size-3" />
              Add Service
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[11px]">Service Name</TableHead>
                <TableHead className="text-[11px]">Login Email</TableHead>
                <TableHead className="text-[11px]">Health URL</TableHead>
                <TableHead className="text-[11px]">Status</TableHead>
                <TableHead className="text-[11px]">Updated</TableHead>
                <TableHead className="text-right text-[11px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {serviceAccounts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No microservice accounts registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                serviceAccounts.map((svc) => (
                  <TableRow key={svc.id}>
                    <TableCell className="text-xs font-medium">{svc.name}</TableCell>
                    <TableCell className="font-mono text-[11px]">{svc.email}</TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {svc.serviceUrl ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={svc.status}
                        onValueChange={(value) => {
                          if (value === 'active' || value === 'inactive' || value === 'disabled') {
                            void handleStatusChange(svc, value);
                          }
                        }}
                        disabled={busy}
                      >
                        <SelectTrigger className="h-7 w-28 text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">active</SelectItem>
                          <SelectItem value="inactive">inactive</SelectItem>
                          <SelectItem value="disabled">disabled</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="font-mono text-[10.5px] text-muted-foreground">
                      {formatDateTime(svc.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => openEdit(svc)}
                        aria-label={`Edit ${svc.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="users" className="glass-surface overflow-hidden rounded-lg">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <p className="text-xs text-muted-foreground">
              Users can log in to the panel (read-only unless <code className="font-mono text-[11px]">{adminEmail}</code>). Normal users support soft delete &amp; restore.
            </p>
            <Button size="xs" variant="outline" onClick={() => openRegister('user')}>
              <Plus className="size-3" />
              Add User
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[11px]">Name</TableHead>
                <TableHead className="text-[11px]">Email</TableHead>
                <TableHead className="text-[11px]">Role</TableHead>
                <TableHead className="text-[11px]">State</TableHead>
                <TableHead className="text-[11px]">Updated</TableHead>
                <TableHead className="text-right text-[11px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {userAccounts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No users found.
                  </TableCell>
                </TableRow>
              ) : (
                userAccounts.map((user) => {
                  const isPrimaryAdmin = user.email.toLowerCase() === adminEmail.toLowerCase();
                  return (
                    <TableRow
                      key={user.id}
                      className={user.isDeleted ? 'opacity-60' : undefined}
                    >
                      <TableCell className="text-xs font-medium">{user.name}</TableCell>
                      <TableCell className="font-mono text-[11px]">{user.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {user.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {user.isDeleted ? (
                          <Badge variant="destructive" className="text-[10px]">
                            deleted
                          </Badge>
                        ) : (
                          <Badge variant={statusBadgeVariant(user.status)} className="text-[10px]">
                            {user.status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[10.5px] text-muted-foreground">
                        {formatDateTime(user.updatedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => openEdit(user)}
                            aria-label={`Edit ${user.name}`}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          {!isPrimaryAdmin &&
                            (user.isDeleted ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => void handleRestore(user)}
                                aria-label={`Restore ${user.name}`}
                              >
                                <RotateCcw className="size-3.5" />
                              </Button>
                            ) : (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => setDeleting(user)}
                                aria-label={`Soft delete ${user.name}`}
                              >
                                <Trash2 className="size-3.5 text-destructive" />
                              </Button>
                            ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>

      {/* Register Dialog */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Register Account</DialogTitle>
            <DialogDescription>
              Create a new microservice credential or user login. Requires your admin token.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reg-role" className="text-xs">
                Account Type
              </Label>
              <Select
                value={regRole}
                onValueChange={(value) => {
                  if (value === 'service' || value === 'user') setRegRole(value);
                }}
              >
                <SelectTrigger id="reg-role" className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="service">Microservice (service)</SelectItem>
                  <SelectItem value="user">Normal User (user)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-name" className="text-xs">
                {regRole === 'service' ? 'Service Name' : 'Name / Username'}
              </Label>
              <Input
                id="reg-name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder={regRole === 'service' ? 'payment-service' : 'Jane Doe'}
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email" className="text-xs">
                Email
              </Label>
              <Input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder={
                  regRole === 'service' ? 'payment@service.local' : 'user@company.com'
                }
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password" className="text-xs">
                Password
              </Label>
              <Input
                id="reg-password"
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-8 text-xs"
                minLength={6}
                required
              />
            </div>

            {regRole === 'service' && (
              <div className="space-y-1.5">
                <Label htmlFor="reg-url" className="text-xs">
                  Service Health Base URL (optional)
                </Label>
                <Input
                  id="reg-url"
                  value={regServiceUrl}
                  onChange={(e) => setRegServiceUrl(e.target.value)}
                  placeholder="http://127.0.0.1:3004"
                  className="h-8 font-mono text-xs"
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRegisterOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? 'Registering...' : 'Register'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Account</DialogTitle>
            <DialogDescription>
              Update name, email, or reset password. Leave password blank to keep it unchanged.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name" className="text-xs">
                {editing?.role === 'service' ? 'Service Name' : 'Name / Username'}
              </Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-email" className="text-xs">
                Email
              </Label>
              <Input
                id="edit-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                disabled={editing?.email.toLowerCase() === adminEmail.toLowerCase()}
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-password" className="text-xs">
                New Password (optional)
              </Label>
              <Input
                id="edit-password"
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Leave blank to keep current password"
                className="h-8 text-xs"
              />
            </div>

            {editing?.role === 'service' && (
              <div className="space-y-1.5">
                <Label htmlFor="edit-url" className="text-xs">
                  Service Health Base URL (optional)
                </Label>
                <Input
                  id="edit-url"
                  value={editServiceUrl}
                  onChange={(e) => setEditServiceUrl(e.target.value)}
                  placeholder="http://127.0.0.1:3004"
                  className="h-8 font-mono text-xs"
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Soft Delete Confirmation Dialog */}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Soft Delete User?</AlertDialogTitle>
            <AlertDialogDescription>
              This disables login for <strong>{deleting?.email}</strong> while keeping the record recoverable. You can restore this user anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSoftDelete()} disabled={busy}>
              Soft Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

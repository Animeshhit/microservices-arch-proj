'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTopLoader } from '@/components/top-loader';
import {
  ArrowUpRight,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  createGroupAction,
  restoreGroupAction,
  softDeleteGroupAction,
  updateGroupAction,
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { ActorLabel } from '@/components/actor-label';
import { formatDateTime } from '@/lib/format';
import type { ConfigGroup } from '@/lib/types';

export function GroupsManager({
  groups,
  includeDeleted,
  initialSearch = '',
}: {
  groups: ConfigGroup[];
  includeDeleted: boolean;
  initialSearch?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState(initialSearch);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ConfigGroup | null>(null);
  const [deleting, setDeleting] = React.useState<ConfigGroup | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [description, setDescription] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q)
    );
  }, [groups, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setDescription('');
    setDialogOpen(true);
  };

  const openEdit = (group: ConfigGroup) => {
    setEditing(group);
    setName(group.name);
    setSlug(group.slug);
    setDescription(group.description);
    setDialogOpen(true);
  };

  const handleToggleDeleted = (checked: boolean) => {
    const qs = new URLSearchParams();
    if (checked) qs.set('includeDeleted', 'true');
    startTopLoader();
    router.push(qs.toString() ? `/groups?${qs.toString()}` : '/groups');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Group name is required');
      return;
    }
    setBusy(true);
    const result = editing
      ? await updateGroupAction(editing.id, { name, slug, description })
      : await createGroupAction({ name, slug, description });
    setBusy(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Operation failed');
      return;
    }

    toast.success(editing ? 'Group updated' : 'Group created');
    setDialogOpen(false);
    router.refresh();
  };

  const handleSoftDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    const result = await softDeleteGroupAction(deleting.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error ?? 'Failed to soft delete group');
      return;
    }
    const count = result.data?.deletedConfigsCount ?? 0;
    toast.success(
      count > 0
        ? `Group soft-deleted (${count} config${count === 1 ? '' : 's'} cascaded)`
        : 'Group soft-deleted'
    );
    setDeleting(null);
    router.refresh();
  };

  const handleRestore = async (group: ConfigGroup) => {
    setBusy(true);
    const result = await restoreGroupAction(group.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error ?? 'Failed to restore group');
      return;
    }
    toast.success(`Restored "${group.name}"`);
    router.refresh();
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60 max-w-full">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter groups..."
              className="h-8 bg-background/60 pl-8 text-xs"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <Switch
              checked={includeDeleted}
              onCheckedChange={handleToggleDeleted}
            />
            Show deleted
          </label>
        </div>

        <Button size="sm" onClick={openCreate} className="text-xs">
          <Plus className="size-3.5" />
          New Group
        </Button>
      </div>

      {/* Table */}
      <div className="glass-surface overflow-hidden rounded-lg">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-xs font-medium text-foreground">No groups found</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Create a group to organize environment keys and default values.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-8 text-[11px] font-medium">Name</TableHead>
                  <TableHead className="h-8 text-[11px] font-medium">Slug</TableHead>
                  <TableHead className="h-8 text-[11px] font-medium">Description</TableHead>
                  <TableHead className="h-8 text-[11px] font-medium">Status</TableHead>
                  <TableHead className="h-8 text-[11px] font-medium">Updated</TableHead>
                  <TableHead className="h-8 text-right text-[11px] font-medium">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((group) => (
                  <TableRow
                    key={group.id}
                    className={group.isDeleted ? 'opacity-65' : undefined}
                  >
                    <TableCell className="py-2 text-xs font-medium">
                      {group.isDeleted ? (
                        <span>{group.name}</span>
                      ) : (
                        <Link
                          href={`/groups/${group.id}`}
                          className="inline-flex items-center gap-1 hover:underline underline-offset-2"
                        >
                          {group.name}
                          <ArrowUpRight className="size-3 text-muted-foreground" />
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="py-2 font-mono text-[11px] text-muted-foreground">
                      {group.slug}
                    </TableCell>
                    <TableCell className="max-w-xs truncate py-2 text-xs text-muted-foreground">
                      {group.description || '—'}
                    </TableCell>
                    <TableCell className="py-2">
                      <Badge
                        variant="outline"
                        className={
                          group.isDeleted
                            ? 'h-5 border-destructive/30 bg-destructive/10 px-1.5 text-[10px] text-destructive'
                            : 'h-5 px-1.5 text-[10px]'
                        }
                      >
                        {group.isDeleted ? 'Deleted' : 'Active'}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 whitespace-nowrap">
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {formatDateTime(group.updatedAt)}
                      </div>
                      {(group.updatedByName || group.updatedBy) && (
                        <div className="max-w-[180px] text-[10px] text-muted-foreground">
                          by <ActorLabel name={group.updatedByName} email={group.updatedBy} compact />
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {group.isDeleted ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={busy}
                            onClick={() => handleRestore(group)}
                          >
                            <RotateCcw className="size-3" />
                            Restore
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => openEdit(group)}
                              aria-label={`Edit ${group.name}`}
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDeleting(group)}
                              aria-label={`Soft delete ${group.name}`}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {editing ? 'Edit Group' : 'Create Group'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Groups map related configuration keys for a service or environment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="group-name" className="text-xs">
                Name
              </Label>
              <Input
                id="group-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Order Service"
                required
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="group-slug" className="text-xs">
                Slug <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="group-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="order-service"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="group-desc" className="text-xs">
                Description
              </Label>
              <Textarea
                id="group-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Runtime configuration and feature flags"
                rows={3}
                className="text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? 'Saving...' : editing ? 'Save Changes' : 'Create Group'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Soft Delete Confirm */}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm">
              Soft delete &ldquo;{deleting?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              This marks the group and its active config entries as deleted. Nothing
              is permanently removed and you can restore it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm">Cancel</AlertDialogCancel>
            <AlertDialogAction
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={handleSoftDelete}
            >
              {busy ? 'Deleting...' : 'Soft Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

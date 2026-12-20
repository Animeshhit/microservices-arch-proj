'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ActorLabel } from '@/components/actor-label';
import { formatActor, formatDateTime } from '@/lib/format';
import type { ConfigLog, LogAction } from '@/lib/types';

const ACTION_LABELS: Record<LogAction, string> = {
  create: 'Create',
  update: 'Update',
  soft_delete: 'Soft Delete',
  restore: 'Restore',
};

function actionBadgeClass(action: LogAction): string {
  switch (action) {
    case 'create':
      return 'border-border bg-secondary text-foreground';
    case 'update':
      return 'border-border bg-background/70 text-foreground';
    case 'soft_delete':
      return 'border-destructive/30 bg-destructive/10 text-destructive';
    case 'restore':
      return 'border-border bg-muted text-foreground';
  }
}

export function LogsTable({
  logs,
  groupNameById,
  showGroupColumn = true,
  emptyMessage = 'No audit log entries recorded yet.',
}: {
  logs: ConfigLog[];
  groupNameById?: Record<string, string>;
  showGroupColumn?: boolean;
  emptyMessage?: string;
}) {
  const [selected, setSelected] = React.useState<ConfigLog | null>(null);

  if (logs.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-8 text-[11px] font-medium">Action</TableHead>
              <TableHead className="h-8 text-[11px] font-medium">Entity</TableHead>
              {showGroupColumn && (
                <TableHead className="h-8 text-[11px] font-medium">Group</TableHead>
              )}
              <TableHead className="h-8 text-[11px] font-medium">Actor</TableHead>
              <TableHead className="h-8 text-[11px] font-medium">Updated At</TableHead>
              <TableHead className="h-8 w-16 text-right text-[11px] font-medium">
                Diff
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => (
              <TableRow key={log.id} className="text-xs">
                <TableCell className="py-2">
                  <Badge
                    variant="outline"
                    className={`h-5 px-1.5 text-[10px] font-medium ${actionBadgeClass(log.action)}`}
                  >
                    {ACTION_LABELS[log.action]}
                  </Badge>
                </TableCell>
                <TableCell className="py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded border border-border/80 bg-muted/60 px-1 py-px font-mono text-[10px] text-muted-foreground">
                      {log.entityType}
                    </span>
                    {log.configKey && (
                      <span className="font-mono text-[11.5px] font-medium text-foreground">
                        {log.configKey}
                      </span>
                    )}
                  </div>
                </TableCell>
                {showGroupColumn && (
                  <TableCell className="py-2">
                    <Link
                      href={`/groups/${log.groupId}`}
                      className="font-mono text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {groupNameById?.[log.groupId] ?? `${log.groupId.slice(0, 8)}…`}
                    </Link>
                  </TableCell>
                )}
                <TableCell className="max-w-[220px] py-2">
                  <ActorLabel name={log.updatedByName} email={log.updatedBy} />
                </TableCell>
                <TableCell className="py-2 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatDateTime(log.updatedAt)}
                </TableCell>
                <TableCell className="py-2 text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setSelected(log)}
                    aria-label="Inspect change diff"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              Change Snapshot
              {selected && (
                <Badge
                  variant="outline"
                  className={`h-5 px-1.5 text-[10px] ${actionBadgeClass(selected.action)}`}
                >
                  {ACTION_LABELS[selected.action]}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px]">
              {selected
                ? `${selected.entityType}${selected.configKey ? ` · ${selected.configKey}` : ''} · ${formatDateTime(selected.updatedAt)} · actor: ${formatActor(selected.updatedByName, selected.updatedBy)}${selected.updatedByName && selected.updatedBy ? ` <${selected.updatedBy}>` : ''}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Before</p>
                <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  {selected.changes.before
                    ? JSON.stringify(selected.changes.before, null, 2)
                    : 'null'}
                </pre>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">After</p>
                <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  {selected.changes.after
                    ? JSON.stringify(selected.changes.after, null, 2)
                    : 'null'}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

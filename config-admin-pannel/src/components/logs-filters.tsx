'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { startTopLoader } from '@/components/top-loader';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ConfigGroup } from '@/lib/types';

export function LogsFilters({
  groups,
  page,
  totalPages,
  total,
}: {
  groups: ConfigGroup[];
  page: number;
  totalPages: number;
  total: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentGroup = searchParams.get('groupId') ?? 'all';
  const currentEntity = searchParams.get('entityType') ?? 'all';
  const currentAction = searchParams.get('action') ?? 'all';

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== 'page') {
      next.delete('page');
    }
    const qs = next.toString();
    startTopLoader();
    router.push(qs ? `/logs?${qs}` : '/logs');
  };

  const hasFilters =
    currentGroup !== 'all' || currentEntity !== 'all' || currentAction !== 'all';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={currentGroup}
          onValueChange={(v) => updateParam('groupId', v)}
        >
          <SelectTrigger size="sm" className="w-40 text-xs">
            <SelectValue placeholder="All groups" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All groups</SelectItem>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id} className="text-xs">
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={currentEntity}
          onValueChange={(v) => updateParam('entityType', v)}
        >
          <SelectTrigger size="sm" className="w-32 text-xs">
            <SelectValue placeholder="All entities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All entities</SelectItem>
            <SelectItem value="group" className="text-xs">Group</SelectItem>
            <SelectItem value="config" className="text-xs">Config</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={currentAction}
          onValueChange={(v) => updateParam('action', v)}
        >
          <SelectTrigger size="sm" className="w-36 text-xs">
            <SelectValue placeholder="All actions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All actions</SelectItem>
            <SelectItem value="create" className="text-xs">Create</SelectItem>
            <SelectItem value="update" className="text-xs">Update</SelectItem>
            <SelectItem value="soft_delete" className="text-xs">Soft Delete</SelectItem>
            <SelectItem value="restore" className="text-xs">Restore</SelectItem>
          </SelectContent>
        </Select>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              startTopLoader();
              router.push('/logs');
            }}
            className="text-xs text-muted-foreground"
          >
            <X className="size-3" />
            Clear
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="font-mono">
          {total} total · page {page}/{totalPages}
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-3" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            disabled={page >= totalPages}
            onClick={() => updateParam('page', String(page + 1))}
            aria-label="Next page"
          >
            <ChevronRight className="size-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

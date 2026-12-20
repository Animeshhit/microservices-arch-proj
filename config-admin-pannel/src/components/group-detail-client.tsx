'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { startTopLoader } from '@/components/top-loader';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  ClipboardPaste,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  bulkUpsertConfigsAction,
  createConfigAction,
  restoreConfigAction,
  softDeleteConfigAction,
  updateConfigAction,
} from '@/app/actions';
import { ActorLabel } from '@/components/actor-label';
import { CopyButton } from '@/components/copy-button';
import { LogsTable } from '@/components/logs-table';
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
import { Textarea } from '@/components/ui/textarea';
import {
  detectValueKind,
  formatDateTime,
  formatValuePreview,
  looksSecret,
  mapToDotEnv,
  parsePastedConfig,
  parseTypedValue,
  type ValueKind,
  valueToInputString,
} from '@/lib/format';
import type { ConfigEntry, ConfigGroup, ConfigLog, ConfigValue } from '@/lib/types';

const VALUE_KIND_OPTIONS: { value: ValueKind; label: string }[] = [
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'json', label: 'JSON' },
  { value: 'null', label: 'Null' },
];

function TypedValueInput({
  id,
  label,
  kind,
  raw,
  onKindChange,
  onRawChange,
  placeholder,
}: {
  id: string;
  label: string;
  kind: ValueKind;
  raw: string;
  onKindChange: (next: ValueKind) => void;
  onRawChange: (next: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs">
          {label}
        </Label>
        <Select
          value={kind}
          onValueChange={(v) => {
            if (!v) return;
            const next = v as ValueKind;
            onKindChange(next);
            if (next === 'boolean' && raw !== 'true' && raw !== 'false') {
              onRawChange('true');
            }
          }}
        >
          <SelectTrigger size="sm" className="h-6 w-24 px-2 text-[11px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VALUE_KIND_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {kind === 'null' ? (
        <div className="flex h-8 items-center rounded-md border border-dashed border-border bg-muted/40 px-2.5 font-mono text-[11px] text-muted-foreground">
          null (unset — falls back to defaultValue if present)
        </div>
      ) : kind === 'boolean' ? (
        <Select value={raw === 'false' ? 'false' : 'true'} onValueChange={(v) => v && onRawChange(v)}>
          <SelectTrigger id={id} size="sm" className="h-8 w-full font-mono text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="true" className="font-mono text-xs">true</SelectItem>
            <SelectItem value="false" className="font-mono text-xs">false</SelectItem>
          </SelectContent>
        </Select>
      ) : kind === 'json' ? (
        <Textarea
          id={id}
          value={raw}
          onChange={(e) => onRawChange(e.target.value)}
          placeholder='{"enabled": true}'
          rows={3}
          className="font-mono text-[11.5px]"
        />
      ) : (
        <Input
          id={id}
          type={kind === 'number' ? 'number' : 'text'}
          step={kind === 'number' ? 'any' : undefined}
          value={raw}
          onChange={(e) => onRawChange(e.target.value)}
          placeholder={placeholder}
          className="h-8 font-mono text-xs"
        />
      )}
    </div>
  );
}

export function GroupDetailClient({
  group,
  entries,
  resolvedMap,
  logs,
  includeDeleted,
}: {
  group: ConfigGroup;
  entries: ConfigEntry[];
  resolvedMap: Record<string, ConfigValue>;
  logs: ConfigLog[];
  includeDeleted: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState('');
  const [revealed, setRevealed] = React.useState<Record<string, boolean>>({});
  const [mapFormat, setMapFormat] = React.useState<'json' | 'env'>('json');

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ConfigEntry | null>(null);
  const [deleting, setDeleting] = React.useState<ConfigEntry | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [pasteText, setPasteText] = React.useState('');
  const [secretOverrides, setSecretOverrides] = React.useState<Record<string, boolean>>({});

  const [key, setKey] = React.useState('');
  const [valueKind, setValueKind] = React.useState<ValueKind>('string');
  const [valueRaw, setValueRaw] = React.useState('');
  const [defaultKind, setDefaultKind] = React.useState<ValueKind>('null');
  const [defaultRaw, setDefaultRaw] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isSecret, setIsSecret] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (entry) =>
        entry.key.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
    );
  }, [entries, search]);

  const jsonMapText = React.useMemo(
    () => JSON.stringify(resolvedMap, null, 2),
    [resolvedMap]
  );
  const envMapText = React.useMemo(() => mapToDotEnv(resolvedMap), [resolvedMap]);

  const pasted = React.useMemo(() => parsePastedConfig(pasteText), [pasteText]);
  const existingKeys = React.useMemo(
    () => new Set(entries.filter((e) => !e.isDeleted).map((e) => e.key)),
    [entries]
  );
  const isSecretFor = (k: string) => secretOverrides[k] ?? looksSecret(k);

  const openPaste = () => {
    setPasteText('');
    setSecretOverrides({});
    setPasteOpen(true);
  };

  const handlePasteSubmit = async () => {
    if (pasted.items.length === 0) {
      toast.error('Paste at least one KEY=value line');
      return;
    }
    setBusy(true);
    const result = await bulkUpsertConfigsAction(
      group.id,
      pasted.items.map((it) => ({ ...it, isSecret: isSecretFor(it.key) }))
    );
    setBusy(false);

    if (!result.ok || !result.data) {
      toast.error(result.error ?? 'Failed to add keys');
      return;
    }
    const { created, updated, failed } = result.data;
    if (created.length + updated.length > 0) {
      toast.success(
        [created.length && `Added ${created.length}`, updated.length && `updated ${updated.length}`]
          .filter(Boolean)
          .join(', ')
      );
    }
    if (failed.length > 0) {
      toast.error(`${failed.length} failed: ${failed.map((f) => `${f.key} (${f.error})`).join('; ')}`);
      // Keep only the failed lines so the user can fix and retry.
      const failedKeys = new Set(failed.map((f) => f.key));
      setPasteText(
        pasted.items
          .filter((it) => failedKeys.has(it.key))
          .map((it) => `${it.key}=${typeof it.value === 'string' ? it.value : JSON.stringify(it.value)}`)
          .join('\n')
      );
    } else {
      setPasteOpen(false);
    }
    router.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setKey('');
    setValueKind('string');
    setValueRaw('');
    setDefaultKind('null');
    setDefaultRaw('');
    setDescription('');
    setIsSecret(false);
    setDialogOpen(true);
  };

  const openEdit = (entry: ConfigEntry) => {
    setEditing(entry);
    setKey(entry.key);
    setValueKind(detectValueKind(entry.value));
    setValueRaw(valueToInputString(entry.value));
    setDefaultKind(detectValueKind(entry.defaultValue));
    setDefaultRaw(valueToInputString(entry.defaultValue));
    setDescription(entry.description);
    setIsSecret(entry.isSecret);
    setDialogOpen(true);
  };

  const handleToggleDeleted = (checked: boolean) => {
    const qs = new URLSearchParams();
    if (checked) qs.set('includeDeleted', 'true');
    startTopLoader();
    router.push(
      qs.toString()
        ? `/groups/${group.id}?${qs.toString()}`
        : `/groups/${group.id}`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) {
      toast.error('Config key is required');
      return;
    }

    const parsedVal = parseTypedValue(valueRaw, valueKind);
    if (!parsedVal.ok) {
      toast.error(`Value: ${parsedVal.error}`);
      return;
    }

    const parsedDefault = parseTypedValue(defaultRaw, defaultKind);
    if (!parsedDefault.ok) {
      toast.error(`Default value: ${parsedDefault.error}`);
      return;
    }

    setBusy(true);
    const result = editing
      ? await updateConfigAction(group.id, editing.id, {
          key,
          value: parsedVal.value,
          defaultValue: parsedDefault.value,
          description,
          isSecret,
        })
      : await createConfigAction(group.id, {
          key,
          value: parsedVal.value,
          defaultValue: parsedDefault.value,
          description,
          isSecret,
        });
    setBusy(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Operation failed');
      return;
    }

    toast.success(editing ? `Updated ${key.trim()}` : `Added ${key.trim()}`);
    setDialogOpen(false);
    router.refresh();
  };

  const handleSoftDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    const result = await softDeleteConfigAction(group.id, deleting.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error ?? 'Failed to soft delete config');
      return;
    }
    toast.success(`Soft-deleted ${deleting.key}`);
    setDeleting(null);
    router.refresh();
  };

  const handleRestore = async (entry: ConfigEntry) => {
    setBusy(true);
    const result = await restoreConfigAction(group.id, entry.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error ?? 'Failed to restore config');
      return;
    }
    toast.success(`Restored ${entry.key}`);
    router.refresh();
  };

  const toggleReveal = (id: string) => {
    setRevealed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeCount = entries.filter((e) => !e.isDeleted).length;

  return (
    <Tabs defaultValue="configs" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList className="h-8">
          <TabsTrigger value="configs" className="h-7 px-3 text-xs">
            Keys ({activeCount})
          </TabsTrigger>
          <TabsTrigger value="map" className="h-7 px-3 text-xs">
            Resolved Map
          </TabsTrigger>
          <TabsTrigger value="logs" className="h-7 px-3 text-xs">
            Logs ({logs.length})
          </TabsTrigger>
        </TabsList>

        {!group.isDeleted && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={openPaste} className="text-xs">
              <ClipboardPaste className="size-3.5" />
              Paste Keys
            </Button>
            <Button size="sm" onClick={openCreate} className="text-xs">
              <Plus className="size-3.5" />
              Add Key
            </Button>
          </div>
        )}
      </div>

      {/* ---------------- Config Entries Tab ---------------- */}
      <TabsContent value="configs" className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60 max-w-full">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter keys..."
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

        <div className="glass-surface overflow-hidden rounded-lg">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <KeyRound className="mx-auto size-5 text-muted-foreground" />
              <p className="mt-2 text-xs font-medium text-foreground">No keys yet</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Add key-value entries with optional default fallback values.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-8 text-[11px] font-medium">Key</TableHead>
                    <TableHead className="h-8 text-[11px] font-medium">Value</TableHead>
                    <TableHead className="h-8 text-[11px] font-medium">Default</TableHead>
                    <TableHead className="h-8 text-[11px] font-medium">Effective</TableHead>
                    <TableHead className="h-8 text-[11px] font-medium">Updated</TableHead>
                    <TableHead className="h-8 text-right text-[11px] font-medium">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((entry) => {
                    const isShown = !entry.isSecret || Boolean(revealed[entry.id]);
                    const usingDefault =
                      (entry.value === null || entry.value === undefined) &&
                      entry.defaultValue !== null &&
                      entry.defaultValue !== undefined;

                    return (
                      <TableRow
                        key={entry.id}
                        className={entry.isDeleted ? 'opacity-60' : undefined}
                      >
                        <TableCell className="py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11.5px] font-medium text-foreground">
                              {entry.key}
                            </span>
                            {entry.isSecret && (
                              <Lock className="size-3 text-muted-foreground" />
                            )}
                            {entry.isDeleted && (
                              <Badge
                                variant="outline"
                                className="h-4 border-destructive/30 bg-destructive/10 px-1 text-[9.5px] text-destructive"
                              >
                                deleted
                              </Badge>
                            )}
                          </div>
                          {entry.description && (
                            <p className="mt-0.5 max-w-[220px] truncate text-[10.5px] text-muted-foreground">
                              {entry.description}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate py-2 font-mono text-[11px] text-foreground">
                          {isShown ? formatValuePreview(entry.value) : '••••••••'}
                        </TableCell>
                        <TableCell className="max-w-[160px] truncate py-2 font-mono text-[11px] text-muted-foreground">
                          {isShown
                            ? formatValuePreview(entry.defaultValue)
                            : '••••••••'}
                        </TableCell>
                        <TableCell className="max-w-[180px] py-2">
                          <div className="flex items-center gap-1">
                            <span className="truncate font-mono text-[11px] text-foreground">
                              {isShown
                                ? formatValuePreview(entry.effectiveValue)
                                : '••••••••'}
                            </span>
                            {usingDefault && (
                              <span className="shrink-0 rounded border border-border px-1 py-px text-[9px] text-muted-foreground">
                                default
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-2 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(entry.updatedAt)}
                          </div>
                          {(entry.updatedByName || entry.updatedBy) && (
                            <div className="max-w-[180px] text-[10px] text-muted-foreground">
                              by{' '}
                              <ActorLabel name={entry.updatedByName} email={entry.updatedBy} compact />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="py-2 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            {entry.isSecret && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => toggleReveal(entry.id)}
                                aria-label={isShown ? 'Hide secret' : 'Reveal secret'}
                              >
                                {isShown ? (
                                  <EyeOff className="size-3" />
                                ) : (
                                  <Eye className="size-3" />
                                )}
                              </Button>
                            )}
                            <CopyButton
                              value={formatValuePreview(entry.effectiveValue)}
                              label={`Copied ${entry.key}`}
                            />
                            {entry.isDeleted ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={busy || group.isDeleted}
                                onClick={() => handleRestore(entry)}
                                className="ml-1"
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
                                  onClick={() => openEdit(entry)}
                                  aria-label={`Edit ${entry.key}`}
                                >
                                  <Pencil className="size-3" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => setDeleting(entry)}
                                  aria-label={`Soft delete ${entry.key}`}
                                  className="text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2 className="size-3" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </TabsContent>

      {/* ---------------- Resolved Map Tab ---------------- */}
      <TabsContent value="map" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-md border border-border bg-background/50 p-0.5">
            <button
              type="button"
              onClick={() => setMapFormat('json')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mapFormat === 'json'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              JSON
            </button>
            <button
              type="button"
              onClick={() => setMapFormat('env')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mapFormat === 'env'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              .env
            </button>
          </div>
          <CopyButton
            value={mapFormat === 'json' ? jsonMapText : envMapText}
            label={`Copied ${mapFormat.toUpperCase()} map`}
            size="icon-sm"
          />
        </div>

        <div className="glass-surface overflow-hidden rounded-lg p-3">
          <pre className="max-h-[460px] overflow-auto font-mono text-[11.5px] leading-relaxed text-foreground">
            {mapFormat === 'json'
              ? jsonMapText
              : envMapText || '# No active config entries'}
          </pre>
        </div>
      </TabsContent>

      {/* ---------------- Group Audit Logs Tab ---------------- */}
      <TabsContent value="logs">
        <div className="glass-surface overflow-hidden rounded-lg">
          <LogsTable
            logs={logs}
            showGroupColumn={false}
            emptyMessage="No changes recorded for this group yet."
          />
        </div>
      </TabsContent>

      {/* ---------------- Create / Edit Key Dialog ---------------- */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {editing ? `Edit ${editing.key}` : 'Add Config Key'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Mapped under <span className="font-mono">{group.slug}</span>. Leave value as
              null to fall back to defaultValue.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cfg-key" className="text-xs">
                Key
              </Label>
              <Input
                id="cfg-key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="PORT"
                required
                className="h-8 font-mono text-xs"
              />
            </div>

            <TypedValueInput
              id="cfg-value"
              label="Value"
              kind={valueKind}
              raw={valueRaw}
              onKindChange={setValueKind}
              onRawChange={setValueRaw}
              placeholder="3001"
            />

            <TypedValueInput
              id="cfg-default"
              label="Default Value"
              kind={defaultKind}
              raw={defaultRaw}
              onKindChange={setDefaultKind}
              onRawChange={setDefaultRaw}
              placeholder="3000"
            />

            <div className="space-y-1.5">
              <Label htmlFor="cfg-desc" className="text-xs">
                Description
              </Label>
              <Input
                id="cfg-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="HTTP port for this microservice"
                className="h-8 text-xs"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/35 px-3 py-2">
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-foreground">Mark as secret</p>
                <p className="text-[10.5px] text-muted-foreground">
                  Masks values in the table and redacts them in audit logs.
                </p>
              </div>
              <Switch checked={isSecret} onCheckedChange={setIsSecret} />
            </label>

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
                {busy ? 'Saving...' : editing ? 'Save Changes' : 'Add Key'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ---------------- Paste Keys Dialog ---------------- */}
      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-sm">Paste Keys</DialogTitle>
            <DialogDescription className="text-xs">
              Paste <span className="font-mono">KEY=value</span> lines (like a .env file) or a JSON
              object. Existing keys are updated; new keys are added to{' '}
              <span className="font-mono">{group.slug}</span>.
            </DialogDescription>
          </DialogHeader>

          <Textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'AWS_REGION=us-east-1\nSTORAGE_BUCKET=uploads'}
            rows={6}
            spellCheck={false}
            autoFocus
            className="font-mono text-[11.5px]"
          />

          {pasted.errors.length > 0 && (
            <ul className="space-y-0.5 text-[11px] text-destructive">
              {pasted.errors.slice(0, 5).map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}

          {pasted.items.length > 0 && (
            <div className="max-h-56 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-7 text-[11px]">Key</TableHead>
                    <TableHead className="h-7 text-[11px]">Value</TableHead>
                    <TableHead className="h-7 text-right text-[11px]">Secret</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pasted.items.map((it) => {
                    const secret = isSecretFor(it.key);
                    return (
                      <TableRow key={it.key}>
                        <TableCell className="py-1.5">
                          <span className="font-mono text-[11.5px]">{it.key}</span>
                          <Badge variant="outline" className="ml-1.5 h-4 px-1 text-[9.5px]">
                            {existingKeys.has(it.key) ? 'update' : 'new'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate py-1.5 font-mono text-[11px] text-muted-foreground">
                          {secret ? '••••••••' : formatValuePreview(it.value)}
                        </TableCell>
                        <TableCell className="py-1.5 text-right">
                          <Switch
                            checked={secret}
                            onCheckedChange={(v) =>
                              setSecretOverrides((prev) => ({ ...prev, [it.key]: v }))
                            }
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setPasteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy || pasted.items.length === 0}
              onClick={handlePasteSubmit}
            >
              {busy
                ? 'Saving...'
                : pasted.items.length > 0
                  ? `Save ${pasted.items.length} key${pasted.items.length === 1 ? '' : 's'}`
                  : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------- Soft Delete Key Confirm ---------------- */}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm">
              Soft delete &ldquo;{deleting?.key}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              This removes the key from the active resolved map while preserving it in
              MongoDB and recording a soft_delete log. You can restore it anytime.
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
    </Tabs>
  );
}

import { formatActor } from '@/lib/format';

/**
 * Shows who made a change: display name on top, email underneath (when both exist).
 * Legacy rows recorded before names were captured fall back to email only.
 */
export function ActorLabel({
  name,
  email,
  compact = false,
}: {
  name?: string | null;
  email?: string | null;
  compact?: boolean;
}) {
  const primary = formatActor(name, email);
  const showEmail = Boolean(name?.trim() && email?.trim());

  if (compact) {
    return (
      <span className="truncate" title={showEmail ? `${primary} <${email}>` : primary}>
        {primary}
      </span>
    );
  }

  return (
    <div className="flex min-w-0 flex-col leading-tight">
      <span className="truncate text-xs font-medium text-foreground">{primary}</span>
      {showEmail && (
        <span className="truncate font-mono text-[10px] text-muted-foreground">{email}</span>
      )}
    </div>
  );
}

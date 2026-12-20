import { AlertCircle } from 'lucide-react';

export function ServiceBanner({
  title = 'Unable to reach admin-service',
  message,
}: {
  title?: string;
  message: string;
}) {
  return (
    <div className="glass-surface flex items-start gap-2.5 rounded-lg p-3 text-xs">
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-muted-foreground">{message}</p>
        <p className="pt-0.5 font-mono text-[10.5px] text-muted-foreground">
          Ensure backend/admin-service is running with a valid MONGODB_URI, or set ADMIN_SERVICE_URL in .env.local.
        </p>
      </div>
    </div>
  );
}

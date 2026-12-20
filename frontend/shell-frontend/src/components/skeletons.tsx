import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Sidebar link placeholders while the app registry loads. */
export function NavSkeleton() {
  return (
    <>
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </>
  );
}

/** Content-area placeholder shown while a remote (or the registry) loads. */
export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Whole-app placeholder shown while the session is being verified. */
export function AppShellSkeleton() {
  return (
    <div className="flex min-h-screen flex-col" aria-busy="true" aria-label="Loading">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <Skeleton className="h-6 w-36" />
        <div className="flex items-center gap-2">
          <Skeleton className="size-9 rounded-md" />
          <Skeleton className="size-9 rounded-full" />
        </div>
      </div>
      <div className="flex flex-1 flex-col md:flex-row">
        <div className="flex gap-2 border-b p-3 md:w-56 md:flex-col md:border-r md:border-b-0">
          <NavSkeleton />
        </div>
        <div className="flex-1 p-6">
          <PageSkeleton />
        </div>
      </div>
    </div>
  );
}

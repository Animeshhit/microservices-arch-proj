import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useRemotes } from '../remotes/RemotesContext';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSkeleton } from '@/components/skeletons';

export function HomePage() {
  const { user } = useAuth();
  const { remotes, ready } = useRemotes();

  if (!ready) return <PageSkeleton />;

  const visible = remotes.filter(
    (r) => !r.requiredRoles || (!!user && r.requiredRoles.includes(user.role))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user?.name}</h1>
        <p className="text-muted-foreground mt-1 text-sm">Pick an app to get started.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((r) => (
          <Link key={r.name} to={`/apps/${r.name}`} className="group">
            <Card className="hover:border-interactive/60 transition-colors">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  {r.label}
                  <ArrowRight className="text-muted-foreground group-hover:text-interactive size-4 transition-transform group-hover:translate-x-0.5" />
                </CardTitle>
                <CardDescription>
                  <Badge variant="secondary">micro-frontend</Badge>
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

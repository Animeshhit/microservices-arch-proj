import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { RemotesProvider } from '../remotes/RemotesContext';
import { AppShellSkeleton } from '@/components/skeletons';

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <AppShellSkeleton />;

  if (status === 'anonymous') {
    const next = location.pathname + location.search;
    const search = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
    return <Navigate to={`/login${search}`} replace />;
  }

  return (
    <RemotesProvider>
      <Outlet />
    </RemotesProvider>
  );
}

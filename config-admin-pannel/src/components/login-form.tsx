'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Loader2, SlidersHorizontal } from 'lucide-react';
import { loginAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function sanitizeNextPath(nextPath?: string): string {
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return '/';
  }
  if (nextPath === '/login') return '/';
  return nextPath;
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const result = await loginAction({ email, password });
    if (!result.ok) {
      setError(result.error ?? 'Invalid credentials');
      setSubmitting(false);
      return;
    }

    router.replace(sanitizeNextPath(nextPath));
    router.refresh();
  };

  return (
    <div className="glass-surface w-full max-w-sm rounded-xl p-5 sm:p-6">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-foreground text-background shadow-xs">
          <SlidersHorizontal className="size-4" />
        </div>
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-foreground">
            Config Admin
          </h1>
          <p className="text-[11px] text-muted-foreground">
            Sign in to access configuration groups
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11.5px] text-destructive"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="login-email" className="text-xs">
            Email
          </Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="admin@admin.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-8 bg-background/60 text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="login-password" className="text-xs">
            Password
          </Label>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-8 bg-background/60 pr-8 text-xs"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-3.5" />
              ) : (
                <Eye className="size-3.5" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={submitting}
          className="mt-1 h-8 w-full text-xs"
        >
          {submitting ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Signing in...
            </>
          ) : (
            'Sign In'
          )}
        </Button>
      </form>

      <p className="mt-4 border-t border-border/70 pt-3 text-center text-[10.5px] text-muted-foreground">
        Read access requires a valid JWT. Write actions require the admin account.
      </p>
    </div>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authRequest, setUnauthorizedHandler } from '../api';
import type { ShellUser } from '../types';

const TOKEN_KEY = 'shell_token';

interface LoginResult {
  token: string;
  user: { id: string; name: string; email: string; role: string };
}

interface VerifyResult {
  valid: boolean;
  user: { sub: string; email: string; name: string; role: string };
}

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: Status;
  user: ShellUser | null;
  login(email: string, password: string): Promise<void>;
  logout(): void;
  getToken(): string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<ShellUser | null>(null);
  const tokenRef = useRef<string>(sessionStorage.getItem(TOKEN_KEY) ?? '');

  const clearSession = useCallback(() => {
    tokenRef.current = '';
    sessionStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setStatus('anonymous');
  }, []);

  // Restore session on boot: a stored token must still verify against auth-service.
  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    const token = tokenRef.current;
    if (!token) {
      setStatus('anonymous');
      return () => setUnauthorizedHandler(null);
    }

    let cancelled = false;
    authRequest<VerifyResult>('/v1/auth/verify', { token })
      .then(({ user: payload }) => {
        if (cancelled) return;
        setUser({ sub: payload.sub, email: payload.email, name: payload.name, role: payload.role });
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });

    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authRequest<LoginResult>('/v1/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    tokenRef.current = result.token;
    sessionStorage.setItem(TOKEN_KEY, result.token);
    setUser({
      sub: result.user.id,
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
    });
    setStatus('authenticated');
  }, []);

  const getToken = useCallback(() => tokenRef.current, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, logout: clearSession, getToken }),
    [status, user, login, clearSession, getToken]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

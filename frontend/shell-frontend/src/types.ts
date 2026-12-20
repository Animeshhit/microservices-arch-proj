/** Contract between shell-frontend (host) and every remote. */
export interface ShellUser {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export interface ShellContext {
  /** Route prefix the shell serves this remote under, e.g. "/apps/order". */
  basename: string;
  user: ShellUser;
  /** Current JWT; send as `Authorization: Bearer <token>`. */
  getToken(): string;
  /** Same-origin API prefix proxied by the shell, e.g. "/api". */
  apiBase: string;
  /** Navigate the shell (not the remote's own routes). */
  navigate(to: string): void;
}

export interface RemoteModule {
  mount(el: HTMLElement, ctx: ShellContext): () => void;
}

export interface RemoteEntry {
  name: string;
  label: string;
  entry: string;
  requiredRoles?: string[];
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: { message: string };
}

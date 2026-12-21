import type { AuthResponse, LoginInput, RegisterInput, User } from '@rendezvous/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshAccessToken, setAccessToken } from './api';
import { disconnectLive } from './live';

type State = { status: 'loading' } | { status: 'anon' } | { status: 'authed'; user: User };
type AuthCtx = {
  state: State;
  login: (i: LoginInput) => Promise<void>;
  register: (i: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const queryClient = useQueryClient();

  useEffect(() => {
    let live = true;
    // Restore session from the refresh cookie on load.
    refreshAccessToken()
      .then((ok) => (ok ? api<{ user: User }>('/me') : null))
      .then((r) => live && setState(r ? { status: 'authed', user: r.user } : { status: 'anon' }))
      .catch(() => live && setState({ status: 'anon' }));
    return () => {
      live = false;
    };
  }, []);

  const accept = useCallback((r: AuthResponse) => {
    setAccessToken(r.accessToken);
    setState({ status: 'authed', user: r.user });
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      state,
      login: async (i) =>
        accept(await api<AuthResponse>('/auth/login', { method: 'POST', body: i })),
      register: async (i) =>
        accept(await api<AuthResponse>('/auth/register', { method: 'POST', body: i })),
      logout: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        setAccessToken(null);
        disconnectLive(); // the socket was authenticated as this user
        queryClient.clear(); // next user must never see cached trips
        setState({ status: 'anon' });
      },
    }),
    [state, accept, queryClient],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

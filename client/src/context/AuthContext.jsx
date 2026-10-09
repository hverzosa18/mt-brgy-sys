import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { refreshSession, setSessionExpiredHandler, tokenStore } from '@/api/client';
import { authApi } from '@/api/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState({ status: 'loading', user: null });

  const signOutLocally = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setState({ status: 'anonymous', user: null });
  }, [queryClient]);

  // Restore the session from the refresh cookie on first load.
  useEffect(() => {
    let active = true;
    refreshSession()
      .then(({ user }) => active && setState({ status: 'authenticated', user }))
      .catch(() => active && setState({ status: 'anonymous', user: null }));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(signOutLocally);
  }, [signOutLocally]);

  const login = useCallback(async (credentials) => {
    const { user, accessToken } = await authApi.login(credentials);
    tokenStore.set(accessToken);
    setState({ status: 'authenticated', user });
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      signOutLocally();
    }
  }, [signOutLocally]);

  const reloadUser = useCallback(async () => {
    const user = await authApi.me();
    setState((s) => ({ ...s, user }));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      isSuperAdmin: state.user?.role === 'super_admin',
      isBrgyAdmin: state.user?.role === 'brgy_admin',
      canWrite: ['super_admin', 'brgy_admin', 'brgy_staff'].includes(state.user?.role),
      login,
      logout,
      reloadUser,
    }),
    [state, login, logout, reloadUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const homePathFor = (user) => (user?.role === 'super_admin' ? '/admin/dashboard' : '/brgy/dashboard');

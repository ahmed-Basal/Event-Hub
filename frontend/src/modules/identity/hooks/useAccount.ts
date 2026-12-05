'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { accountApi } from '../api/accountApi';
import { useAppStore } from '@/core/store/useAppStore';
import type { User } from '../types';
import type { LoginFormValues, RegisterFormValues } from '../schemas/authSchemas';

export const ACCOUNT_QUERY_KEY = ['account', 'current'] as const;

export function useAccount() {
  const queryClient = useQueryClient();
  const storedUser = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const clearUser = useAppStore((s) => s.clearUser);

  const { data: fetchedUser, isLoading } = useQuery<User | null>({
    queryKey: ACCOUNT_QUERY_KEY,
    queryFn: async () => {
      try {
        const user = await accountApi.current();
        setUser(user);
        return user;
      } catch {
        clearUser();
        return null;
      }
    },
    initialData: () => useAppStore.getState().user ?? undefined,
    initialDataUpdatedAt: () => (useAppStore.getState().user?.roles ? Date.now() : 0),
    staleTime: 60_000,
  });

  const currentUser = fetchedUser ?? storedUser ?? null;

  const applyAuthenticatedUser = (user: User) => {
    setUser(user);
    queryClient.setQueryData(ACCOUNT_QUERY_KEY, user);
    queryClient.invalidateQueries({ queryKey: ['activities'] });
    queryClient.invalidateQueries({ queryKey: ['profiles'] });
    queryClient.invalidateQueries({ queryKey: ['admin'] });
  };

  const loginMutation = useMutation({
    mutationFn: (values: LoginFormValues) => accountApi.login(values),
    onSuccess: applyAuthenticatedUser,
  });

  const registerMutation = useMutation({
    mutationFn: (values: Omit<RegisterFormValues, 'confirmPassword'>) =>
      accountApi.register(values),
    onSuccess: applyAuthenticatedUser,
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const win = typeof window !== 'undefined' ? (window as unknown as { Clerk?: { signOut?: () => Promise<void> } }) : null;
      if (win?.Clerk?.signOut) {
        await win.Clerk.signOut().catch(() => {});
      }
      await accountApi.logout().catch(() => {});
    },
    onSettled: () => {
      clearUser();
      queryClient.setQueryData(ACCOUNT_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: ['notifications'] });
      window.location.assign('/login');
    },
  });

  return {
    currentUser,
    isLoggedIn: Boolean(currentUser),
    isLoading,
    login: loginMutation,
    register: registerMutation,
    logout: logoutMutation,
  };
}

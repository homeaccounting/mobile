import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountsApi } from '@/api/accounts';
import type { AccountResponse, CreateAccountRequest } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { accountsQueryKey } from './useAccounts';

export function useCreateAccount() {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAccountRequest) => accountsApi(client).create(body),
    onSuccess: (created) => {
      queryClient.setQueryData<AccountResponse[]>(accountsQueryKey, (list) =>
        list ? [...list, created] : list,
      );
    },
    // After a failure too: a lost response may hide an account that was created.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
  });
}

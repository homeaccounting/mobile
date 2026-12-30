import type { ApiClient } from './client';
import type { AccountListResponse, AccountResponse, CreateAccountRequest } from './types';

export const accountsApi = (client: ApiClient) => ({
  list: async (): Promise<AccountResponse[]> => {
    const res = await client.get<AccountListResponse>('/api/accounts');
    return res.accounts;
  },
  create: (body: CreateAccountRequest) => client.post<AccountResponse>('/api/accounts', body),
});

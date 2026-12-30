import { useQuery } from '@tanstack/react-query';
import { configurationApi } from '@/api/configuration';
import { useAuth } from '@/auth/AuthProvider';

export const configurationQueryKey = ['configuration'] as const;

export function useConfiguration() {
  const { client } = useAuth();
  return useQuery({
    queryKey: configurationQueryKey,
    queryFn: () => configurationApi(client).get(),
  });
}

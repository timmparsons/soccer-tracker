import { lookupInviteCode } from '@/lib/invites';
import { useQuery } from '@tanstack/react-query';

export function useInviteLookup(code: string | null) {
  return useQuery({
    queryKey: ['invite', code],
    enabled: !!code,
    queryFn: () => lookupInviteCode(code!),
  });
}

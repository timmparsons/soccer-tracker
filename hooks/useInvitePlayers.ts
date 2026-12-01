import { supabase } from '@/lib/supabase';
import { useMutation } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

export function useInvitePlayers() {
  return useMutation({
    mutationFn: async ({ teamId, emails }: { teamId: string; emails: string[] }) => {
      const { data, error } = await supabase.functions.invoke<{ sent: number }>('invite-players', {
        body: { teamId, emails },
      });
      if (error) {
        // The function returns { error } with a message meant for the coach
        const body = error instanceof FunctionsHttpError
          ? await error.context.json().catch(() => null)
          : null;
        throw new Error(body?.error ?? 'Could not send invites. Try again.');
      }
      return data?.sent ?? 0;
    },
  });
}

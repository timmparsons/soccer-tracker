import { supabase } from '@/lib/supabase';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const useEmailOptIn = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['email-opt-in', userId],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc('get_email_opt_in');
      if (error) throw error;
      return data === true;
    },
    enabled: !!userId,
  });
};

// Turning this on also records that the account holder is an adult, so ask first
export const useSetEmailOptIn = (userId: string | undefined) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase.rpc('set_email_opt_in', { p_enabled: enabled });
      if (error) throw error;
    },
    onSuccess: (_data, enabled) => {
      queryClient.setQueryData(['email-opt-in', userId], enabled);
    },
  });
};

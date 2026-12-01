import { ClubResult } from '@/hooks/useClubSearch';
import { supabase } from '@/lib/supabase';
import { useMutation, useQueryClient } from '@tanstack/react-query';

// Reuses an existing club with the same name (case-insensitive) rather than
// creating a duplicate, since players are often the first to add their club.
export function useCreateClub() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string): Promise<ClubResult> => {
      const trimmed = name.trim();
      const { data: existing } = await supabase
        .from('clubs')
        .select('id, name, logo_url')
        .ilike('name', trimmed.replace(/[%_\\]/g, '\\$&'))
        .limit(1)
        .maybeSingle();
      if (existing) return existing;

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in to add a club');

      const { data: club, error } = await supabase
        .from('clubs')
        .insert({
          name: trimmed,
          join_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
          created_by: user.id,
        })
        .select('id, name, logo_url')
        .single();
      if (error) throw error;
      return club;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['club-search'] }),
  });
}

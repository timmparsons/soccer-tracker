import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';

export interface ClubResult {
  id: string;
  name: string;
  logo_url: string | null;
  player_count?: number;
}

// With no query, returns the clubs with the most players to browse. Once the
// user types, returns name matches plus near-misses (see search_clubs) so a
// slightly different spelling surfaces the existing club instead of a duplicate.
export function useClubSearch(query: string) {
  const trimmed = query.trim();

  return useQuery({
    queryKey: ['club-search', trimmed],
    staleTime: 30 * 1000,
    queryFn: async (): Promise<ClubResult[]> => {
      const { data } = await supabase.rpc('search_clubs', { q: trimmed });
      return (data ?? []) as ClubResult[];
    },
  });
}

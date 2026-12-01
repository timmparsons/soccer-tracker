import { TeamResult } from '@/hooks/useTeamSearch';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

// A code someone opened from an invite link before they had a session. It
// survives the sign-up or sign-in in between and is applied once they land.
const PENDING_KEY = 'pendingInviteCode';

export const savePendingInvite = (code: string) => AsyncStorage.setItem(PENDING_KEY, code);
export const getPendingInvite = () => AsyncStorage.getItem(PENDING_KEY);
export const clearPendingInvite = () => AsyncStorage.removeItem(PENDING_KEY);

export interface InviteTarget {
  code: string;
  team: TeamResult | null;
  club: { id: string; name: string } | null;
}

// Team codes take priority; a club's join_code works too, for clubs that want
// one link for every team and let players pick their team after.
export async function lookupInviteCode(code: string): Promise<InviteTarget | null> {
  const { data: team } = await supabase
    .from('teams')
    .select('id, name, club_id, coach_id, clubs(name)')
    .ilike('code', code)
    .maybeSingle();
  if (team) {
    const club = team.clubs as { name: string } | { name: string }[] | null;
    const clubName = (Array.isArray(club) ? club[0]?.name : club?.name) ?? null;
    return {
      code,
      team: {
        id: team.id,
        name: team.name,
        club_id: team.club_id,
        coach_id: team.coach_id,
        club_name: clubName,
      },
      club: team.club_id && clubName ? { id: team.club_id, name: clubName } : null,
    };
  }

  const { data: club } = await supabase
    .from('clubs')
    .select('id, name')
    .ilike('join_code', code)
    .maybeSingle();
  return club ? { code, team: null, club } : null;
}

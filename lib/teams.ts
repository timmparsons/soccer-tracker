import { supabase } from '@/lib/supabase';

const generateTeamCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

// Creates the team with a unique join code and puts the coach on it
export async function createTeamWithCode({
  name,
  coachId,
  clubId,
}: {
  name: string;
  coachId: string;
  clubId: string | null;
}) {
  let teamCode = generateTeamCode();
  let attempts = 0;
  let isUnique = false;

  while (!isUnique && attempts < 10) {
    const { data: existing, error } = await supabase
      .from('teams')
      .select('id')
      .ilike('code', teamCode);
    if (error || !existing || existing.length === 0) {
      isUnique = true;
    } else {
      teamCode = generateTeamCode();
      attempts++;
    }
  }

  const { data: team, error: teamError } = await supabase
    .from('teams')
    .insert({ name, code: teamCode, coach_id: coachId, club_id: clubId })
    .select()
    .single();
  if (teamError || !team) throw teamError ?? new Error('Team was not created');

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ team_id: team.id })
    .eq('id', coachId);
  if (profileError) throw profileError;

  return team as { id: string; name: string; code: string };
}

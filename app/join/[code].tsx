import { useInviteLookup } from '@/hooks/useInviteLookup';
import { useJoinTeam } from '@/hooks/useJoinTeam';
import { useProfile } from '@/hooks/useProfile';
import { useUpdateProfile } from '@/hooks/useUpdateProfile';
import { useUser } from '@/hooks/useUser';
import { clearPendingInvite, savePendingInvite } from '@/lib/invites';
import { parseInviteCode } from '@/utils/invites';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Where invite links land (mastertouch.app/join/CODE). Signed-out users are
// sent to sign-up with the code saved; signed-in users confirm the join here.
export default function JoinScreen() {
  const router = useRouter();
  const { code: rawCode } = useLocalSearchParams<{ code: string }>();
  const code = parseInviteCode(rawCode ?? '');
  const { data: user, isLoading: loadingUser } = useUser();
  const { data: profile, isLoading: loadingProfile } = useProfile(user?.id);
  const { data: invite, isLoading: loadingInvite } = useInviteLookup(code);
  const { mutateAsync: joinTeam } = useJoinTeam(user?.id);
  const { mutateAsync: updateProfile } = useUpdateProfile(user?.id);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (loadingUser || user) return;
    (async () => {
      if (code) await savePendingInvite(code);
      router.replace('/(onboarding)');
    })();
  }, [loadingUser, user, code]);

  const finish = async () => {
    await clearPendingInvite();
    router.replace('/(tabs)');
  };

  const handleJoin = async () => {
    if (!invite) return;
    setJoining(true);
    try {
      if (invite.team) await joinTeam(invite.team);
      else if (invite.club) await updateProfile({ club_id: invite.club.id });
      await finish();
    } catch (e) {
      setJoining(false);
      Alert.alert('Could not join', e instanceof Error ? e.message : 'Try again.');
    }
  };

  if (!user || loadingProfile || loadingInvite) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator color='#1f89ee' />
        </View>
      </SafeAreaView>
    );
  }

  const name = invite?.team?.name ?? invite?.club?.name;
  const alreadyThere = invite?.team
    ? profile?.team_id === invite.team.id
    : !!invite?.club && profile?.club_id === invite.club.id;
  const leavingTeam = !!invite?.team && !!profile?.team_id && !alreadyThere;

  let title: string;
  let body: string;
  let canJoin = false;
  if (!invite || !name) {
    title = 'Invite not found';
    body = "This link may be from last season. Codes change when a coach starts a new season, so ask your coach for a fresh one.";
  } else if (profile?.is_coach) {
    title = `Invite to ${name}`;
    body = "You're signed in as a coach, so you can't join as a player. Sign out and create a player account to use this invite.";
  } else if (alreadyThere) {
    title = `You're already in ${name}`;
    body = 'Nothing to do here. Get back to training.';
  } else {
    title = `Join ${name}?`;
    body = invite.team
      ? `${invite.team.club_name ? `${invite.team.club_name}. ` : ''}You'll show up on the team leaderboard and your coach will see your training.${leavingTeam ? ' This moves you off your current team.' : ''}`
      : "You'll join the club leaderboard. Find your team from Home once your coach sets it up.";
    canJoin = true;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.centered}>
        <View style={styles.iconCircle}>
          <Ionicons name={canJoin ? 'people' : 'information'} size={36} color='#1f89ee' />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>

        {canJoin ? (
          <>
            <TouchableOpacity
              style={[styles.button, joining && styles.buttonDisabled]}
              onPress={handleJoin}
              disabled={joining}
              activeOpacity={0.85}
            >
              {joining ? (
                <ActivityIndicator color='#FFF' />
              ) : (
                <Text style={styles.buttonText}>{invite?.team ? 'Join Team' : 'Join Club'}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondary} onPress={finish} disabled={joining}>
              <Text style={styles.secondaryText}>Not now</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={styles.button} onPress={finish} activeOpacity={0.85}>
            <Text style={styles.buttonText}>Continue</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(31, 137, 238, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#1a1a2e',
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  button: {
    alignSelf: 'stretch',
    backgroundColor: '#1f89ee',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
  },
  secondary: {
    paddingVertical: 16,
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#78909C',
  },
});

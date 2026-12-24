import TeamCodeCard from '@/components/coach/TeamCodeCard';
import BadgeGrid from '@/components/common/BadgeGrid';
import { HERO_BG, PAGE_BG } from '@/constants/colors';
import type { Badge } from '@/hooks/useBadges';
import {
  useAllBadges,
  useLeaderboardWinCount,
  useUserBadges,
} from '@/hooks/useBadges';
import { useAndroidModalKeyboard } from '@/hooks/useAndroidModalKeyboard';
import { useClubSearch } from '@/hooks/useClubSearch';
import { useCoachTeams } from '@/hooks/useCoachTeams';
import { useCreateClub } from '@/hooks/useCreateClub';
import { useEmailOptIn, useSetEmailOptIn } from '@/hooks/useEmailOptIn';
import { useProfile } from '@/hooks/useProfile';
import { useUserSquadBadges } from '@/hooks/useSquadBadges';
import { useActiveStreak, useTouchTracking } from '@/hooks/useTouchTracking';
import { useUpdateProfile } from '@/hooks/useUpdateProfile';
import { useUser } from '@/hooks/useUser';
import { promptForReview } from '@/lib/rateApp';
import { supabase } from '@/lib/supabase';
import { getLevelFromXp, getRankBadge, getRankName } from '@/lib/xp';
import { getDisplayName } from '@/utils/getDisplayName';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

const GOAL_DISPLAY: Record<string, { emoji: string; label: string }> = {
  firsttouch: { emoji: '🎯', label: 'First touch' },
  juggling: { emoji: '⚽', label: 'Juggling' },
  fitness: { emoji: '🏃', label: 'Match fitness' },
  compete: { emoji: '🔥', label: 'Outwork teammates' },
  recruited: { emoji: '🌟', label: 'Get recruited' },
  habit: { emoji: '💪', label: 'Build a habit' },
};

const ProfilePage = () => {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const { data: profile, refetch: refetchProfile } = useProfile(user?.id);
  const { data: coachTeams = [], refetch: refetchCoachTeams } = useCoachTeams(
    profile?.is_coach ? user?.id : undefined,
  );
  const { mutateAsync: updateProfile } = useUpdateProfile(user?.id);
  const { data: emailOptIn } = useEmailOptIn(user?.id);
  const { mutate: setEmailOptIn, isPending: savingEmailOptIn } = useSetEmailOptIn(user?.id);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [customTarget, setCustomTarget] = useState('');
  const [savingTarget, setSavingTarget] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [hometownCity, setHometownCity] = useState('');
  const [hometownState, setHometownState] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);
  const [editingLocation, setEditingLocation] = useState(false);
  const [activityVisibility, setActivityVisibility] = useState<
    'everyone' | 'team'
  >('everyone');
  const [showPlayerClubModal, setShowPlayerClubModal] = useState(false);
  const [playerClubQuery, setPlayerClubQuery] = useState('');
  const [savingPlayerClub, setSavingPlayerClub] = useState(false);
  const [showCreateClubModal, setShowCreateClubModal] = useState(false);
  const [showCoachClubSearchModal, setShowCoachClubSearchModal] =
    useState(false);
  const [coachClubQuery, setCoachClubQuery] = useState('');
  const [clubNameInput, setClubNameInput] = useState('');
  const [savingClub, setSavingClub] = useState(false);
  const [uploadingClubLogo, setUploadingClubLogo] = useState(false);
  const changePasswordKb = useAndroidModalKeyboard();
  const targetModalKb = useAndroidModalKeyboard();
  const nameModalKb = useAndroidModalKeyboard();
  const playerClubModalKb = useAndroidModalKeyboard();
  const createClubModalKb = useAndroidModalKeyboard();
  const createClub = useCreateClub();
  const coachClubSearchModalKb = useAndroidModalKeyboard();
  const [selectedBadge, setSelectedBadge] = useState<{
    badge: Badge;
    isEarned: boolean;
  } | null>(null);

  // Club info for coaches
  const { data: teamClub, refetch: refetchClub } = useQuery({
    queryKey: ['team-club', profile?.team_id, (profile as any)?.club_id],
    enabled: !!profile?.is_coach && (!!profile?.team_id || !!(profile as any)?.club_id),
    staleTime: 0,
    queryFn: async () => {
      // No team yet — fall back to the club set on the profile itself
      let clubId: string | null = (profile as any)?.club_id ?? null;
      if (profile!.team_id) {
        const { data: team } = await supabase
          .from('teams')
          .select('club_id')
          .eq('id', profile!.team_id)
          .single();
        clubId = (team as any)?.club_id ?? clubId;
      }
      if (!clubId) return null;
      const { data: club } = await supabase
        .from('clubs')
        .select('id, name, join_code, logo_url, created_by')
        .eq('id', clubId)
        .single();
      return club as {
        id: string;
        name: string;
        join_code: string;
        logo_url: string | null;
        created_by: string | null;
      } | null;
    },
  });

  // Clubs added by players have no owner; a coach claims one to manage its logo
  const [claimingClub, setClaimingClub] = useState(false);
  const handleClaimClub = async () => {
    if (!teamClub) return;
    setClaimingClub(true);
    const { data: claimed, error } = await supabase.rpc('claim_club', { p_club_id: teamClub.id });
    setClaimingClub(false);
    if (error || !claimed) {
      Alert.alert('Could not claim club', 'Someone may already manage it.');
    }
    refetchClub();
  };

  const TARGET_PRESETS = [
    { value: 500, label: '500', subtitle: 'Starting out', emoji: '🌱' },
    { value: 1000, label: '1,000', subtitle: 'Building habits', emoji: '💪' },
    { value: 2500, label: '2,500', subtitle: 'Getting serious', emoji: '🔥' },
    { value: 5000, label: '5,000', subtitle: 'Elite mode', emoji: '⭐' },
  ];

  // Light status bar over the dark header, restored when leaving the screen
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('light-content', true);
      return () => StatusBar.setBarStyle('dark-content', true);
    }, []),
  );

  // Refetch data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      if (user?.id) {
        refetchProfile();
        queryClient.invalidateQueries({
          queryKey: ['lifetime-stats', user.id],
        });
        queryClient.invalidateQueries({
          queryKey: ['touch-tracking', user.id],
        });
      }
    }, [user?.id, refetchProfile, queryClient]),
  );

  useEffect(() => {
    if (!profile) return;
    setHometownCity((profile as any)?.hometown_city ?? '');
    setHometownState((profile as any)?.hometown_state ?? '');
    setActivityVisibility(
      (profile as any)?.activity_visibility === 'team' ? 'team' : 'everyone',
    );
  }, [profile?.id]);

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      await uploadAvatar(asset.uri, asset.base64);
    }
  };

  const uploadAvatar = async (uri: string, base64Data?: string | null) => {
    if (!user?.id || !base64Data) return;

    setUploadingAvatar(true);
    try {
      // Convert base64 to ArrayBuffer
      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const fileExt = uri.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      const filePath = `avatars/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, bytes, {
          contentType: `image/${fileExt}`,
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(filePath);

      await updateProfile({ avatar_url: publicUrl });
      await refetchProfile();

      Alert.alert('Success', 'Your avatar has been updated!');
    } catch (error: any) {
      console.error('Avatar upload error:', error);
      Alert.alert('Upload Failed', error.message || 'Could not upload image');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveGoal = async (newGoal: string) => {
    if (!user?.id) return;
    setSavingGoal(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ skill_focus: newGoal })
        .eq('id', user.id);
      if (error) throw error;
      await refetchProfile();
      setShowGoalModal(false);
    } catch {
      Alert.alert('Error', 'Failed to save goal. Please try again.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSignOut = () => {
    setShowSettingsModal(false);
    setTimeout(() => {
      Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await supabase.auth.signOut();
          },
        },
      ]);
    }, 350);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all your data — sessions, stats, streaks, everything. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: confirmDeleteAccount,
        },
      ],
    );
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Are you absolutely sure?',
      'All your training data will be deleted forever.',
      [
        { text: 'Keep My Account', style: 'cancel' },
        {
          text: 'Yes, Delete Everything',
          style: 'destructive',
          onPress: executeDeleteAccount,
        },
      ],
    );
  };

  const handleDeleteTeam = (teamId: string, teamName: string) => {
    Alert.alert(
      'Delete Team',
      `This will permanently delete "${teamName}" and remove all players from it. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Team',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error, count } = await supabase
                .from('teams')
                .delete({ count: 'exact' })
                .eq('id', teamId);
              if (error) throw error;
              if (count === 0) {
                Alert.alert(
                  'Error',
                  'Delete was blocked — check Supabase RLS policies for the teams table.',
                );
                return;
              }
              queryClient.invalidateQueries({
                queryKey: ['coach-teams', user?.id],
              });
              queryClient.invalidateQueries({
                queryKey: ['coach-team', teamId],
              });
              await Promise.all([refetchProfile(), refetchCoachTeams()]);
              Alert.alert(
                'Team Deleted',
                `"${teamName}" has been permanently deleted.`,
              );
            } catch (err: unknown) {
              const msg =
                err instanceof Error ? err.message : 'Something went wrong.';
              Alert.alert('Error', msg);
            }
          },
        },
      ],
    );
  };

  const handleChangePassword = async () => {
    if (!currentPassword) {
      Alert.alert('Missing Field', 'Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Too short', 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }
    if (!user?.email) return;

    setChangingPassword(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyError) {
      setChangingPassword(false);
      Alert.alert('Error', 'Current password is incorrect.');
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setChangingPassword(false);
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangePasswordModal(false);
      Alert.alert('Done', 'Your password has been updated.');
    }
  };

  const executeDeleteAccount = async () => {
    if (!user?.id) return;

    try {
      // Deleting the auth user cascades to profiles, daily_sessions,
      // user_targets, and every other table with an ON DELETE CASCADE
      // foreign key — see the delete_user() SECURITY DEFINER function.
      const { error } = await supabase.rpc('delete_user');
      if (error) throw error;
      await supabase.auth.signOut();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Something went wrong.';
      Alert.alert('Error', `Could not delete your account: ${msg}`);
    }
  };

  const handleFeedback = async () => {
    const email = 'tim@mastertouch.app';
    const subject = 'Master Touch Feedback';
    const body = `\n\n---\nUser: ${user?.email || 'Unknown'}`;
    const url = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    const canOpen = await Linking.canOpenURL(url);
    if (canOpen) {
      Linking.openURL(url);
    } else {
      Alert.alert('Send Feedback', `Email us at:\n${email}`, [{ text: 'OK' }]);
    }
  };

  const handleRateApp = () => {
    promptForReview(handleFeedback);
  };

  const handleJoinTeam = () => {
    setShowSettingsModal(false);
    router.push('/(modals)/join-team');
  };

  const handleLeaveTeam = () => {
    Alert.alert('Leave Team', 'Are you sure you want to leave your team?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          await supabase
            .from('profiles')
            .update({ team_id: null })
            .eq('id', user!.id);
          await refetchProfile();
          queryClient.invalidateQueries({ queryKey: ['activity-feed'] });
        },
      },
    ]);
  };

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;

    setSavingName(true);
    try {
      await updateProfile({ display_name: trimmed });
      await refetchProfile();
      setShowNameModal(false);
      setNameInput('');
    } catch {
      Alert.alert('Error', 'Failed to update name. Please try again.');
    } finally {
      setSavingName(false);
    }
  };

  // Moves the coach and every team they run (plus its players) into the club
  const linkClub = async (clubId: string) => {
    const { error } = await supabase.rpc('set_coach_club', { p_club_id: clubId });
    if (error) throw error;
    queryClient.invalidateQueries({ queryKey: ['profile', user!.id] });
    queryClient.invalidateQueries({ queryKey: ['coach-teams', user!.id] });
    queryClient.invalidateQueries({ queryKey: ['club-touches-leaderboard'] });
    await refetchClub();
  };

  const handleCreateClub = async () => {
    if (!clubNameInput.trim() || !profile) return;
    setSavingClub(true);
    try {
      const club = await createClub.mutateAsync(clubNameInput);
      await linkClub(club.id);
      setShowCreateClubModal(false);
      setClubNameInput('');
    } catch {
      Alert.alert('Error', 'Failed to create club. Try again.');
    } finally {
      setSavingClub(false);
    }
  };

  const handleJoinClubBySearch = async (clubId: string, clubName: string) => {
    if (!profile) return;
    setSavingClub(true);
    try {
      await linkClub(clubId);
      setShowCoachClubSearchModal(false);
      setCoachClubQuery('');
      Alert.alert(
        'Club Updated',
        coachTeams.length > 0
          ? `Your ${coachTeams.length === 1 ? 'team is' : 'teams are'} now part of ${clubName}.`
          : `You're now part of ${clubName}.`,
      );
    } catch {
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setSavingClub(false);
    }
  };

  const handlePickClubLogo = async (clubId: string) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });
    if (result.canceled || !result.assets[0]?.base64) return;

    setUploadingClubLogo(true);
    try {
      const binaryString = atob(result.assets[0].base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const filePath = `club-logos/${clubId}-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, bytes, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const { error: updateError } = await supabase
        .from('clubs')
        .update({ logo_url: publicUrl } as any)
        .eq('id', clubId);
      if (updateError) throw updateError;

      await refetchClub();
    } catch {
      Alert.alert('Error', 'Failed to upload club logo. Try again.');
    } finally {
      setUploadingClubLogo(false);
    }
  };

  const handleSaveLocation = async () => {
    setSavingLocation(true);
    try {
      await updateProfile({
        hometown_city: hometownCity.trim() || null,
        hometown_state: hometownState.trim() || null,
      });
      setEditingLocation(false);
    } catch {
      Alert.alert('Error', 'Failed to save location.');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleToggleEmails = (enabled: boolean) => {
    const save = () =>
      setEmailOptIn(enabled, {
        onError: () => Alert.alert('Error', 'Failed to update email settings.'),
      });
    if (!enabled || profile?.parent_name) {
      save();
      return;
    }
    Alert.alert('Are you 18 or over?', 'We only send recap emails to adults.', [
      { text: 'No', style: 'cancel' },
      { text: "Yes, I'm 18+", onPress: save },
    ]);
  };

  const handleSetVisibility = async (val: 'everyone' | 'team') => {
    if (val === activityVisibility) return;
    const previous = activityVisibility;
    setActivityVisibility(val);
    if (val === 'team') setEditingLocation(false);
    try {
      await updateProfile({ activity_visibility: val });
      queryClient.invalidateQueries({ queryKey: ['activity-feed'] });
      queryClient.invalidateQueries({ queryKey: ['club-touches-leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['global-touches-leaderboard'] });
    } catch {
      setActivityVisibility(previous);
      Alert.alert('Error', 'Failed to update visibility.');
    }
  };

  const playerClubId = !profile?.is_coach
    ? ((profile as any)?.club_id ?? null)
    : null;
  const { data: playerClub } = useQuery({
    queryKey: ['club', playerClubId],
    enabled: !!playerClubId,
    queryFn: async () => {
      const { data } = await supabase
        .from('clubs')
        .select('id, name, logo_url')
        .eq('id', playerClubId)
        .single();
      return data ?? null;
    },
  });
  const { data: clubSearchResults = [], isFetching: clubSearchFetching } =
    useClubSearch(playerClubQuery);
  const {
    data: coachClubSearchResults = [],
    isFetching: coachClubSearchFetching,
  } = useClubSearch(coachClubQuery);

  const handleSavePlayerClub = async (clubId: string) => {
    if (!user?.id) return;
    setSavingPlayerClub(true);
    try {
      await supabase
        .from('profiles')
        .update({ club_id: clubId } as any)
        .eq('id', user.id);
      queryClient.invalidateQueries({ queryKey: ['profile', user.id] });
      queryClient.invalidateQueries({ queryKey: ['club-leaderboard'] });
      setShowPlayerClubModal(false);
      setPlayerClubQuery('');
    } catch {
      Alert.alert('Error', 'Failed to save club.');
    } finally {
      setSavingPlayerClub(false);
    }
  };

  const handleSaveTarget = async (newTarget: number) => {
    if (!user?.id || newTarget <= 0) return;

    setSavingTarget(true);
    try {
      const { error } = await supabase
        .from('user_targets')
        .upsert(
          { user_id: user.id, daily_target_touches: newTarget },
          { onConflict: 'user_id' },
        );

      if (error) throw error;

      // Refresh the touch tracking data to get the new target
      queryClient.invalidateQueries({ queryKey: ['touch-tracking', user.id] });

      setShowTargetModal(false);
      setCustomTarget('');
      Alert.alert(
        'Success',
        `Daily target set to ${newTarget.toLocaleString()} touches!`,
      );
    } catch (error) {
      console.error('Error saving target:', error);
      Alert.alert('Error', 'Failed to save target. Please try again.');
    } finally {
      setSavingTarget(false);
    }
  };

  // Get touch tracking stats
  const { data: touchStats } = useTouchTracking(user?.id);
  const { data: activeStreakStats } = useActiveStreak(user?.id);

  // Badges
  const { data: allBadges = [] } = useAllBadges();
  const { data: userBadges = [] } = useUserBadges(
    user?.id,
  );
  const { data: leaderboardWins = 0 } = useLeaderboardWinCount(user?.id);
  const earnedBadgeIds = new Set(userBadges.map((b) => b.badge_id));
  const { data: squadBadges = [] } = useUserSquadBadges(user?.id);

  // Badge counts for stackable milestones
  const totalTouches = touchStats?.total_touches ?? 0;
  const totalSessions = touchStats?.total_sessions ?? 0;
  const badgeCounts: Record<string, number> = {
    volume_1k: Math.max(1, Math.floor(totalTouches / 1_000)),
    volume_10k: Math.max(1, Math.floor(totalTouches / 10_000)),
    volume_50k: Math.max(1, Math.floor(totalTouches / 50_000)),
    volume_100k: Math.max(1, Math.floor(totalTouches / 100_000)),
    sessions_10: Math.max(1, Math.floor(totalSessions / 10)),
    sessions_50: Math.max(1, Math.floor(totalSessions / 50)),
    sessions_100: Math.max(1, Math.floor(totalSessions / 100)),
    social_no1: Math.max(1, leaderboardWins),
  };

  // Get lifetime stats from daily_sessions
  const { data: lifetimeStats } = useQuery({
    queryKey: ['lifetime-stats', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: sessions } = await supabase
        .from('daily_sessions')
        .select('touches_logged, date, created_at')
        .eq('user_id', user!.id);

      if (!sessions || sessions.length === 0) {
        return {
          lifetime_touches: 0,
          total_sessions: 0,
          days_active: 0,
          avg_daily_touches: 0,
        };
      }

      const lifetimeTouches = sessions.reduce(
        (sum, s) => sum + s.touches_logged,
        0,
      );
      const uniqueDays = new Set(sessions.map((s) => s.date)).size;
      const avgDaily =
        uniqueDays > 0 ? Math.round(lifetimeTouches / uniqueDays) : 0;

      return {
        lifetime_touches: lifetimeTouches,
        total_sessions: sessions.length,
        days_active: uniqueDays,
        avg_daily_touches: avgDaily,
      };
    },
  });

  const displayName = getDisplayName(
    profile,
    profile?.is_coach ? 'Coach' : 'Player',
  );
  const dailyTarget = touchStats?.daily_target || 1000;
  const currentStreak = activeStreakStats?.currentStreak || 0;
  const longestStreak = activeStreakStats?.longestStreak || 0;
  const freezesAvailable = activeStreakStats?.freezesAvailable || 0;
  const { level, xpIntoLevel, xpForNextLevel } = getLevelFromXp(
    profile?.total_xp ?? 0,
  );
  const rankName = getRankName(level);
  const rankBadge = getRankBadge(rankName);
  const xpProgress = xpForNextLevel > 0 ? xpIntoLevel / xpForNextLevel : 1;

  return (
    <>
      <View style={{ height: insets.top, backgroundColor: HERO_BG }} />
      <SafeAreaView style={styles.container} edges={[]}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.headerOverscroll} />
          {/* Header */}
          <View style={styles.header}>
            <LinearGradient
              colors={[HERO_BG, HERO_BG, '#6FB5F5', PAGE_BG]}
              locations={[0, 0.55, 0.8, 1]}
              style={styles.headerGradient}
              pointerEvents='none'
            />
            <TouchableOpacity
              style={styles.settingsGearButton}
              onPress={() => setShowSettingsModal(true)}
            >
              <Ionicons name='settings-outline' size={22} color='#FFFFFF' />
            </TouchableOpacity>
            <View style={styles.avatarContainer}>
              <View style={styles.avatarGlow} />
              <Image
                source={{
                  uri:
                    profile?.avatar_url ||
                    'https://cdn-icons-png.flaticon.com/512/4140/4140037.png',
                }}
                style={styles.avatar}
              />
              <TouchableOpacity
                style={styles.editAvatarButton}
                onPress={handlePickImage}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size='small' color='#FFF' />
                ) : (
                  <Ionicons name='camera' size={20} color='#FFF' />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.nameRow}>
              <Text style={styles.name}>{displayName}</Text>
              {!profile?.is_coach && (
                <TouchableOpacity
                  style={styles.editNameButton}
                  onPress={() => {
                    setNameInput(displayName);
                    setShowNameModal(true);
                  }}
                >
                  <Ionicons name='pencil' size={14} color='#FFFFFF' />
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.role}>
              {profile?.is_coach ? '⚽ Coach' : '🎯 Player'}
            </Text>
            {!profile?.is_coach &&
              profile?.skill_focus &&
              GOAL_DISPLAY[profile.skill_focus] && (
                <TouchableOpacity
                  style={styles.goalChip}
                  onPress={() => setShowGoalModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.goalChipText}>
                    {GOAL_DISPLAY[profile.skill_focus].emoji}{' '}
                    {GOAL_DISPLAY[profile.skill_focus].label}
                  </Text>
                  <Ionicons name='pencil' size={11} color='#1f89ee' />
                </TouchableOpacity>
              )}
            {!profile?.is_coach && (
              <>
                <View style={styles.xpPill}>
                  <Text style={styles.xpPillText}>
                    Level {level} · {rankName} ·{' '}
                    {(profile?.total_xp ?? 0).toLocaleString()} XP
                  </Text>
                </View>

                {/* XP Progress Bar */}
                <View style={styles.xpProgressContainer}>
                  <View style={styles.xpProgressTrack}>
                    <View
                      style={[
                        styles.xpProgressFill,
                        { width: `${Math.round(xpProgress * 100)}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.xpProgressLabel}>
                    {xpIntoLevel.toLocaleString()} /{' '}
                    {xpForNextLevel.toLocaleString()} XP to Level {level + 1}
                  </Text>
                </View>

                {/* View Roadmap button */}
                <TouchableOpacity
                  style={styles.roadmapButton}
                  onPress={() =>
                    router.push(`/(modals)/roadmap?level=${level}`)
                  }
                >
                  <Ionicons name='map-outline' size={16} color='#ffb724' />
                  <Text style={styles.roadmapButtonText}>
                    View Level Roadmap
                  </Text>
                  <Ionicons name='chevron-forward' size={16} color='#ffb724' />
                </TouchableOpacity>
              </>
            )}

            {/* Daily Target Badge - only for players */}
            {!profile?.is_coach && (
              <View style={styles.targetBadge}>
                <Ionicons name='flag' size={20} color='#1f89ee' />
                <Text style={styles.targetText}>
                  Daily Target: {dailyTarget.toLocaleString()} touches
                </Text>
              </View>
            )}
          </View>

          {/* Lifetime Stats Card - only for players */}
          {!profile?.is_coach && (
            <View style={styles.lifetimeCard}>
              <View style={styles.lifetimeHeader}>
                <Text style={styles.lifetimeEmoji}>🏆</Text>
                <Text style={styles.lifetimeTitle}>Lifetime Stats</Text>
              </View>
              <View style={styles.bigStatContainer}>
                <Text style={styles.bigStatValue}>
                  {(lifetimeStats?.lifetime_touches || 0).toLocaleString()}
                </Text>
                <Text style={styles.bigStatLabel}>Total Touches</Text>
              </View>
              <View style={styles.lifetimeGrid}>
                <View style={styles.lifetimeStat}>
                  <Text style={styles.lifetimeStatValue}>
                    {lifetimeStats?.total_sessions || 0}
                  </Text>
                  <Text style={styles.lifetimeStatLabel}>Sessions</Text>
                </View>
                <View style={styles.lifetimeStat}>
                  <Text style={styles.lifetimeStatValue}>
                    {lifetimeStats?.days_active || 0}
                  </Text>
                  <Text style={styles.lifetimeStatLabel}>Days Active</Text>
                </View>
                <View style={styles.lifetimeStat}>
                  <Text style={styles.lifetimeStatValue}>
                    {(lifetimeStats?.avg_daily_touches || 0).toLocaleString()}
                  </Text>
                  <Text style={styles.lifetimeStatLabel}>Avg/Day</Text>
                </View>
              </View>
            </View>
          )}

          {/* Streaks Card - only for players */}
          {!profile?.is_coach && (
            <View style={styles.streaksCard}>
              <View style={styles.streakRow}>
                <View style={styles.streakItem}>
                  <View style={styles.streakIconContainer}>
                    <Text style={styles.streakEmoji}>🔥</Text>
                  </View>
                  <View style={styles.streakInfo}>
                    <Text style={styles.streakValue}>{currentStreak}</Text>
                    <Text style={styles.streakLabel}>Current Streak</Text>
                  </View>
                </View>

                <View style={styles.streakDivider} />

                <View style={styles.streakItem}>
                  <View style={styles.streakIconContainer}>
                    <Text style={styles.streakEmoji}>⭐</Text>
                  </View>
                  <View style={styles.streakInfo}>
                    <Text style={styles.streakValue}>{longestStreak}</Text>
                    <Text style={styles.streakLabel}>Best Streak</Text>
                  </View>
                </View>
              </View>

              {freezesAvailable > 0 && (
                <View style={styles.freezeBanner}>
                  <Ionicons name='snow-outline' size={14} color='#1f89ee' />
                  <Text style={styles.freezeBannerText}>
                    {freezesAvailable} streak freeze{freezesAvailable > 1 ? 's' : ''} banked — miss a day and it&apos;s covered
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Team Cards - coaches only (one per coached team) */}
          {profile?.is_coach && user?.id && (
            <>
              {coachTeams.map((team) => (
                <TeamCodeCard
                  key={team.id}
                  teamId={team.id}
                  userId={user.id}
                  onDelete={handleDeleteTeam}
                />
              ))}
              <TouchableOpacity
                style={styles.createTeamBtn}
                onPress={() => router.push('/(modals)/create-team')}
                activeOpacity={0.8}
              >
                <Ionicons name='add-circle-outline' size={20} color='#1f89ee' />
                <Text style={styles.createTeamBtnText}>Create New Team</Text>
              </TouchableOpacity>

              {/* Club Card */}
              {teamClub ? (
                <View style={styles.clubCard}>
                  <View style={styles.clubCardHeader}>
                    <TouchableOpacity
                      onPress={() => handlePickClubLogo(teamClub.id)}
                      disabled={uploadingClubLogo}
                      style={styles.clubLogoContainer}
                      activeOpacity={0.8}
                    >
                      {uploadingClubLogo ? (
                        <ActivityIndicator size='small' color='#1f89ee' />
                      ) : teamClub.logo_url ? (
                        <Image
                          source={{ uri: teamClub.logo_url }}
                          style={styles.clubLogoImage}
                        />
                      ) : (
                        <Ionicons name='shield' size={18} color='#1f89ee' />
                      )}
                      <View style={styles.clubLogoCameraBadge}>
                        <Ionicons name='camera' size={9} color='#FFF' />
                      </View>
                    </TouchableOpacity>
                    <Text style={styles.clubCardTitle} numberOfLines={1}>
                      {teamClub.name}
                    </Text>
                    <TouchableOpacity
                      style={styles.clubChangeBtn}
                      onPress={() => setShowCoachClubSearchModal(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.clubChangeBtnText}>Change</Text>
                    </TouchableOpacity>
                  </View>
                  {!teamClub.created_by && (
                    <TouchableOpacity
                      style={styles.claimClubBtn}
                      onPress={handleClaimClub}
                      disabled={claimingClub}
                      activeOpacity={0.8}
                    >
                      {claimingClub ? (
                        <ActivityIndicator size='small' color='#1f89ee' />
                      ) : (
                        <Text style={styles.claimClubBtnText}>Claim this club</Text>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <View style={styles.clubSetupCard}>
                  <Text style={styles.clubSetupTitle}>Set Up a Club</Text>
                  <Text style={styles.clubSetupSubtitle}>
                    Link teams across your organization to unlock the Club
                    leaderboard.
                  </Text>
                  <View style={styles.clubSetupButtons}>
                    <TouchableOpacity
                      style={styles.clubCreateBtn}
                      onPress={() => setShowCreateClubModal(true)}
                    >
                      <Text style={styles.clubCreateBtnText}>Create Club</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.clubJoinBtn}
                      onPress={() => {
                        setShowSettingsModal(false);
                        setShowCoachClubSearchModal(true);
                      }}
                    >
                      <Text style={styles.clubJoinBtnText}>Find Club</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </>
          )}

          {/* Badges Card - players only */}
          {!profile?.is_coach && (
            <View style={styles.badgesCard}>
              <View style={styles.badgesHeader}>
                <Text style={styles.badgesTitle}>Badges</Text>
                <Text style={styles.badgesCount}>
                  {earnedBadgeIds.size}/{allBadges.length} earned
                </Text>
              </View>
              <BadgeGrid
                allBadges={allBadges}
                earnedIds={earnedBadgeIds}
                badgeCounts={badgeCounts}
                dark
                onBadgePress={(badge, isEarned) =>
                  setSelectedBadge({ badge, isEarned })
                }
              />
            </View>
          )}

          {/* Squad Trophies Card - team badges earned together */}
          {!profile?.is_coach && squadBadges.length > 0 && (
            <View style={styles.badgesCard}>
              <View style={styles.badgesHeader}>
                <Text style={styles.badgesTitle}>Squad Trophies</Text>
                <Text style={styles.badgesCount}>{squadBadges.length} earned</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.squadTrophyRow}>
                {squadBadges.map((sb) => (
                  <View key={sb.squadBadgeId} style={styles.squadTrophyChip}>
                    <View style={styles.squadTrophyIcon}>
                      <Ionicons name={sb.badgeIcon as any} size={22} color='#ffb724' />
                    </View>
                    <Text style={styles.squadTrophyName} numberOfLines={2}>
                      {sb.badgeName}
                    </Text>
                    <Text style={styles.squadTrophyDate}>
                      {new Date(sb.achievedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </ScrollView>

        {/* Goal Edit Modal */}
        <Modal
          visible={showGoalModal}
          animationType='slide'
          transparent={true}
          onRequestClose={() => setShowGoalModal(false)}
        >
          <View style={styles.settingsOverlay}>
            <View
              style={[
                styles.settingsSheet,
                { paddingBottom: insets.bottom + 16 },
              ]}
            >
              <View style={styles.settingsSheetHandle} />
              <TouchableOpacity
                style={styles.settingsSheetClose}
                onPress={() => setShowGoalModal(false)}
              >
                <Ionicons name='close' size={20} color='#6B7280' />
              </TouchableOpacity>
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.settingsSheetTitle}>Change your focus</Text>
                {Object.entries(GOAL_DISPLAY).map(([id, { emoji, label }]) => (
                  <TouchableOpacity
                    key={id}
                    style={[
                      styles.goalOptionRow,
                      profile?.skill_focus === id &&
                        styles.goalOptionRowSelected,
                    ]}
                    onPress={() => handleSaveGoal(id)}
                    disabled={savingGoal}
                  >
                    <Text style={styles.goalOptionEmoji}>{emoji}</Text>
                    <Text
                      style={[
                        styles.goalOptionLabel,
                        profile?.skill_focus === id &&
                          styles.goalOptionLabelSelected,
                      ]}
                    >
                      {label}
                    </Text>
                    {profile?.skill_focus === id && (
                      <Ionicons
                        name='checkmark-circle'
                        size={20}
                        color='#1f89ee'
                      />
                    )}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => setShowGoalModal(false)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Settings Modal */}
        <Modal
          visible={showSettingsModal}
          animationType='slide'
          transparent={true}
          onRequestClose={() => setShowSettingsModal(false)}
        >
          <View style={styles.settingsOverlay}>
            <View
              style={[
                styles.settingsSheet,
                { paddingBottom: insets.bottom + 16 },
              ]}
            >
              <View style={styles.settingsSheetHandle} />
              <TouchableOpacity
                style={styles.settingsSheetClose}
                onPress={() => setShowSettingsModal(false)}
              >
                <Ionicons name='close' size={20} color='#6B7280' />
              </TouchableOpacity>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.settingsSheetTitle}>Settings</Text>

                {/* Account Info */}
                <View style={styles.infoCard}>
                  <Text style={styles.infoTitle}>Account Info</Text>
                  <View style={styles.infoRow}>
                    <View style={styles.infoIconBg}>
                      <Ionicons name='mail' size={20} color='#1f89ee' />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>Email</Text>
                      <Text style={styles.infoValue}>
                        {user?.email || 'No email'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.infoRow}>
                    <View style={styles.infoIconBg}>
                      <Ionicons name='people' size={20} color='#ffb724' />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>Team</Text>
                      <Text style={styles.infoValue}>
                        {profile?.is_coach && coachTeams.length > 0
                          ? coachTeams.map((t) => t.name).join(', ')
                          : profile?.teams?.name || 'No team'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.infoRow}>
                    <View style={styles.infoIconBg}>
                      <Ionicons name='calendar' size={20} color='#42A5F5' />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>Member Since</Text>
                      <Text style={styles.infoValue}>
                        {profile?.created_at
                          ? new Date(profile.created_at).toLocaleDateString(
                              'en-US',
                              { month: 'long', year: 'numeric' },
                            )
                          : 'Unknown'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Team Code - non-coach players on a team */}
                {!profile?.is_coach &&
                  profile?.team_id &&
                  (profile?.teams as any)?.code && (
                    <View style={styles.myTeamCard}>
                      <View style={styles.myTeamHeader}>
                        <Ionicons name='people' size={18} color='#1f89ee' />
                        <Text style={styles.myTeamName}>
                          {(profile.teams as any).name}
                        </Text>
                      </View>
                      <Text style={styles.myTeamCodeLabel}>Team Code</Text>
                      <Text style={styles.myTeamCode}>
                        {(profile.teams as any).code}
                      </Text>
                      <View style={styles.myTeamActions}>
                        <TouchableOpacity
                          style={styles.myTeamCopyBtn}
                          onPress={async () => {
                            await Clipboard.setStringAsync(
                              (profile.teams as any).code,
                            );
                            Alert.alert(
                              'Copied!',
                              'Team code copied to clipboard',
                            );
                          }}
                        >
                          <Ionicons
                            name='copy-outline'
                            size={15}
                            color='#1f89ee'
                          />
                          <Text style={styles.myTeamCopyText}>Copy Code</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.myTeamCopyBtn}
                          onPress={handleJoinTeam}
                        >
                          <Ionicons
                            name='swap-horizontal'
                            size={15}
                            color='#1f89ee'
                          />
                          <Text style={styles.myTeamCopyText}>Change</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.myTeamLeaveBtn}
                          onPress={handleLeaveTeam}
                        >
                          <Text style={styles.myTeamLeaveText}>Leave</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                {/* Team Buttons (if no team) */}
                {!profile?.team_id && (
                  <View style={styles.teamButtonsContainer}>
                    {!profile?.is_coach && (
                      <TouchableOpacity
                        style={styles.joinTeamButton}
                        onPress={handleJoinTeam}
                      >
                        <Ionicons name='people' size={24} color='#FFF' />
                        <Text style={styles.joinTeamButtonText}>Join a Team</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.createTeamButton}
                      onPress={() => {
                        setShowSettingsModal(false);
                        router.push('/(modals)/create-team');
                      }}
                    >
                      <Ionicons name='add-circle' size={24} color='#1f89ee' />
                      <Text style={styles.createTeamButtonText}>
                        Create a Team
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Club - coaches */}
                {profile?.is_coach && (
                  <View style={styles.settingsCard}>
                    <TouchableOpacity
                      style={styles.settingsRow}
                      onPress={() => {
                        setShowSettingsModal(false);
                        setShowCoachClubSearchModal(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.settingsRowLeft}>
                        <View
                          style={[
                            styles.settingsIconBg,
                            { backgroundColor: '#EDE7F6' },
                          ]}
                        >
                          {teamClub?.logo_url ? (
                            <Image
                              source={{ uri: teamClub.logo_url }}
                              style={styles.settingsIconImage}
                            />
                          ) : (
                            <Ionicons name='shield' size={20} color='#7E57C2' />
                          )}
                        </View>
                        <View>
                          <Text style={styles.settingsLabel}>My Club</Text>
                          <Text style={styles.settingsValue}>
                            {teamClub ? teamClub.name : 'Not set'}
                          </Text>
                        </View>
                      </View>
                      <Ionicons
                        name='chevron-forward'
                        size={20}
                        color='#B0BEC5'
                      />
                    </TouchableOpacity>
                  </View>
                )}

                {/* Settings - players */}
                {!profile?.is_coach && (
                  <View style={styles.settingsCard}>
                    <Text style={styles.settingsTitle}>Preferences</Text>
                    <TouchableOpacity
                      style={styles.settingsRow}
                      onPress={() => {
                        setShowSettingsModal(false);
                        setShowTargetModal(true);
                      }}
                    >
                      <View style={styles.settingsRowLeft}>
                        <View style={styles.settingsIconBg}>
                          <Ionicons name='flag' size={20} color='#1f89ee' />
                        </View>
                        <View>
                          <Text style={styles.settingsLabel}>Daily Target</Text>
                          <Text style={styles.settingsValue}>
                            {dailyTarget.toLocaleString()} touches
                          </Text>
                        </View>
                      </View>
                      <Ionicons
                        name='chevron-forward'
                        size={20}
                        color='#B0BEC5'
                      />
                    </TouchableOpacity>

                    <View style={styles.settingsDivider} />

                    {/* Recap emails */}
                    <View style={styles.settingsRow}>
                      <View style={[styles.settingsRowLeft, styles.settingsRowLeftFlex]}>
                        <View style={styles.settingsIconBg}>
                          <Ionicons name='mail' size={20} color='#1f89ee' />
                        </View>
                        <View style={styles.settingsTextFlex}>
                          <Text style={styles.settingsLabel}>Weekly Recap Emails</Text>
                          <Text style={styles.settingsValue}>
                            {profile?.parent_name ? 'Sent to the parent email' : 'Adults only (18+)'}
                          </Text>
                        </View>
                      </View>
                      <Switch
                        value={emailOptIn ?? false}
                        onValueChange={handleToggleEmails}
                        disabled={emailOptIn === undefined || savingEmailOptIn}
                        trackColor={{ true: '#1f89ee' }}
                        accessibilityLabel='Weekly recap emails'
                      />
                    </View>

                    <View style={styles.settingsDivider} />

                    {/* Activity visibility */}
                    <View style={styles.settingsRow}>
                      <View style={[styles.settingsRowLeft, styles.settingsRowLeftFlex]}>
                        <View
                          style={[
                            styles.settingsIconBg,
                            { backgroundColor: '#EFF6FF' },
                          ]}
                        >
                          <Ionicons
                            name={activityVisibility === 'team' ? 'people' : 'globe'}
                            size={20}
                            color='#1f89ee'
                          />
                        </View>
                        <View style={styles.settingsTextFlex}>
                          <Text style={styles.settingsLabel}>
                            Share My Activity
                          </Text>
                          <Text style={styles.settingsValue}>
                            {activityVisibility === 'team'
                              ? 'Only your teammates see your sessions'
                              : 'Feed, club and global leaderboards'}
                          </Text>
                          {activityVisibility === 'everyone' &&
                            (hometownCity || hometownState) && (
                              <Text style={styles.settingsSubValue} numberOfLines={1}>
                                {[hometownCity, hometownState]
                                  .filter(Boolean)
                                  .join(', ')}
                              </Text>
                            )}
                        </View>
                      </View>
                    </View>
                    <View style={styles.visibilitySwitch}>
                      {(['everyone', 'team'] as const).map((option) => (
                        <TouchableOpacity
                          key={option}
                          style={[
                            styles.visibilityOption,
                            activityVisibility === option &&
                              styles.visibilityOptionActive,
                          ]}
                          onPress={() => handleSetVisibility(option)}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.visibilityText,
                              activityVisibility === option &&
                                styles.visibilityTextActive,
                            ]}
                          >
                            {option === 'everyone' ? 'Everyone' : 'My Team'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {activityVisibility === 'everyone' &&
                      (editingLocation ? (
                        <View style={styles.locationInputsContainer}>
                          <TextInput
                            style={styles.locationInput}
                            placeholder='City'
                            placeholderTextColor='#B0BEC5'
                            value={hometownCity}
                            onChangeText={setHometownCity}
                          />
                          <TextInput
                            style={styles.locationInput}
                            placeholder='State (e.g. AZ)'
                            placeholderTextColor='#B0BEC5'
                            value={hometownState}
                            onChangeText={setHometownState}
                            maxLength={2}
                            autoCapitalize='characters'
                          />
                          <TouchableOpacity
                            style={[
                              styles.locationSaveBtn,
                              savingLocation && { opacity: 0.5 },
                            ]}
                            onPress={handleSaveLocation}
                            disabled={savingLocation}
                          >
                            {savingLocation ? (
                              <ActivityIndicator size='small' color='#FFF' />
                            ) : (
                              <Text style={styles.locationSaveBtnText}>
                                Save
                              </Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          onPress={() => setEditingLocation(true)}
                          style={styles.locationEditBtn}
                        >
                          <Text style={styles.locationEditBtnText}>
                            Edit location
                          </Text>
                        </TouchableOpacity>
                      ))}

                    <View style={styles.settingsDivider} />

                    {/* Club */}
                    <TouchableOpacity
                      style={styles.settingsRow}
                      onPress={() => {
                        setShowSettingsModal(false);
                        setShowPlayerClubModal(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.settingsRowLeft}>
                        <View
                          style={[
                            styles.settingsIconBg,
                            { backgroundColor: '#EDE7F6' },
                          ]}
                        >
                          {playerClub?.logo_url ? (
                            <Image
                              source={{ uri: playerClub.logo_url }}
                              style={styles.settingsIconImage}
                            />
                          ) : (
                            <Ionicons name='shield' size={20} color='#7E57C2' />
                          )}
                        </View>
                        <View>
                          <Text style={styles.settingsLabel}>My Club</Text>
                          <Text style={styles.settingsValue}>
                            {playerClub ? playerClub.name : 'Not set'}
                          </Text>
                        </View>
                      </View>
                      <Ionicons
                        name='chevron-forward'
                        size={20}
                        color='#B0BEC5'
                      />
                    </TouchableOpacity>
                  </View>
                )}

                {/* Admin — only visible to admins */}
                {profile?.is_admin && (
                  <TouchableOpacity
                    style={styles.adminButton}
                    onPress={() => {
                      setShowSettingsModal(false);
                      router.push('/(modals)/admin');
                    }}
                  >
                    <Ionicons name='shield-checkmark' size={20} color='#FFF' />
                    <Text style={styles.adminButtonText}>Admin Dashboard</Text>
                  </TouchableOpacity>
                )}

                {/* Actions */}
                <View style={styles.actionsCard}>
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={() => {
                      setShowSettingsModal(false);
                      setShowChangePasswordModal(true);
                    }}
                  >
                    <Ionicons name='key' size={24} color='#1f89ee' />
                    <Text style={styles.actionButtonText}>Change Password</Text>
                  </TouchableOpacity>
                  <View style={styles.actionDivider} />
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={handleRateApp}
                  >
                    <Ionicons name='star' size={24} color='#ffb724' />
                    <Text style={styles.actionButtonText}>Rate Master Touch</Text>
                  </TouchableOpacity>
                  <View style={styles.actionDivider} />
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={handleFeedback}
                  >
                    <Ionicons
                      name='chatbubble-ellipses'
                      size={24}
                      color='#1f89ee'
                    />
                    <Text style={styles.actionButtonText}>Send Feedback</Text>
                  </TouchableOpacity>
                  <View style={styles.actionDivider} />
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={handleSignOut}
                  >
                    <Ionicons name='log-out' size={24} color='#ffb724' />
                    <Text style={styles.actionButtonText}>Sign Out</Text>
                  </TouchableOpacity>
                </View>

                {/* Danger zone */}
                <View style={styles.dangerCard}>
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={handleDeleteAccount}
                  >
                    <Ionicons name='trash' size={24} color='#C62828' />
                    <Text style={styles.deleteAccountText}>Delete Account</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Change Password Modal */}
        <Modal
          visible={showChangePasswordModal}
          animationType='slide'
          transparent={true}
          statusBarTranslucent={Platform.OS === 'android'}
          onRequestClose={() => setShowChangePasswordModal(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.changePasswordOverlay}
            onLayout={changePasswordKb.onDialogLayout}
          >
            <TouchableOpacity
              style={{ flex: 1 }}
              activeOpacity={1}
              onPress={() => setShowChangePasswordModal(false)}
            />
            <View
              style={[
                styles.changePasswordSheet,
                { paddingBottom: insets.bottom + 16, marginBottom: changePasswordKb.kbOverlap },
              ]}
            >
              <View style={styles.sheetHandle} />
              <TouchableOpacity
                style={styles.sheetClose}
                onPress={() => setShowChangePasswordModal(false)}
              >
                <Ionicons name='close' size={20} color='#6B7280' />
              </TouchableOpacity>
              <Text style={styles.sheetTitle}>Change Password</Text>
              <Text style={styles.sheetSubtitle}>
                Choose a new password for your account
              </Text>

              <View style={styles.sheetInputWrapper}>
                <TextInput
                  style={styles.sheetInputInner}
                  placeholder='Current password'
                  placeholderTextColor='#9CA3AF'
                  secureTextEntry={!showCurrentPassword}
                  autoCapitalize='none'
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  autoFocus
                />
                <TouchableOpacity
                  onPress={() => setShowCurrentPassword((prev) => !prev)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showCurrentPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color='#78909C'
                  />
                </TouchableOpacity>
              </View>
              <View style={styles.sheetInputWrapper}>
                <TextInput
                  style={styles.sheetInputInner}
                  placeholder='New password'
                  placeholderTextColor='#9CA3AF'
                  secureTextEntry={!showNewPassword}
                  autoCapitalize='none'
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowNewPassword((prev) => !prev)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color='#78909C'
                  />
                </TouchableOpacity>
              </View>
              <View style={styles.sheetInputWrapper}>
                <TextInput
                  style={styles.sheetInputInner}
                  placeholder='Confirm new password'
                  placeholderTextColor='#9CA3AF'
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize='none'
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword((prev) => !prev)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color='#78909C'
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[
                  styles.sheetSaveButton,
                  changingPassword && { opacity: 0.5 },
                ]}
                onPress={handleChangePassword}
                disabled={changingPassword}
              >
                {changingPassword ? (
                  <ActivityIndicator color='#FFF' />
                ) : (
                  <Text style={styles.sheetSaveButtonText}>
                    Update Password
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Daily Target Modal */}
        <Modal
          visible={showTargetModal}
          animationType='slide'
          transparent={true}
          statusBarTranslucent={Platform.OS === 'android'}
          onRequestClose={() => setShowTargetModal(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
            onLayout={targetModalKb.onDialogLayout}
          >
            <View style={styles.modalOverlay}>
              <View style={[styles.modalContent, { marginBottom: targetModalKb.kbOverlap }]}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalEmoji}>🎯</Text>
                  <Text style={styles.modalTitle}>Set Daily Target</Text>
                  <Text style={styles.modalSubtitle}>
                    How many touches do you want to hit each day?
                  </Text>
                </View>

                <View style={styles.presetsList}>
                  {TARGET_PRESETS.map((preset) => (
                    <TouchableOpacity
                      key={preset.value}
                      style={[
                        styles.presetCard,
                        dailyTarget === preset.value && styles.presetCardActive,
                      ]}
                      onPress={() => handleSaveTarget(preset.value)}
                      disabled={savingTarget}
                    >
                      <Text style={styles.presetEmoji}>{preset.emoji}</Text>
                      <View style={styles.presetTextContainer}>
                        <Text
                          style={[
                            styles.presetValue,
                            dailyTarget === preset.value &&
                              styles.presetValueActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                        <Text style={styles.presetSubtitle}>
                          {preset.subtitle}
                        </Text>
                      </View>
                      {dailyTarget === preset.value && (
                        <Ionicons
                          name='checkmark-circle'
                          size={24}
                          color='#1f89ee'
                        />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.customSection}>
                  <Text style={styles.customLabel}>
                    Or enter a custom target
                  </Text>
                  <View style={styles.customRow}>
                    <TextInput
                      style={styles.customInput}
                      placeholder='e.g. 1500'
                      placeholderTextColor='#B0BEC5'
                      keyboardType='number-pad'
                      value={customTarget}
                      onChangeText={setCustomTarget}
                    />
                    <TouchableOpacity
                      style={[
                        styles.customButton,
                        (!customTarget || savingTarget) &&
                          styles.customButtonDisabled,
                      ]}
                      onPress={() => {
                        const target = parseInt(customTarget);
                        if (target > 0) {
                          handleSaveTarget(target);
                        }
                      }}
                      disabled={!customTarget || savingTarget}
                    >
                      {savingTarget ? (
                        <ActivityIndicator size='small' color='#FFF' />
                      ) : (
                        <Text style={styles.customButtonText}>Save</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => {
                    setShowTargetModal(false);
                    setCustomTarget('');
                  }}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Edit Name Modal */}
        <Modal
          visible={showNameModal}
          animationType='slide'
          transparent={true}
          statusBarTranslucent={Platform.OS === 'android'}
          onRequestClose={() => setShowNameModal(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
            onLayout={nameModalKb.onDialogLayout}
          >
            <View style={styles.modalOverlay}>
              <View style={[styles.modalContent, { marginBottom: nameModalKb.kbOverlap }]}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalEmoji}>✏️</Text>
                  <Text style={styles.modalTitle}>Edit Name</Text>
                  <Text style={styles.modalSubtitle}>
                    This is the name your teammates see
                  </Text>
                </View>

                <TextInput
                  style={styles.nameInput}
                  placeholder='Your name'
                  placeholderTextColor='#9CA3AF'
                  value={nameInput}
                  onChangeText={setNameInput}
                  maxLength={40}
                  autoFocus
                />

                <TouchableOpacity
                  style={[
                    styles.nameSaveButton,
                    (!nameInput.trim() || savingName) &&
                      styles.nameSaveButtonDisabled,
                  ]}
                  onPress={handleSaveName}
                  disabled={!nameInput.trim() || savingName}
                >
                  {savingName ? (
                    <ActivityIndicator color='#FFF' />
                  ) : (
                    <Text style={styles.nameSaveButtonText}>Save Name</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => {
                    setShowNameModal(false);
                    setNameInput('');
                  }}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>

      {/* Player Club Search Modal */}
      <Modal
        visible={showPlayerClubModal}
        animationType='slide'
        transparent={true}
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => {
          setShowPlayerClubModal(false);
          setPlayerClubQuery('');
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
          onLayout={playerClubModalKb.onDialogLayout}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { maxHeight: '80%', marginBottom: playerClubModalKb.kbOverlap }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalEmoji}>🏟️</Text>
                <Text style={styles.modalTitle}>Find Your Club</Text>
                <Text style={styles.modalSubtitle}>
                  Search for your soccer club or academy.
                </Text>
              </View>
              <View
                style={[
                  styles.nameInput,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 0,
                    paddingHorizontal: 14,
                    marginBottom: 12,
                  },
                ]}
              >
                <Ionicons
                  name='search-outline'
                  size={18}
                  color='#78909C'
                  style={{ marginRight: 8 }}
                />
                <TextInput
                  style={{
                    flex: 1,
                    fontSize: 16,
                    color: '#1a1a2e',
                    paddingVertical: 14,
                  }}
                  placeholder='Search club name...'
                  placeholderTextColor='#B0BEC5'
                  value={playerClubQuery}
                  onChangeText={setPlayerClubQuery}
                  autoFocus
                  autoCorrect={false}
                />
                {clubSearchFetching && (
                  <ActivityIndicator size='small' color='#1f89ee' />
                )}
              </View>
              <ScrollView
                style={{ maxHeight: 300 }}
                keyboardShouldPersistTaps='handled'
              >
                {playerClubQuery.trim().length >= 2 &&
                  clubSearchResults.length === 0 &&
                  !clubSearchFetching && (
                    <Text
                      style={{
                        textAlign: 'center',
                        color: '#78909C',
                        fontWeight: '600',
                        fontSize: 14,
                        marginTop: 12,
                      }}
                    >
                      No clubs found for "{playerClubQuery}"
                    </Text>
                  )}
                {clubSearchResults.map((club) => (
                  <TouchableOpacity
                    key={club.id}
                    style={[
                      styles.modalCancel,
                      styles.clubResultRow,
                      {
                        backgroundColor:
                          (profile as any)?.club_id === club.id
                            ? '#EBF4FF'
                            : '#F5F7FA',
                        borderColor:
                          (profile as any)?.club_id === club.id
                            ? '#1f89ee'
                            : '#E5E7EB',
                        borderWidth: 1.5,
                        marginBottom: 8,
                      },
                    ]}
                    onPress={() => handleSavePlayerClub(club.id)}
                    disabled={savingPlayerClub}
                    activeOpacity={0.8}
                  >
                    {club.logo_url ? (
                      <Image
                        source={{ uri: club.logo_url }}
                        style={styles.clubResultLogo}
                      />
                    ) : (
                      <Ionicons name='shield-outline' size={20} color='#78909C' />
                    )}
                    <Text
                      style={[styles.modalCancelText, { color: '#1a1a2e' }]}
                    >
                      {club.name}
                    </Text>
                    {savingPlayerClub && (
                      <ActivityIndicator
                        size='small'
                        color='#1f89ee'
                        style={{ marginLeft: 8 }}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setShowPlayerClubModal(false);
                  setPlayerClubQuery('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create Club Modal */}
      <Modal
        visible={showCreateClubModal}
        animationType='slide'
        transparent={true}
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => setShowCreateClubModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
          onLayout={createClubModalKb.onDialogLayout}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { marginBottom: createClubModalKb.kbOverlap }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalEmoji}>🏆</Text>
                <Text style={styles.modalTitle}>Create a Club</Text>
                <Text style={styles.modalSubtitle}>
                  Give your club a name. Share the code with other coaches to
                  link their teams.
                </Text>
              </View>
              <TextInput
                style={styles.nameInput}
                placeholder='Club name (e.g. FC Scottsdale)'
                placeholderTextColor='#9CA3AF'
                value={clubNameInput}
                onChangeText={setClubNameInput}
                autoFocus
              />
              <TouchableOpacity
                style={[
                  styles.nameSaveButton,
                  (!clubNameInput.trim() || savingClub) &&
                    styles.nameSaveButtonDisabled,
                ]}
                onPress={handleCreateClub}
                disabled={!clubNameInput.trim() || savingClub}
              >
                {savingClub ? (
                  <ActivityIndicator color='#FFF' />
                ) : (
                  <Text style={styles.nameSaveButtonText}>Create Club</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setShowCreateClubModal(false);
                  setClubNameInput('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Coach Club Search Modal */}
      <Modal
        visible={showCoachClubSearchModal}
        animationType='slide'
        transparent={true}
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => {
          setShowCoachClubSearchModal(false);
          setCoachClubQuery('');
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
          onLayout={coachClubSearchModalKb.onDialogLayout}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { maxHeight: '80%', marginBottom: coachClubSearchModalKb.kbOverlap }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalEmoji}>🔍</Text>
                <Text style={styles.modalTitle}>Find Your Club</Text>
                <Text style={styles.modalSubtitle}>
                  Search for your club or academy. Every team you coach moves
                  with you.
                </Text>
              </View>
              <TextInput
                style={styles.nameInput}
                placeholder='Search club name...'
                placeholderTextColor='#9CA3AF'
                value={coachClubQuery}
                onChangeText={setCoachClubQuery}
                autoFocus
              />
              {coachClubSearchFetching && (
                <ActivityIndicator size='small' color='#1f89ee' />
              )}
              <ScrollView
                style={{ width: '100%', maxHeight: 200 }}
                keyboardShouldPersistTaps='handled'
              >
                {coachClubQuery.trim().length >= 2 &&
                  coachClubSearchResults.length === 0 &&
                  !coachClubSearchFetching && (
                    <Text style={styles.modalSubtitle}>
                      No clubs found for "{coachClubQuery}"
                    </Text>
                  )}
                {coachClubSearchResults.map((club) => (
                  <TouchableOpacity
                    key={club.id}
                    style={[
                      styles.modalCancel,
                      styles.clubResultRow,
                      {
                        backgroundColor: '#F5F7FA',
                        borderColor: '#E5E7EB',
                        borderWidth: 1.5,
                        marginBottom: 8,
                      },
                    ]}
                    onPress={() => handleJoinClubBySearch(club.id, club.name)}
                    disabled={savingClub}
                  >
                    {club.logo_url ? (
                      <Image
                        source={{ uri: club.logo_url }}
                        style={styles.clubResultLogo}
                      />
                    ) : (
                      <Ionicons name='shield-outline' size={20} color='#78909C' />
                    )}
                    <Text
                      style={[styles.modalCancelText, { color: '#1a1a2e' }]}
                    >
                      {club.name}
                    </Text>
                    {savingClub && (
                      <ActivityIndicator
                        size='small'
                        color='#1f89ee'
                        style={{ marginLeft: 8 }}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setShowCoachClubSearchModal(false);
                  setCoachClubQuery('');
                  setShowCreateClubModal(true);
                }}
              >
                <Text style={[styles.modalCancelText, { color: '#1f89ee' }]}>
                  Can&apos;t find it? Create a club
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setShowCoachClubSearchModal(false);
                  setCoachClubQuery('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Badge Detail Modal */}
      <Modal
        visible={!!selectedBadge}
        animationType='fade'
        transparent={true}
        onRequestClose={() => setSelectedBadge(null)}
      >
        <TouchableOpacity
          style={styles.badgeModalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedBadge(null)}
        >
          <View style={styles.badgeModalCard}>
            <View
              style={[
                styles.badgeModalIconRing,
                selectedBadge?.isEarned
                  ? {
                      backgroundColor: selectedBadge.badge.color + '22',
                      borderColor: selectedBadge.badge.color,
                    }
                  : { backgroundColor: '#F3F4F6', borderColor: '#E5E7EB' },
              ]}
            >
              <Ionicons
                name={selectedBadge?.badge.icon as any}
                size={32}
                color={
                  selectedBadge?.isEarned
                    ? selectedBadge.badge.color
                    : '#C4C4C4'
                }
              />
            </View>
            <Text
              style={[
                styles.badgeModalName,
                selectedBadge?.isEarned && { color: selectedBadge.badge.color },
              ]}
            >
              {selectedBadge?.badge.name}
            </Text>
            <Text style={styles.badgeModalDesc}>
              {selectedBadge?.badge.description}
            </Text>
            {selectedBadge?.isEarned &&
              selectedBadge.badge.id &&
              (badgeCounts[selectedBadge.badge.id] ?? 1) > 1 && (
                <Text
                  style={[
                    styles.badgeModalCount,
                    { color: selectedBadge.badge.color },
                  ]}
                >
                  ×{badgeCounts[selectedBadge.badge.id]} earned
                </Text>
              )}
            <View
              style={[
                styles.badgeModalStatus,
                selectedBadge?.isEarned
                  ? styles.badgeModalStatusEarned
                  : styles.badgeModalStatusLocked,
              ]}
            >
              <Ionicons
                name={
                  selectedBadge?.isEarned ? 'checkmark-circle' : 'lock-closed'
                }
                size={14}
                color={selectedBadge?.isEarned ? '#065F46' : '#6B7280'}
              />
              <Text
                style={[
                  styles.badgeModalStatusText,
                  selectedBadge?.isEarned
                    ? styles.badgeModalStatusTextEarned
                    : styles.badgeModalStatusTextLocked,
                ]}
              >
                {selectedBadge?.isEarned ? 'EARNED' : 'LOCKED'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
};

export default ProfilePage;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PAGE_BG,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },

  // HEADER
  header: {
    alignItems: 'center',
    marginTop: -20,
    marginHorizontal: -20,
    marginBottom: 16,
    paddingTop: 14,
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  headerGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarGlow: {
    position: 'absolute',
    top: -8,
    left: -8,
    right: -8,
    bottom: -8,
    borderRadius: 68,
    backgroundColor: '#FFFFFF',
    opacity: 0.2,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 6,
    borderColor: '#FFF',
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#1f89ee',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFF',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  editNameButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  role: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 8,
  },
  goalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EBF4FF',
    borderWidth: 1,
    borderColor: '#1f89ee',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 8,
  },
  goalChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  goalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  goalOptionRowSelected: {
    borderColor: '#1f89ee',
    backgroundColor: '#EBF4FF',
  },
  goalOptionEmoji: {
    fontSize: 20,
  },
  goalOptionLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  goalOptionLabelSelected: {
    color: '#1f89ee',
  },
  targetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E8EAF6',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
  targetText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1f89ee',
  },

  // LIFETIME STATS CARD
  lifetimeCard: {
    backgroundColor: '#1f89ee',
    padding: 24,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#1f89ee',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  lifetimeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  lifetimeEmoji: {
    fontSize: 28,
  },
  lifetimeTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFF',
  },
  bigStatContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  bigStatValue: {
    fontSize: 48,
    fontWeight: '900',
    color: '#FFF',
    marginBottom: 4,
  },
  bigStatLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.8)',
  },
  lifetimeGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  lifetimeStat: {
    alignItems: 'center',
  },
  lifetimeStatValue: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFD54F',
    marginBottom: 4,
  },
  lifetimeStatLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.8)',
  },

  // STREAKS CARD
  streaksCard: {
    backgroundColor: '#FFF',
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streakIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFF3E0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  streakEmoji: {
    fontSize: 28,
  },
  streakInfo: {
    flex: 1,
  },
  streakValue: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  streakLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
  },
  streakDivider: {
    width: 1,
    height: 50,
    backgroundColor: '#E0E0E0',
    marginHorizontal: 16,
  },
  freezeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
  },
  freezeBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1f89ee',
  },

  // INFO CARD
  infoCard: {
    backgroundColor: '#FFF',
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 16,
  },
  infoIconBg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F5F7FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a2e',
  },

  // TEAM BUTTONS
  teamButtonsContainer: {
    gap: 12,
    marginBottom: 16,
  },
  joinTeamButton: {
    flexDirection: 'row',
    backgroundColor: '#1f89ee',
    padding: 20,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: '#1f89ee',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  joinTeamButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  createTeamButton: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    padding: 20,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 2,
    borderColor: '#1f89ee',
  },
  createTeamButtonText: {
    color: '#1f89ee',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  adminButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    paddingVertical: 14,
    marginBottom: 12,
    shadowColor: '#1a1a2e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  adminButtonText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 0.3,
  },

  // ACTIONS CARD
  actionsCard: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    overflow: 'hidden',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  deleteAccountText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#C62828',
  },
  dangerCard: {
    backgroundColor: '#FFF5F5',
    borderRadius: 24,
    marginTop: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#FFCDD2',
    overflow: 'hidden',
  },
  actionDivider: {
    height: 1,
    backgroundColor: '#F0F4F8',
    marginHorizontal: 20,
  },

  xpPill: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginBottom: 10,
  },
  xpPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  xpProgressContainer: {
    width: '100%',
    paddingHorizontal: 4,
    marginBottom: 10,
    gap: 5,
  },
  xpProgressTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  xpProgressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  xpProgressLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
  },
  roadmapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#ffb724',
  },
  roadmapButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffb724',
  },
  headerOverscroll: {
    position: 'absolute',
    top: -1000,
    left: 0,
    right: 0,
    height: 1000,
    backgroundColor: HERO_BG,
  },
  settingsGearButton: {
    position: 'absolute',
    top: 14,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  changePasswordOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  changePasswordSheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  sheetClose: {
    position: 'absolute',
    top: 16,
    right: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 6,
  },
  sheetSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginBottom: 20,
  },
  sheetInput: {
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a2e',
    marginBottom: 12,
  },
  sheetInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  sheetInputInner: {
    flex: 1,
    paddingVertical: 13,
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a2e',
  },
  sheetSaveButton: {
    backgroundColor: '#1f89ee',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  sheetSaveButtonText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFF',
  },
  settingsSheet: {
    backgroundColor: '#F5F7FA',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '90%',
  },
  settingsSheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  settingsSheetClose: {
    position: 'absolute',
    top: 16,
    right: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  settingsSheetTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 16,
    marginTop: 4,
  },

  // VERSION
  version: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#B0BEC5',
  },

  // SETTINGS CARD
  settingsCard: {
    backgroundColor: '#FFF',
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  createTeamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#1f89ee',
    borderStyle: 'dashed',
    marginBottom: 16,
  },
  createTeamBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1f89ee',
  },
  badgesCard: {
    backgroundColor: '#1E1A3A',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#1E1A3A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  badgesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  badgesTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFF',
  },
  badgesCount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#A78BFA',
  },
  squadTrophyRow: {
    gap: 12,
  },
  squadTrophyChip: {
    width: 84,
    alignItems: 'center',
  },
  squadTrophyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffb72422',
    borderWidth: 1.5,
    borderColor: '#ffb724',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  squadTrophyName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFF',
    textAlign: 'center',
  },
  squadTrophyDate: {
    fontSize: 10,
    fontWeight: '600',
    color: '#A78BFA',
    marginTop: 2,
  },
  badgeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  badgeModalCard: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 28,
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: 10,
  },
  badgeModalIconRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  badgeModalName: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    textAlign: 'center',
  },
  badgeModalCount: {
    fontSize: 15,
    fontWeight: '900',
  },
  badgeModalDesc: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  badgeModalStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 4,
  },
  badgeModalStatusEarned: {
    backgroundColor: '#D1FAE5',
  },
  badgeModalStatusLocked: {
    backgroundColor: '#F3F4F6',
  },
  badgeModalStatusText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  badgeModalStatusTextEarned: {
    color: '#065F46',
  },
  badgeModalStatusTextLocked: {
    color: '#6B7280',
  },
  settingsTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  settingsRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  settingsRowLeftFlex: {
    flex: 1,
    marginRight: 8,
  },
  settingsTextFlex: {
    flex: 1,
  },
  settingsSubValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 1,
  },
  visibilitySwitch: {
    flexDirection: 'row',
    backgroundColor: '#F0F4F8',
    borderRadius: 12,
    padding: 3,
    marginBottom: 8,
  },
  visibilityOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  visibilityOptionActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  visibilityText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
  },
  visibilityTextActive: {
    color: '#1f89ee',
  },
  settingsIconBg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E8EAF6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsIconImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  settingsLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
    marginBottom: 2,
  },
  settingsValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  switchViewText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },

  // MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 28,
    width: '100%',
    maxWidth: 360,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  modalEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
  },
  presetsList: {
    gap: 10,
    marginBottom: 24,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: 14,
  },
  presetCardActive: {
    backgroundColor: '#E8EAF6',
    borderColor: '#1f89ee',
  },
  presetEmoji: {
    fontSize: 28,
  },
  presetTextContainer: {
    flex: 1,
  },
  presetValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  presetValueActive: {
    color: '#1f89ee',
  },
  presetSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 2,
  },
  customSection: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 20,
    marginBottom: 16,
  },
  customLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
    marginBottom: 12,
  },
  customRow: {
    flexDirection: 'row',
    gap: 12,
  },
  customInput: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a2e',
    borderWidth: 2,
    borderColor: '#E5E7EB',
  },
  customButton: {
    backgroundColor: '#1f89ee',
    paddingHorizontal: 28,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customButtonDisabled: {
    backgroundColor: '#B0BEC5',
  },
  customButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  modalCancel: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#78909C',
  },
  clubResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  clubResultLogo: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  nameInput: {
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    padding: 16,
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a2e',
    borderWidth: 2,
    borderColor: '#E5E7EB',
    marginBottom: 16,
  },
  nameSaveButton: {
    backgroundColor: '#1f89ee',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 4,
  },
  nameSaveButtonDisabled: {
    opacity: 0.4,
  },
  nameSaveButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
  },

  // MY TEAM CARD (non-coach players with a team)
  myTeamCard: {
    backgroundColor: '#F0F7FF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  myTeamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  myTeamName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  myTeamCodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78909C',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  myTeamCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1f89ee',
    letterSpacing: 3,
    marginBottom: 14,
  },
  myTeamActions: {
    flexDirection: 'row',
    gap: 10,
  },
  myTeamCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: '#1f89ee',
  },
  myTeamCopyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  myTeamLeaveBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  myTeamLeaveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
  },

  settingsDivider: {
    height: 1,
    backgroundColor: '#F0F4F8',
    marginVertical: 4,
  },
  locationEditBtn: {
    paddingVertical: 6,
    paddingBottom: 8,
  },
  locationEditBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  locationInputsContainer: {
    gap: 8,
    paddingBottom: 8,
  },
  locationInput: {
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a2e',
    backgroundColor: '#FFF',
  },
  locationSaveBtn: {
    backgroundColor: '#31af4d',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  locationSaveBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFF',
  },

  // CLUB CARD (coaches)
  clubCard: {
    backgroundColor: '#F0F7FF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  clubCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  claimClubBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  claimClubBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  clubCardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  clubChangeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  clubChangeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  clubLogoContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clubLogoImage: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  clubLogoCameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1f89ee',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#F0F7FF',
  },
  clubCardCodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78909C',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  clubCardCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1f89ee',
    letterSpacing: 3,
    marginBottom: 12,
  },
  clubCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderColor: '#1f89ee',
  },
  clubCopyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  clubSetupCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  clubSetupTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1a1a2e',
    marginBottom: 4,
  },
  clubSetupSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    lineHeight: 19,
    marginBottom: 14,
  },
  clubSetupButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  clubCreateBtn: {
    flex: 1,
    backgroundColor: '#1f89ee',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  clubCreateBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFF',
  },
  clubJoinBtn: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#1f89ee',
  },
  clubJoinBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1f89ee',
  },
});

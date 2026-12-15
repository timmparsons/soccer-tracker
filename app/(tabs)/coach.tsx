import InvitePlayersCard from '@/components/CoachDashboard/InvitePlayersCard';
import RosterCard from '@/components/CoachDashboard/RosterCard';
import SampleTeamPreview from '@/components/CoachDashboard/SampleTeamPreview';
import TrainingToolsCard from '@/components/CoachDashboard/TrainingToolsCard';
import { PlayerStats, useCoachTeamPlayers } from '@/hooks/useCoachTeamPlayers';
import { useCoachTeams } from '@/hooks/useCoachTeams';
import { useProfile } from '@/hooks/useProfile';
import { useTeamDailySessions } from '@/hooks/useTeamDailySessions';
import { useUser } from '@/hooks/useUser';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

// Keep the invite banner above the roster until the team is this big
const INVITE_BANNER_MAX_PLAYERS = 5;

export default function CoachDashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data: user } = useUser();
  const { data: profile, refetch: refetchProfile } = useProfile(user?.id);
  const { data: coachTeams = [], refetch: refetchCoachTeams } = useCoachTeams(user?.id);

  // Team switcher state
  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [switchingTeam, setSwitchingTeam] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);
  const [cellInfo, setCellInfo] = useState<{ player: PlayerStats; date: string } | null>(null);

  // Get team info
  const { data: team } = useQuery({
    queryKey: ['coach-team', profile?.team_id],
    enabled: !!profile?.team_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teams')
        .select('*')
        .eq('id', profile!.team_id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // Get team players with comprehensive stats
  const {
    data: teamPlayers,
    isLoading,
    refetch,
  } = useCoachTeamPlayers(profile?.team_id);

  // Invite banner dismissal is remembered per team on this device
  const [inviteBannerDismissed, setInviteBannerDismissed] = useState(true);
  useEffect(() => {
    if (!profile?.team_id) return;
    AsyncStorage.getItem(`inviteBannerDismissed:${profile.team_id}`)
      .then((v) => setInviteBannerDismissed(v === 'true'))
      .catch(() => setInviteBannerDismissed(false));
  }, [profile?.team_id]);

  const dismissInviteBanner = () => {
    setInviteBannerDismissed(true);
    if (profile?.team_id) {
      AsyncStorage.setItem(`inviteBannerDismissed:${profile.team_id}`, 'true').catch(() => {});
    }
  };

  // Stable player IDs for the week-grid session query
  const playerIds = useMemo(() => teamPlayers?.map((p) => p.id) ?? [], [teamPlayers]);
  const { sessionMap, weekDates } = useTeamDailySessions(profile?.team_id, playerIds);

  // Refetch on focus
  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchProfile();
      refetchCoachTeams();
    }, [refetch, refetchProfile, refetchCoachTeams])
  );

  // Pull to refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  // Sort players: consistency first (days active), then volume
  // Must be before early returns — rules of hooks
  const sortedPlayers = useMemo(
    () =>
      [...(teamPlayers ?? [])].sort(
        (a, b) =>
          b.days_active_this_week - a.days_active_this_week ||
          b.week_touches - a.week_touches,
      ),
    [teamPlayers],
  );

  // Redirect if not a coach
  if (!profile?.is_coach) {
    return (
      <View style={styles.accessDenied}>
        <Ionicons name="lock-closed" size={48} color="#6B7280" />
        <Text style={styles.accessDeniedText}>Coach Access Only</Text>
      </View>
    );
  }

  if (isLoading) {
    return <View style={styles.loading} />;
  }

  if (!profile?.team_id) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.noTeamState}>
          <Ionicons name="people-outline" size={56} color="#D1D5DB" />
          <Text style={styles.noTeamTitle}>No team yet</Text>
          <Text style={styles.noTeamSubtitle}>
            Create your first team to start tracking your players.
          </Text>
          <TouchableOpacity
            style={styles.noTeamButton}
            onPress={() => router.push('/(modals)/create-team')}
            activeOpacity={0.8}
          >
            <Text style={styles.noTeamButtonText}>Create Team</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Calculate comprehensive team stats
  const totalPlayers = teamPlayers?.length || 0;
  const activePlayers = teamPlayers?.filter((p) => p.today_touches > 0).length || 0;

  // Roster grouping: active-today players surface first, 0-touch players are
  // visually separated/muted below so the coach's eye lands on who trained.
  const activeTodayPlayers = sortedPlayers.filter((p) => p.today_touches > 0);
  const inactiveTodayPlayers = sortedPlayers.filter((p) => p.today_touches === 0);

  const teamTodayTouches = teamPlayers?.reduce((sum, p) => sum + p.today_touches, 0) || 0;
  const teamWeekTouches = teamPlayers?.reduce((sum, p) => sum + p.week_touches, 0) || 0;
  const teamTotalTouches = teamPlayers?.reduce((sum, p) => sum + p.total_touches, 0) || 0;

  // Team averages
  const avgWeekTouches = totalPlayers > 0 ? Math.round(teamWeekTouches / totalPlayers) : 0;
  const avgDailyTouches = totalPlayers > 0 ? Math.round(teamWeekTouches / 7 / totalPlayers) : 0;

  // Team TPM (weighted average)
  const totalWeekMinutes = teamPlayers?.reduce((sum, p) => sum + p.week_minutes, 0) || 0;
  const teamAvgTpm = totalWeekMinutes > 0 ? Math.round(teamWeekTouches / totalWeekMinutes) : 0;

  // Team game-speed % (weighted average)
  const teamWeekGameSpeedTouches = teamPlayers?.reduce((sum, p) => sum + p.week_game_speed_touches, 0) || 0;
  const teamGameSpeedPct = teamWeekTouches > 0 ? Math.round((teamWeekGameSpeedTouches / teamWeekTouches) * 100) : 0;

  // Players who hit their target today
  const playersHitTarget = teamPlayers?.filter((p) => p.today_touches >= p.daily_target).length || 0;

  // Top performer this week
  const topPerformer = teamPlayers && teamPlayers.length > 0 ? teamPlayers[0] : null;

  const renderPlayerCard = (player: PlayerStats) => (
    <RosterCard
      key={player.id}
      player={player}
      weekDates={weekDates}
      sessionMap={sessionMap}
      isExpanded={expandedPlayerId === player.id}
      onToggleExpand={() =>
        setExpandedPlayerId(expandedPlayerId === player.id ? null : player.id)
      }
      onCellPress={(date) => setCellInfo({ player, date })}
      onViewProfile={() => router.push({ pathname: '/player/[id]', params: { id: player.id } })}
      isInactiveToday={player.today_touches === 0}
    />
  );

  const handleSwitchTeam = async (teamId: string) => {
    if (!user?.id || teamId === profile?.team_id) {
      setSwitcherVisible(false);
      return;
    }
    setSwitchingTeam(true);
    await supabase.from('profiles').update({ team_id: teamId }).eq('id', user.id);
    await refetchProfile();
    setSwitchingTeam(false);
    setSwitcherVisible(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTextContainer}>
          {coachTeams.length > 1 ? (
            <TouchableOpacity
              style={styles.teamSwitcherPill}
              onPress={() => setSwitcherVisible(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.headerTitle} numberOfLines={1}>
                {team?.name || 'My Team'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#ffb724" />
            </TouchableOpacity>
          ) : (
            <Text style={styles.headerTitle}>{team?.name || 'My Team'}</Text>
          )}
          {totalPlayers === 0 ? (
            <Text style={styles.headerSubtitle}>Waiting for players to join</Text>
          ) : (
            <Text style={styles.headerSubtitle}>
              {activePlayers}/{totalPlayers} active today
              {playersHitTarget > 0 ? ` · ${playersHitTarget} hit target` : ''}
              {teamAvgTpm > 0 ? ` · ${teamAvgTpm}/min` : ''}
              {teamGameSpeedPct > 0 ? ` · ${teamGameSpeedPct}% game speed` : ''}
            </Text>
          )}
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={() => router.push('/(tabs)/profile')} activeOpacity={0.8}>
            <View style={styles.headerAvatarGlow} />
            <Image
              source={{ uri: profile?.avatar_url || 'https://cdn-icons-png.flaticon.com/512/4140/4140037.png' }}
              style={styles.headerAvatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {team && totalPlayers > 0 && totalPlayers < INVITE_BANNER_MAX_PLAYERS && !inviteBannerDismissed && (
          <InvitePlayersCard
            team={team}
            joinedCount={totalPlayers}
            compact
            onDismiss={dismissInviteBanner}
          />
        )}

        <TrainingToolsCard />

        {/* Roster */}
        <View style={styles.playerList}>
          {sortedPlayers.length > 0 ? (
            <>
              {activeTodayPlayers.map(renderPlayerCard)}
              {inactiveTodayPlayers.length > 0 && (
                <View style={styles.inactiveDivider}>
                  <View style={styles.inactiveDividerLine} />
                  <Text style={styles.inactiveDividerText}>
                    Not Trained Today ({inactiveTodayPlayers.length})
                  </Text>
                  <View style={styles.inactiveDividerLine} />
                </View>
              )}
              {inactiveTodayPlayers.map(renderPlayerCard)}
            </>
          ) : team ? (
            <>
              <InvitePlayersCard team={team} joinedCount={0} />
              <SampleTeamPreview />
            </>
          ) : null}
        </View>

      </ScrollView>

      {/* TEAM SWITCHER MODAL */}
      {coachTeams.length > 1 && (
        <Modal transparent visible={switcherVisible} animationType="fade" onRequestClose={() => setSwitcherVisible(false)}>
          <TouchableOpacity style={styles.switcherOverlay} activeOpacity={1} onPress={() => setSwitcherVisible(false)}>
            <View style={[styles.switcherSheet, { paddingBottom: Math.max(36, insets.bottom + 20) }]}>
              <Text style={styles.switcherTitle}>Switch Team</Text>
              {coachTeams.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.switcherRow, t.id === profile?.team_id && styles.switcherRowActive]}
                  onPress={() => handleSwitchTeam(t.id)}
                  disabled={switchingTeam}
                >
                  <Text style={[styles.switcherRowText, t.id === profile?.team_id && styles.switcherRowTextActive]}>
                    {t.name}
                  </Text>
                  {t.id === profile?.team_id && <Ionicons name="checkmark" size={18} color="#1f89ee" />}
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.switcherCreateRow}
                onPress={() => { setSwitcherVisible(false); router.push('/(modals)/create-team'); }}
              >
                <Ionicons name="add-circle-outline" size={18} color="#1f89ee" />
                <Text style={styles.switcherCreateText}>Create New Team</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* CELL INFO SHEET */}
      {cellInfo && (() => {
        const { player, date } = cellInfo;
        const touches = sessionMap[player.id]?.[date]?.touches ?? 0;
        const hitTarget = touches >= player.daily_target;
        const dateObj = new Date(date + 'T00:00:00');
        const dateLabel = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
        return (
          <Modal transparent visible animationType="slide" onRequestClose={() => setCellInfo(null)}>
            <View style={styles.modalOverlay}>
              <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setCellInfo(null)} />
              <View style={[styles.cellInfoSheet, { paddingBottom: Math.max(40, insets.bottom + 24) }]}>
                <View style={styles.cellInfoHeader}>
                  <Image
                    source={{ uri: player.avatar_url || 'https://cdn-icons-png.flaticon.com/512/4140/4140037.png' }}
                    style={styles.cellInfoAvatar}
                  />
                  <View>
                    <Text style={styles.cellInfoName}>{player.display_name || player.name}</Text>
                    <Text style={styles.cellInfoDate}>{dateLabel}</Text>
                  </View>
                </View>
                <View style={styles.cellInfoStats}>
                  <View style={styles.cellInfoStat}>
                    <Text style={styles.cellInfoStatValue}>{touches.toLocaleString()}</Text>
                    <Text style={styles.cellInfoStatLabel}>Touches</Text>
                  </View>
                  <View style={styles.cellInfoStat}>
                    <Text style={styles.cellInfoStatValue}>{player.daily_target.toLocaleString()}</Text>
                    <Text style={styles.cellInfoStatLabel}>Target</Text>
                  </View>
                  <View style={styles.cellInfoStat}>
                    <Text style={[styles.cellInfoStatValue, { color: hitTarget ? '#31af4d' : '#EF4444' }]}>
                      {hitTarget ? '✓' : '✗'}
                    </Text>
                    <Text style={styles.cellInfoStatLabel}>{hitTarget ? 'Hit target' : 'Missed'}</Text>
                  </View>
                </View>
              </View>
            </View>
          </Modal>
        );
      })()}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accessDenied: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  accessDeniedText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#6B7280',
  },
  noTeamState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    gap: 12,
  },
  noTeamTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
    marginTop: 4,
  },
  noTeamSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    lineHeight: 22,
  },
  noTeamButton: {
    marginTop: 8,
    backgroundColor: '#1f89ee',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  noTeamButtonText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFF',
  },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFF',
    marginBottom: 0,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: '#1f89ee',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
  },
  tabTextActive: {
    color: '#1f89ee',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: '#F5F7FA',
  },
  headerTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: '#FFF',
  },
  headerAvatarGlow: {
    position: 'absolute',
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
    borderRadius: 32,
    backgroundColor: '#1f89ee',
    opacity: 0.25,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  teamSwitcherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  switcherOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  switcherSheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    gap: 4,
  },
  switcherTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#78909C',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  switcherRowActive: {
    backgroundColor: '#EBF4FF',
  },
  switcherRowText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  switcherRowTextActive: {
    color: '#1f89ee',
  },
  switcherCreateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  switcherCreateText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1f89ee',
  },
  headerSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 2,
  },

  // Tips Card

  removePlayerBtn: {
    paddingLeft: 4,
  },

  // Overview Card
  overviewCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  overviewGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  overviewItem: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  overviewEmoji: {
    fontSize: 24,
    marginBottom: 8,
  },
  overviewValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 4,
  },
  overviewLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1a1a2e',
  },

  // Top Performer Card
  topPerformerCard: {
    backgroundColor: '#FFF9E6',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#FFE082',
  },
  topPerformerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  topPerformerEmoji: {
    fontSize: 20,
  },
  topPerformerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
    textTransform: 'uppercase',
  },
  topPerformerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topPerformerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#FFD700',
  },
  topPerformerInfo: {
    flex: 1,
  },
  topPerformerName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  topPerformerStats: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
  },
  topPerformerBadge: {
    backgroundColor: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  topPerformerBadgeText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#F59E0B',
  },

  // Attention Card

  // Player Rankings
  playerList: {
    marginBottom: 20,
  },
  inactiveDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  inactiveDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  inactiveDividerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },

  // Cell info sheet
  cellInfoSheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  cellInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
  },
  cellInfoAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E5E7EB',
  },
  cellInfoName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  cellInfoDate: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 2,
  },
  cellInfoStats: {
    flexDirection: 'row',
    backgroundColor: '#F5F7FA',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    gap: 8,
  },
  cellInfoStat: {
    flex: 1,
    alignItems: 'center',
  },
  cellInfoStatValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  cellInfoStatLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78909C',
    textTransform: 'uppercase',
    marginTop: 2,
  },
});

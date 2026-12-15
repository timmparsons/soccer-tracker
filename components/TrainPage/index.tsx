import ChallengesCard from '@/components/HomePage/ChallengesCard';
import FreePlayTimer from '@/components/FreePlayTimer';
import PageHeader from '@/components/common/PageHeader';
import { PAGE_BG } from '@/constants/colors';
import { FOCUS_AREAS } from '@/constants/focusAreas';
import BadgeEarnedModal from '@/components/modals/BadgeEarnedModal';
import ConfirmSubmitCard, { computePace, SUSPICIOUS_TOUCHES_PER_SEC } from '@/components/modals/ConfirmSubmitCard';
import LogSessionModal from '@/components/modals/LogSessionModal';
import GameSpeedPrompt, { SessionFocus } from '@/components/modals/GameSpeedPrompt';
import VinnieCelebrationModal from '@/components/modals/VinnieCelebrationModal';
import VinnieGameSpeedModal from '@/components/modals/VinnieGameSpeedModal';
import { useAllBadges } from '@/hooks/useBadges';
import { useChallengeNotifications } from '@/hooks/useChallengeNotifications';
import { useProfile } from '@/hooks/useProfile';
import { useActiveStreak, useJugglingRecord, useTouchTracking } from '@/hooks/useTouchTracking';
import { useUser } from '@/hooks/useUser';
import { useAndroidModalKeyboard } from '@/hooks/useAndroidModalKeyboard';
import { pickDailyCircuit, useWorkoutLibrary } from '@/hooks/useWorkouts';
import { useQueryClient } from '@tanstack/react-query';
import { track } from '@/lib/analytics';
import { supabase } from '@/lib/supabase';
import { getDisplayName } from '@/utils/getDisplayName';
import { getLocalDate } from '@/utils/getLocalDate';
import { MAX_SESSION_TOUCHES, MAX_DAILY_TOUCHES, getTodayTouchTotal } from '@/lib/touchLimits';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';


const TrainPage = () => {
  const { data: user } = useUser();
  const { data: profile } = useProfile(user?.id);
  const router = useRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const { workouts: circuitWorkouts } = useWorkoutLibrary();
  const fiveMinCircuit = pickDailyCircuit(circuitWorkouts, 300);
  const tenMinCircuit = pickDailyCircuit(circuitWorkouts, 600);

  useFocusEffect(
    useCallback(() => {
      track('train_viewed');
    }, []),
  );
  // Free Play timer + score prompt
  const [showScoreModal, setShowScoreModal] = useState(false);
  const [scoreInput, setScoreInput] = useState('');
  const [submittingScore, setSubmittingScore] = useState(false);
  const [showScoreConfirm, setShowScoreConfirm] = useState(false);
  const [freeTimerDuration, setFreeTimerDuration] = useState(0);
  const [showTimerPicker, setShowTimerPicker] = useState(false);
  const { onDialogLayout: onScoreDialogLayout, kbOverlap: scoreKbOverlap } = useAndroidModalKeyboard();
  const [showVinnieCelebration, setShowVinnieCelebration] = useState(false);
  const [showGameSpeedModal, setShowGameSpeedModal] = useState(false);
  const [celebrationTouches, setCelebrationTouches] = useState(0);
  const [celebrationFreestyle, setCelebrationFreestyle] = useState(false);
  const [earnedBadges, setEarnedBadges] = useState<string[]>([]);
  const [showBadgeModal, setShowBadgeModal] = useState(false);
  const [scoreSessionFocus, setScoreSessionFocus] = useState<SessionFocus | null>(null);
  const [scoreFocusAreas, setScoreFocusAreas] = useState<string[]>([]);
  const { data: allBadges = [] } = useAllBadges();
  // Show Vinnie's game-speed pep talk once per day on first visit to Train.
  useEffect(() => {
    if (!user?.id) return;
    const today = getLocalDate();
    const key = `vinnieGameSpeedShownDate-${user.id}`;
    AsyncStorage.getItem(key).then((stored) => {
      if (stored !== today) {
        setShowGameSpeedModal(true);
        AsyncStorage.setItem(key, today);
      }
    });
  }, [user?.id]);

  const scrollViewRef = useRef<ScrollView>(null);
  const [challengesLayoutY, setChallengesLayoutY] = useState(0);
  const [challengeExpandSignal, setChallengeExpandSignal] = useState(0);

  const handleScrollToChallenges = useCallback(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: challengesLayoutY, animated: true });
      setChallengeExpandSignal((s) => s + 1);
    }, 300);
  }, [challengesLayoutY]);

  const challengeNotifications = useChallengeNotifications(handleScrollToChallenges);

  const queryClient = useQueryClient();
  const { data: touchStats, isLoading, refetch } = useTouchTracking(user?.id);
  const { data: activeStreakStats } = useActiveStreak(user?.id);
  const { data: jugglePB = 0 } = useJugglingRecord(user?.id);

  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleSessionLogged = (includesChallengeInvalidation = false) => {
    refetch();
    if (includesChallengeInvalidation) {
      queryClient.invalidateQueries({ queryKey: ['challenge-stats'] });
      queryClient.invalidateQueries({ queryKey: ['today-challenge'] });
    }
  };

  const handleSubmitScore = async () => {
    const score = parseInt(scoreInput);
    if (!score || score <= 0) {
      Alert.alert('Invalid Score', 'Please enter a valid number');
      return;
    }

    if (score > MAX_SESSION_TOUCHES) {
      Alert.alert('Too many touches', `Maximum is ${MAX_SESSION_TOUCHES.toLocaleString()} per session.`);
      return;
    }

    if (!user?.id) return;

    const scorePace = computePace(score, freeTimerDuration);
    const scoreRequiresConfirm = scorePace !== null && scorePace > SUSPICIOUS_TOUCHES_PER_SEC;
    if (scoreRequiresConfirm && !showScoreConfirm) {
      setShowScoreConfirm(true);
      return;
    }

    const today = getLocalDate();
    const todayTotal = await getTodayTouchTotal(user.id, today);
    if (todayTotal + score > MAX_DAILY_TOUCHES) {
      const remaining = Math.max(0, MAX_DAILY_TOUCHES - todayTotal);
      Alert.alert(
        'Daily limit reached',
        remaining > 0
          ? `You've logged ${todayTotal.toLocaleString()} touches today. You can log up to ${remaining.toLocaleString()} more.`
          : `You've hit the ${MAX_DAILY_TOUCHES.toLocaleString()} touch daily limit. Quality over quantity — rest up!`,
      );
      return;
    }

    setSubmittingScore(true);

    try {
      const durationMinutes = Math.ceil(freeTimerDuration / 60);

      const { error } = await supabase.from('daily_sessions').insert({
        user_id: user.id,
        touches_logged: score,
        duration_minutes: durationMinutes,
        date: today,
        training_focus: scoreSessionFocus,
        focus_areas: scoreFocusAreas.length > 0 ? scoreFocusAreas : null,
        is_game_speed: scoreSessionFocus === 'match_pace',
      });

      if (error) throw error;

      setScoreInput('');
      setScoreFocusAreas([]);
      setShowScoreModal(false);
      setFreeTimerDuration(0);
      handleSessionLogged();

      setCelebrationTouches(score);
      setShowVinnieCelebration(true);
    } catch (error) {
      console.error('Error logging session:', error);
      Alert.alert('Error', 'Failed to save your score. Please try again.');
      setShowScoreConfirm(false);
    } finally {
      setSubmittingScore(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size='large' color='#1f89ee' />
      </View>
    );
  }

  const todayTouches = touchStats?.today_touches || 0;
  const dailyTarget = touchStats?.daily_target || 1000;
  const progressPercent = Math.min((todayTouches / dailyTarget) * 100, 100);

  return (
    <View style={styles.container}>
      <PageHeader
        title='Train'
        showAvatar={true}
        avatarUrl={profile?.avatar_url}
        challengeNotifications={challengeNotifications}
        dark
      />

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor='#1f89ee'
          />
        }
      >
        {/* Today's Progress */}
        <View style={styles.progressCard}>
          <Text style={styles.progressLabel}>{"Today's Progress"}</Text>
          <View style={styles.touchesRow}>
            <Text style={styles.touchesValue}>
              {todayTouches.toLocaleString()}
            </Text>
            <Text style={styles.touchesDivider}>/</Text>
            <Text style={styles.touchesTarget}>
              {dailyTarget.toLocaleString()}
            </Text>
          </View>
          <Text style={styles.touchesLabel}>touches</Text>
          <View style={styles.progressBarContainer}>
            <View
              style={[styles.progressBarFill, { width: `${progressPercent}%` }]}
            />
          </View>
          <Text style={styles.progressPercentText}>
            {Math.round(progressPercent)}% Complete
          </Text>
        </View>

        {/* Structured Workout Engine — 4 launch cards */}
        <View style={styles.launchGrid}>
          <TouchableOpacity
            style={styles.launchCard}
            onPress={() => router.push('/(modals)/tabata')}
            activeOpacity={0.85}
          >
            <View style={styles.launchIconBg}>
              <Ionicons name='flash' size={22} color='#ffb724' />
            </View>
            <Text style={styles.launchTitle}>4-Min Burst</Text>
            <Text style={styles.launchSubtitle}>8 rounds · 20s work / 10s rest</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.launchCard, !fiveMinCircuit && styles.launchCardDisabled]}
            onPress={() =>
              fiveMinCircuit &&
              router.push({ pathname: '/(modals)/circuit', params: { id: fiveMinCircuit.id } })
            }
            activeOpacity={0.85}
            disabled={!fiveMinCircuit}
          >
            <View style={styles.launchIconBg}>
              <Ionicons name='barbell' size={22} color='#1f89ee' />
            </View>
            <Text style={styles.launchTitle}>5-Min Circuit</Text>
            <Text style={styles.launchSubtitle}>5 stations · ≈500 touches</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.launchCard, !tenMinCircuit && styles.launchCardDisabled]}
            onPress={() =>
              tenMinCircuit &&
              router.push({ pathname: '/(modals)/circuit', params: { id: tenMinCircuit.id } })
            }
            activeOpacity={0.85}
            disabled={!tenMinCircuit}
          >
            <View style={styles.launchIconBg}>
              <Ionicons name='barbell' size={22} color='#1f89ee' />
            </View>
            <Text style={styles.launchTitle}>10-Min Circuit</Text>
            <Text style={styles.launchSubtitle}>10 stations · ≈1,000 touches</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.launchCard}
            onPress={() => setShowTimerPicker(true)}
            activeOpacity={0.85}
          >
            <View style={styles.launchIconBg}>
              <Ionicons name='timer' size={22} color='#1f89ee' />
            </View>
            <Text style={styles.launchTitle}>Free Play</Text>
            <Text style={styles.launchSubtitle}>Custom timer + scanning mode</Text>
          </TouchableOpacity>
        </View>

        {/* Manual Log Session */}
        <TouchableOpacity
          style={[styles.libraryCard, styles.manualLogCard]}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.8}
        >
          <View style={[styles.libraryIconBg, styles.manualLogIconBg]}>
            <Ionicons name='add-circle' size={22} color='#ffb724' />
          </View>
          <View style={styles.libraryTextBlock}>
            <Text style={styles.libraryTitle}>Manual Log Session</Text>
            <Text style={styles.librarySubtitle}>Already trained? Log it directly</Text>
          </View>
          <Ionicons name='chevron-forward' size={20} color='#78909C' />
        </TouchableOpacity>

        {/* Drill Library */}
        <TouchableOpacity
          style={styles.libraryCard}
          onPress={() => router.push('/(modals)/drill-library')}
          activeOpacity={0.8}
        >
          <View style={styles.libraryIconBg}>
            <Ionicons name='book' size={22} color='#1f89ee' />
          </View>
          <View style={styles.libraryTextBlock}>
            <Text style={styles.libraryTitle}>Drill Library</Text>
            <Text style={styles.librarySubtitle}>Browse & log drills</Text>
          </View>
          <Ionicons name='chevron-forward' size={20} color='#78909C' />
        </TouchableOpacity>

        {/* CHALLENGES */}
        {!profile?.is_coach && user?.id && (
          <View onLayout={(e) => setChallengesLayoutY(e.nativeEvent.layout.y)}>
            <ChallengesCard
              userId={user.id}
              teamId={profile?.team_id}
              playerName={getDisplayName(profile)}
              expandSignal={challengeExpandSignal}
            />
          </View>
        )}
      </ScrollView>

      {/* Score Entry Modal */}
      <Modal
        visible={showScoreModal}
        animationType='slide'
        transparent={true}
        statusBarTranslucent={Platform.OS === 'android'}
        hardwareAccelerated
        onRequestClose={() => setShowScoreModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
          onLayout={onScoreDialogLayout}
        >
          <View style={styles.scoreModalOverlay}>
            <View style={[styles.scoreModalContent, { marginBottom: scoreKbOverlap }]}>
              {!scoreSessionFocus ? (
                <GameSpeedPrompt onSelect={setScoreSessionFocus} />
              ) : showScoreConfirm ? (
                <ConfirmSubmitCard
                  touches={parseInt(scoreInput) || 0}
                  elapsedSeconds={freeTimerDuration}
                  itemLabel='touches'
                  title='Confirm your score'
                  onConfirm={handleSubmitScore}
                  onCancel={() => setShowScoreConfirm(false)}
                  submitting={submittingScore}
                />
              ) : (
              <>
              <View style={styles.scoreModalHeader}>
                <View style={styles.scoreModalIconBg}>
                  <Ionicons name='checkmark-circle' size={40} color='#31af4d' />
                </View>
                <Text style={styles.scoreModalTitle}>Time&apos;s Up!</Text>
                <Text style={styles.scoreModalSubtitle}>
                  How many touches did you get?
                </Text>
              </View>

              <View style={styles.scoreInputContainer}>
                <TextInput
                  style={styles.scoreInput}
                  placeholder='Enter your score'
                  placeholderTextColor='#B0BEC5'
                  keyboardType='number-pad'
                  maxLength={4}
                  value={scoreInput}
                  onChangeText={setScoreInput}
                  autoFocus={true}
                />
              </View>

              <View style={styles.focusSection}>
                <Text style={styles.focusLabel}>
                  What did you work on? <Text style={styles.focusOptional}>(optional)</Text>
                </Text>
                <View style={styles.pillsRow}>
                  {FOCUS_AREAS.map((area) => {
                    const active = scoreFocusAreas.includes(area.key);
                    return (
                      <TouchableOpacity
                        key={area.key}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() =>
                          setScoreFocusAreas((prev) =>
                            active ? prev.filter((k) => k !== area.key) : [...prev, area.key],
                          )
                        }
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {area.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.scoreModalButtons}>
                <TouchableOpacity
                  style={styles.skipButton}
                  onPress={() => {
                    setShowScoreModal(false);
                    setScoreInput('');
                    setScoreFocusAreas([]);
                    setShowScoreConfirm(false);
                    setScoreSessionFocus(null);
                  }}
                >
                  <Text style={styles.skipButtonText}>Skip</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.saveScoreButton,
                    (!scoreInput || submittingScore) &&
                      styles.saveScoreButtonDisabled,
                  ]}
                  onPress={handleSubmitScore}
                  disabled={!scoreInput || submittingScore}
                >
                  {submittingScore ? (
                    <ActivityIndicator size='small' color='#FFF' />
                  ) : (
                    <Text style={styles.saveScoreButtonText}>Save Score</Text>
                  )}
                </TouchableOpacity>
              </View>
              </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <FreePlayTimer
        visible={showTimerPicker}
        onClose={() => setShowTimerPicker(false)}
        onFinished={(durationSeconds) => {
          setFreeTimerDuration(durationSeconds);
          setShowScoreConfirm(false);
          setScoreSessionFocus(null);
          setShowScoreModal(true);
        }}
      />

      {/* Vinnie Game Speed Pep Talk — once per day */}
      <VinnieGameSpeedModal
        visible={showGameSpeedModal}
        onClose={() => setShowGameSpeedModal(false)}
      />

      {/* Vinnie Celebration */}
      <VinnieCelebrationModal
        visible={showVinnieCelebration}
        touchCount={celebrationTouches}
        isFreestyle={celebrationFreestyle}
        onClose={() => {
          setShowVinnieCelebration(false);
          if (earnedBadges.length) setShowBadgeModal(true);
        }}
      />

      {/* Badge Earned */}
      <BadgeEarnedModal
        visible={showBadgeModal}
        badges={allBadges.filter((b) => earnedBadges.includes(b.id))}
        onClose={() => {
          setShowBadgeModal(false);
          setEarnedBadges([]);
        }}
      />

      {/* Log Session Modal */}
      {user?.id && (
        <LogSessionModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          userId={user.id}
          teamId={profile?.team_id}
          onSuccess={() => handleSessionLogged()}
          badgeContext={{
            totalSessions: touchStats?.total_sessions ?? 0,
            totalTouches: touchStats?.total_touches ?? 0,
            currentStreak: activeStreakStats?.currentStreak ?? 0,
            previousJugglePB: jugglePB,
            sessionsThisWeek: touchStats?.this_week_sessions ?? 0,
            teamId: profile?.team_id ?? null,
          }}
          onSessionLogged={(tc, isChallenge, drillName, earnedBadgeIds, isFreestyle) => {
            setCelebrationTouches(tc);
            setCelebrationFreestyle(!!isFreestyle);
            setShowVinnieCelebration(true);
            if (earnedBadgeIds?.length) setEarnedBadges(earnedBadgeIds);
          }}
        />
      )}

    </View>
  );
};

export default TrainPage;

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: PAGE_BG,
  },
  container: {
    flex: 1,
    backgroundColor: PAGE_BG,
  },
  scrollContent: {
    padding: 20,
  },

  // PROGRESS CARD
  progressCard: {
    backgroundColor: '#1f89ee',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#1f89ee',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    position: 'relative',
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.75)',
    marginBottom: 8,
  },
  touchesRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  touchesValue: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFF',
    lineHeight: 40,
  },
  touchesDivider: {
    fontSize: 24,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.5)',
    marginHorizontal: 6,
  },
  touchesTarget: {
    fontSize: 22,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.7)',
  },
  touchesLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 12,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#FFD54F',
    borderRadius: 6,
  },
  progressPercentText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFD54F',
    textAlign: 'center',
  },

  // LAUNCH GRID
  launchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  launchCard: {
    width: '47%',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  launchCardDisabled: {
    opacity: 0.5,
  },
  launchIconBg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F5F8FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  launchTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  launchSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
  // DRILL LIBRARY TILE
  libraryCard: {
    backgroundColor: '#FFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  libraryIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E8F4FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualLogCard: {
    borderWidth: 2,
    borderColor: '#ffb724',
    backgroundColor: '#FFFBF2',
  },
  manualLogIconBg: {
    backgroundColor: '#FFF3DA',
  },
  libraryTextBlock: {
    flex: 1,
  },
  libraryTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  librarySubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 2,
  },

  // SCORE MODAL
  scoreModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  scoreModalContent: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 28,
    width: '100%',
    maxWidth: 340,
  },
  scoreModalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  scoreModalIconBg: {
    marginBottom: 12,
  },
  scoreModalTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  scoreModalSubtitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
  },
  scoreInputContainer: {
    marginBottom: 24,
  },
  scoreInput: {
    backgroundColor: '#F5F7FA',
    borderRadius: 16,
    padding: 18,
    fontSize: 24,
    fontWeight: '800',
    color: '#1a1a2e',
    textAlign: 'center',
    borderWidth: 2,
    borderColor: '#E0E0E0',
  },
  focusSection: {
    marginBottom: 24,
  },
  focusLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  focusOptional: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F0F2F5',
    borderWidth: 1.5,
    borderColor: '#DDE1E7',
  },
  pillActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#1f89ee',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78909C',
  },
  pillTextActive: {
    color: '#1f89ee',
  },
  scoreModalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  skipButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: '#F5F7FA',
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#78909C',
  },
  saveScoreButton: {
    flex: 2,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
  },
  saveScoreButtonDisabled: {
    backgroundColor: '#B0BEC5',
  },
  saveScoreButtonText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFF',
  },

});

import { useChallengeTimer } from '@/hooks/useChallengeTimer';
import { useKeepAwakeWhen } from '@/hooks/useKeepAwakeWhen';
import { useSubscription } from '@/hooks/useSubscription';
import { useAndroidModalKeyboard } from '@/hooks/useAndroidModalKeyboard';
import { nextScanCue, nextScanDelayMs, ScanCue } from '@/utils/scanningCue';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const FREE_TIMER_SECONDS = new Set([60, 300]); // 1 min + 5 min
const SCANNING_MODE_KEY = 'scanningModeEnabled';

interface Props {
  visible: boolean;
  onClose: () => void;
  // Called when the countdown hits zero. Without it (coach mode) the timer
  // just resets to its ready screen so it can be run again.
  onFinished?: (durationSeconds: number) => void;
}

// Free Play timer: duration picker + countdown with optional scanning cues.
const FreePlayTimer = ({ visible, onClose, onFinished }: Props) => {
  const { isPremium } = useSubscription();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const logsScore = !!onFinished;

  const [showTimerModal, setShowTimerModal] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [timerDone, setTimerDone] = useState(false);
  const [freeTimerDuration, setFreeTimerDuration] = useState(0);
  const { onDialogLayout: onTimerPickerDialogLayout, kbOverlap: timerPickerKbOverlap } = useAndroidModalKeyboard();
  const [customMinutes, setCustomMinutes] = useState('');
  const [customSeconds, setCustomSeconds] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const whistleSoundRef = useRef<Audio.Sound | null>(null);
  const endTimeRef = useRef<number>(0);
  const pausedRemainingRef = useRef<number>(0);
  const timerNotificationIdRef = useRef<string | null>(null);
  const whistlePlayedRef = useRef<boolean>(false);
  const [hasStartedTimer, setHasStartedTimer] = useState(false);
  const [scanningMode, setScanningMode] = useState(false);
  const [scanCue, setScanCue] = useState<ScanCue | null>(null);

  // Pre-start countdown (10..1,GO) shown once before the free-practice timer
  // actually begins counting down — reuses the same lead-in as the Daily
  // Sprint timer. Only the 'countdown' phase of this hook is used; its own
  // 'active' stopwatch/PR logic doesn't apply to a count-down practice timer.
  const preTimer = useChallengeTimer({
    personalBestMs: null,
    crownThresholdMs: Infinity,
    onGo: () => setTimerRunning(true),
  });
  useKeepAwakeWhen(showTimerModal && (preTimer.status === 'countdown' || timerRunning), 'practice-timer');

  const TIMER_OPTIONS = [
    { label: '30 sec', seconds: 30 },
    { label: '1 min', seconds: 60 },
    { label: '2 min', seconds: 120 },
    { label: '3 min', seconds: 180 },
    { label: '5 min', seconds: 300 },
    { label: '10 min', seconds: 600 },
  ];

  // Load timer sounds + set up Android notification channel
  useEffect(() => {
    Audio.Sound.createAsync(
      require('@/assets/sounds/fulltime_whistle.mp3'),
    ).then(({ sound }) => {
      whistleSoundRef.current = sound;
    });

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('timer', {
        name: 'Training Timer',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'fulltime_whistle.wav',
      }).catch(() => {});
    }

    return () => {
      whistleSoundRef.current?.unloadAsync();
    };
  }, []);

  // Remember the scanning toggle between sessions
  useEffect(() => {
    AsyncStorage.getItem(SCANNING_MODE_KEY).then((v) => setScanningMode(v === 'true'));
  }, []);

  const toggleScanningMode = (value: boolean) => {
    setScanningMode(value);
    AsyncStorage.setItem(SCANNING_MODE_KEY, String(value));
  };

  // Scanning cues — new colour + number at random 2–5s intervals while running
  useEffect(() => {
    if (!scanningMode || !timerRunning) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeout = setTimeout(() => {
        setScanCue((prev) => nextScanCue(prev));
        schedule();
      }, nextScanDelayMs());
    };
    setScanCue((prev) => prev ?? nextScanCue(null));
    schedule();
    return () => clearTimeout(timeout);
  }, [scanningMode, timerRunning]);

  const startFreeTimer = useCallback(
    (seconds: number) => {
      setFreeTimerDuration(seconds);
      setTimeRemaining(seconds);
      pausedRemainingRef.current = seconds;
      onClose();
      setShowTimerModal(true);
    },
    [onClose],
  );

  // Timer logic
  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setTimerRunning(false);
  }, []);

  const pauseResumeTimer = useCallback(() => {
    // First start (not a resume-from-pause) gets the 10s countdown lead-in.
    if (!timerRunning && !hasStartedTimer) {
      setHasStartedTimer(true);
      preTimer.start();
      return;
    }
    setTimerRunning((prev) => !prev);
  }, [timerRunning, hasStartedTimer, preTimer]);

  const resetTimer = useCallback(() => {
    stopTimer();
    preTimer.reset();
    setHasStartedTimer(false);
    setScanCue(null);
    pausedRemainingRef.current = freeTimerDuration;
    setTimeRemaining(freeTimerDuration);
  }, [stopTimer, preTimer, freeTimerDuration]);

  useEffect(() => {
    if (timerRunning) {
      // Compute absolute end time from current remaining — survives phone sleep
      endTimeRef.current = Date.now() + pausedRemainingRef.current * 1000;
      whistlePlayedRef.current = false;

      // Schedule an OS-level notification so the alarm fires even if phone sleeps
      Notifications.scheduleNotificationAsync({
        content: {
          title: "Time's up!",
          body: logsScore
            ? 'Your training session is complete. Log your touches!'
            : 'Your training session is complete.',
          // No sound here — in-app replayAsync() handles it when the app is foregrounded.
          // The notification only fires if the phone sleeps mid-session (no in-app sound needed then).
          ...(Platform.OS === 'android' && { channelId: 'timer' }),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(endTimeRef.current),
        },
      })
        .then((id) => {
          timerNotificationIdRef.current = id;
        })
        .catch(() => {});

      timerRef.current = setInterval(() => {
        const remaining = Math.round((endTimeRef.current - Date.now()) / 1000);
        if (remaining <= 0) {
          // Phone was awake — cancel the notification before it fires
          if (timerNotificationIdRef.current) {
            Notifications.cancelScheduledNotificationAsync(
              timerNotificationIdRef.current,
            ).catch(() => {});
            timerNotificationIdRef.current = null;
          }
          pausedRemainingRef.current = 0;
          setTimeRemaining(0);
          stopTimer();
          if (!whistlePlayedRef.current) {
            whistlePlayedRef.current = true;
            Vibration.vibrate([0, 500, 200, 500]);
            whistleSoundRef.current?.replayAsync();
          }
          setScanCue(null);
          setTimerDone(true);
        } else {
          pausedRemainingRef.current = remaining;
          setTimeRemaining(remaining);
        }
      }, 500);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      // Cancel the scheduled notification when paused or stopped
      if (timerNotificationIdRef.current) {
        Notifications.cancelScheduledNotificationAsync(
          timerNotificationIdRef.current,
        ).catch(() => {});
        timerNotificationIdRef.current = null;
      }
    };
  }, [timerRunning, stopTimer, logsScore]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Time's up — hand off to the score prompt, or reset for another run
  useEffect(() => {
    if (!timerDone) return;
    setTimerDone(false);
    setHasStartedTimer(false);
    preTimer.reset();
    if (onFinished) {
      setShowTimerModal(false);
      onFinished(freeTimerDuration);
    } else {
      pausedRemainingRef.current = freeTimerDuration;
      setTimeRemaining(freeTimerDuration);
    }
  }, [timerDone, onFinished, freeTimerDuration, preTimer]);

  const closeTimer = () => {
    stopTimer();
    preTimer.reset();
    setHasStartedTimer(false);
    setScanCue(null);
    setShowTimerModal(false);
    setTimeRemaining(0);
  };

  const cancelTimer = () => {
    Alert.alert('Stop Timer?', 'Are you sure you want to stop the timer?', [
      { text: 'Keep Going', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: closeTimer,
      },
    ]);
  };

  const showScanCue = scanningMode && timerRunning && scanCue !== null;
  const timerBg = showScanCue
    ? scanCue.color
    : hasStartedTimer && preTimer.status !== 'countdown' ? '#1a1a2e' : '#FFFFFF';
  const timerFg = showScanCue ? scanCue.textColor : '#FFF';

  return (
    <>
      {/* Timer Modal — visually matches the Daily Sprint timer: white for
          not-yet-started/countdown, dark navy once it's actually running. */}
      <Modal
        visible={showTimerModal}
        animationType='fade'
        transparent={false}
        statusBarTranslucent={Platform.OS === 'android'}
        hardwareAccelerated
        onRequestClose={cancelTimer}
      >
        <View
          style={[
            styles.timerModal,
            { backgroundColor: timerBg },
          ]}
        >
          <TouchableOpacity
            style={[styles.timerCloseButton, { top: insets.top + 12 }]}
            onPress={closeTimer}
            hitSlop={12}
          >
            <Ionicons
              name='close'
              size={28}
              color={hasStartedTimer && preTimer.status !== 'countdown' ? timerFg : '#78909C'}
            />
          </TouchableOpacity>

          {preTimer.status === 'countdown' ? (
            <View style={styles.timerContent}>
              <Text style={styles.timerReadyLabel}>Get Ready</Text>
              <Text
                style={[
                  styles.preCountdownText,
                  preTimer.countdownValue === 'GO' && styles.preCountdownGo,
                ]}
              >
                {preTimer.countdownValue}
              </Text>
            </View>
          ) : showScanCue ? (
            <View style={styles.scanContent}>
              <Text style={[styles.scanTime, { color: timerFg }]}>{formatTime(timeRemaining)}</Text>
              <Text style={[styles.scanNumber, { color: timerFg }]}>{scanCue.number}</Text>
              <View style={styles.timerControlButtons}>
                <TouchableOpacity style={styles.timerSecondaryButton} onPress={resetTimer}>
                  <Ionicons name='refresh' size={20} color={timerFg} />
                  <Text style={[styles.timerSecondaryText, { color: timerFg }]}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.timerStartPauseButton} onPress={pauseResumeTimer}>
                  <Ionicons name='pause' size={30} color={scanCue.color} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.timerSecondaryButton} onPress={cancelTimer}>
                  <Ionicons name='stop' size={20} color={timerFg} />
                  <Text style={[styles.timerSecondaryText, { color: timerFg }]}>Stop</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : hasStartedTimer ? (
            <View style={styles.timerContent}>
              <Text style={styles.timerActiveLabel}>{scanningMode ? 'Scanning' : 'Free Practice'}</Text>
              <Text style={styles.timerActiveTime}>{formatTime(timeRemaining)}</Text>
              <Text style={styles.timerActiveSubtext}>
                {timerRunning ? 'remaining' : 'paused'}
              </Text>

              <View style={styles.timerControlButtons}>
                <TouchableOpacity
                  style={styles.timerSecondaryButton}
                  onPress={resetTimer}
                >
                  <Ionicons
                    name='refresh'
                    size={20}
                    color='rgba(255,255,255,0.8)'
                  />
                  <Text style={styles.timerSecondaryText}>Reset</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.timerStartPauseButton}
                  onPress={pauseResumeTimer}
                >
                  <Ionicons
                    name={timerRunning ? 'pause' : 'play'}
                    size={30}
                    color='#1f89ee'
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.timerSecondaryButton}
                  onPress={cancelTimer}
                >
                  <Ionicons name='stop' size={20} color='rgba(255,255,255,0.8)' />
                  <Text style={styles.timerSecondaryText}>Stop</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.timerContent}>
              <Text style={styles.timerReadyLabel}>Free Practice</Text>
              <Text style={styles.timerReadySubtitle}>
                {scanningMode
                  ? 'Keep your head up — call out the colour and number'
                  : 'Get as many touches as you can!'}
              </Text>
              <Text style={styles.timerReadyTime}>{formatTime(timeRemaining)}</Text>

              <TouchableOpacity
                style={styles.timerPrimaryButton}
                onPress={pauseResumeTimer}
                activeOpacity={0.85}
              >
                <Ionicons name='play' size={26} color='#FFF' />
                <Text style={styles.timerPrimaryButtonText}>Start</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      {/* Timer Picker Modal */}
      <Modal
        visible={visible}
        animationType='fade'
        transparent={false}
        statusBarTranslucent={Platform.OS === 'android'}
        hardwareAccelerated
        onRequestClose={onClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.timerPickerModal}
          onLayout={onTimerPickerDialogLayout}
        >
          <TouchableOpacity
            style={[styles.timerCloseButton, { top: insets.top + 12 }]}
            onPress={() => {
              onClose();
              setCustomMinutes('');
              setCustomSeconds('');
            }}
            hitSlop={12}
          >
            <Ionicons name='close' size={28} color='#78909C' />
          </TouchableOpacity>

          <ScrollView
            contentContainerStyle={[styles.timerPickerScrollContent, { marginBottom: timerPickerKbOverlap }]}
            keyboardShouldPersistTaps='handled'
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.timerPickerIconBg}>
              <Ionicons name='timer' size={36} color='#1f89ee' />
            </View>
            <Text style={styles.timerPickerTitle}>Start Practice Timer</Text>
            <Text style={styles.timerPickerSubtitle}>
              Choose a duration for your session
            </Text>

            <View style={styles.scanToggleRow}>
              <View style={styles.scanToggleText}>
                <Text style={styles.scanToggleTitle}>Scanning mode</Text>
                <Text style={styles.scanToggleSubtitle}>
                  Screen flashes a colour and number at random. Look up and call both out.
                </Text>
              </View>
              <Switch
                value={scanningMode}
                onValueChange={toggleScanningMode}
                trackColor={{ true: '#1f89ee', false: '#E5E7EB' }}
              />
            </View>

            <View style={styles.timerOptionsGrid}>
              {TIMER_OPTIONS.map((option) => {
                const locked = !isPremium && !FREE_TIMER_SECONDS.has(option.seconds);
                return (
                  <TouchableOpacity
                    key={option.seconds}
                    style={[styles.timerOption, locked && styles.timerOptionLocked]}
                    onPress={() => {
                      if (locked) {
                        router.push('/(modals)/paywall');
                        return;
                      }
                      startFreeTimer(option.seconds);
                    }}
                  >
                    {locked && (
                      <Ionicons name='lock-closed' size={12} color='rgba(255,255,255,0.85)' style={{ marginBottom: 2 }} />
                    )}
                    <Text style={styles.timerOptionText}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[styles.customTimerSection, !isPremium && styles.customTimerSectionLocked]}>
              <View style={styles.customTimerLabelRow}>
                <Text style={styles.customTimerLabel}>Custom duration</Text>
                {!isPremium && (
                  <TouchableOpacity onPress={() => router.push('/(modals)/paywall')} style={styles.proLockBadge}>
                    <Ionicons name='lock-closed' size={12} color='#78909C' />
                    <Text style={styles.proLockText}>Pro</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.customTimerRow}>
                <View style={styles.customTimerInputGroup}>
                  <TextInput
                    style={styles.customTimerInput}
                    placeholder='0'
                    placeholderTextColor='#B0BEC5'
                    keyboardType='number-pad'
                    value={customMinutes}
                    onChangeText={setCustomMinutes}
                    editable={isPremium}
                  />
                  <Text style={styles.customTimerUnit}>min</Text>
                </View>
                <Text style={styles.customTimerSeparator}>:</Text>
                <View style={styles.customTimerInputGroup}>
                  <TextInput
                    style={styles.customTimerInput}
                    placeholder='0'
                    placeholderTextColor='#B0BEC5'
                    keyboardType='number-pad'
                    value={customSeconds}
                    onChangeText={(v) => {
                      const n = parseInt(v);
                      if (!v || (n >= 0 && n < 60)) setCustomSeconds(v);
                    }}
                    editable={isPremium}
                  />
                  <Text style={styles.customTimerUnit}>sec</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.customTimerButton,
                    (!customMinutes && !customSeconds) && styles.customTimerButtonDisabled,
                    !isPremium && styles.customTimerButtonDisabled,
                  ]}
                  onPress={() => {
                    if (!isPremium) {
                      router.push('/(modals)/paywall');
                      return;
                    }
                    const mins = parseInt(customMinutes) || 0;
                    const secs = parseInt(customSeconds) || 0;
                    const total = mins * 60 + secs;
                    if (total > 0) {
                      startFreeTimer(total);
                      setCustomMinutes('');
                      setCustomSeconds('');
                    }
                  }}
                  disabled={!isPremium && !customMinutes && !customSeconds}
                >
                  <Text style={styles.customTimerButtonText}>Go</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

export default FreePlayTimer;

const styles = StyleSheet.create({
  // TIMER MODAL — matches the Daily Sprint timer's look: white while
  // not-yet-started/counting down, dark navy once actually running.
  timerModal: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerCloseButton: {
    position: 'absolute',
    right: 16,
    zIndex: 1,
    padding: 4,
  },
  timerContent: {
    alignItems: 'center',
    padding: 40,
  },
  // Ready-to-start screen (white bg)
  timerReadyLabel: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1a1a2e',
    textAlign: 'center',
    marginBottom: 8,
  },
  timerReadySubtitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginBottom: 40,
  },
  timerReadyTime: {
    fontSize: 72,
    fontWeight: '900',
    color: '#1a1a2e',
    fontVariant: ['tabular-nums'],
    marginBottom: 40,
  },
  timerPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1f89ee',
    paddingVertical: 18,
    paddingHorizontal: 44,
    borderRadius: 18,
    shadowColor: '#1f89ee',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  timerPrimaryButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
  },
  // Pre-start countdown (white bg, matches the shared CountdownView)
  preCountdownText: {
    fontSize: 120,
    fontWeight: '900',
    color: '#1f89ee',
    marginTop: 40,
  },
  preCountdownGo: {
    color: '#31af4d',
  },
  // Active/paused screen (dark navy bg)
  timerActiveLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.75)',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  timerActiveTime: {
    fontSize: 72,
    fontWeight: '900',
    color: '#FFF',
    fontVariant: ['tabular-nums'],
  },
  timerActiveSubtext: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.6)',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 48,
  },
  timerControlButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  timerStartPauseButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  timerSecondaryButton: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  timerSecondaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.7)',
  },

  // SCANNING MODE — full-screen colour cue while the timer runs
  scanContent: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 80,
    paddingBottom: 60,
  },
  scanTime: {
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  scanNumber: {
    fontSize: 280,
    fontWeight: '900',
    lineHeight: 300,
  },
  scanToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#F5F8FB',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  scanToggleText: {
    flex: 1,
  },
  scanToggleTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  scanToggleSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },

  // TIMER PICKER MODAL — white, matches the Free Practice ready screen
  timerPickerModal: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  timerPickerScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 80,
    paddingBottom: 40,
  },
  timerPickerIconBg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(31, 137, 238, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  timerPickerTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
    textAlign: 'center',
  },
  timerPickerSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginBottom: 32,
  },
  timerOptionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    width: '100%',
    maxWidth: 360,
    marginBottom: 28,
  },
  timerOption: {
    width: '30%',
    backgroundColor: '#1f89ee',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#1f89ee',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  timerOptionText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  customTimerSection: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 24,
    width: '100%',
    maxWidth: 360,
  },
  timerOptionLocked: {
    backgroundColor: '#B0BEC5',
    shadowOpacity: 0,
    elevation: 0,
  },
  customTimerSectionLocked: {
    opacity: 0.6,
  },
  customTimerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  proLockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  proLockText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#78909C',
  },
  customTimerLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
  },
  customTimerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  customTimerInputGroup: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  customTimerInput: {
    width: '100%',
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a2e',
    borderWidth: 2,
    borderColor: '#E5E7EB',
    textAlign: 'center',
  },
  customTimerUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78909C',
  },
  customTimerSeparator: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
    marginTop: 14,
    marginBottom: 18,
  },
  customTimerButton: {
    backgroundColor: '#1f89ee',
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customTimerButtonDisabled: {
    backgroundColor: '#B0BEC5',
  },
  customTimerButtonText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
  },
});

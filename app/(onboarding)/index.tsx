import { ClubResult, useClubSearch } from '@/hooks/useClubSearch';
import { useCreateClub } from '@/hooks/useCreateClub';
import { notifyCoachOfJoin } from '@/hooks/useJoinTeam';
import { TeamResult, useTeamSearch } from '@/hooks/useTeamSearch';
import { logSignupComplete } from '@/lib/metaEvents';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// TYPES & CONSTANTS

type AccountFor = 'self' | 'child';

// id is null for a club the user typed in that doesn't exist yet. It's created
// after sign-up, since adding a club needs a session.
type ClubChoice = { id: string | null; name: string };

interface OnboardingData {
  accountFor: AccountFor | null;
  name: string;
  parentName: string;
  email: string;
  password: string;
  city: string;
  state: string;
  club: ClubChoice | null;
  team: TeamResult | null;
}

const PLAYER_STEPS = [
  'welcome',
  'accountfor',
  'social',
  'notif',
  'signup',
] as const;

type Step = (typeof PLAYER_STEPS)[number];

const SIGNUP_INDEX = PLAYER_STEPS.indexOf('signup');

const DEFAULT_DAILY_TARGET = 1000;

const DEMO_PLAYERS = [
  { name: 'Caleb', touches: 42030 },
  { name: 'Beau', touches: 34261 },
  { name: 'Lorenzo', touches: 14687 },
  { name: 'Jetson', touches: 7000 },
  { name: 'Edge', touches: 6627 },
];


// MAIN ORCHESTRATOR

export default function OnboardingScreen() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [data, setData] = useState<OnboardingData>({
    accountFor: null,
    name: '',
    parentName: '',
    email: '',
    password: '',
    city: '',
    state: '',
    club: null,
    team: null,
  });

  const steps: readonly Step[] = PLAYER_STEPS;
  const currentStep = steps[stepIndex] as Step;
  const totalSteps = steps.length;

  const goNext = () => setStepIndex((i) => Math.min(i + 1, totalSteps - 1));
  const goBack = () => setStepIndex((i) => Math.max(i - 1, 0));
  const skipToSignup = () => setStepIndex(SIGNUP_INDEX);

  const renderStep = () => {
    switch (currentStep) {
      case 'welcome':
        return <WelcomeScreen onNext={goNext} onSkip={skipToSignup} />;
      case 'accountfor':
        return (
          <AccountForScreen
            onSelect={(accountFor) => {
              setData((d) => ({ ...d, accountFor }));
              goNext();
            }}
          />
        );
      case 'social':
        return <SocialProofScreen onNext={goNext} />;
      case 'notif':
        return <NotifScreen onNext={goNext} />;
      case 'signup':
        return (
          <CreateAccountScreen
            data={data}
            onChange={(patch) => setData((d) => ({ ...d, ...patch }))}
            onDone={() => router.replace('/(tabs)')}
          />
        );
      default:
        return null;
    }
  };

  const showBack = stepIndex > 1;
  const showSkip = currentStep !== 'signup';
  // "welcome" doesn't count as a numbered step, so subtract it from the total
  const stepLabel = `${stepIndex}/${totalSteps - 1}`;

  if (currentStep === 'welcome') {
    return renderStep() as React.ReactElement;
  }

  return (
    <SafeAreaView style={s.safeArea} edges={['top', 'bottom']}>
      <View style={s.header}>
        {showBack ? (
          <TouchableOpacity
            onPress={goBack}
            style={s.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name='chevron-back' size={24} color='#1a1a2e' />
          </TouchableOpacity>
        ) : (
          <View style={s.backBtn} />
        )}
        <Text style={s.stepLabel}>{stepLabel}</Text>
        {showSkip ? (
          <TouchableOpacity
            onPress={skipToSignup}
            style={s.skipBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={s.skipBtnText}>Skip</Text>
          </TouchableOpacity>
        ) : (
          <View style={s.skipBtn} />
        )}
      </View>
      {renderStep()}
    </SafeAreaView>
  );
}

// SHARED COMPONENTS

function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[s.primaryBtn, disabled && s.primaryBtnDisabled]}
      onPress={onPress}
      activeOpacity={0.85}
      disabled={disabled}
    >
      <Text style={s.primaryBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

// SCREEN 1 — WELCOME

function WelcomeScreen({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#1a1a2e' }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={s.welcomeSkipRow}>
          <TouchableOpacity
            onPress={onSkip}
            style={s.skipBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[s.skipBtnText, { color: 'rgba(255,255,255,0.6)' }]}>
              Skip
            </Text>
          </TouchableOpacity>
        </View>
        <View style={s.welcomeContainer}>
          <View style={s.welcomeTop}>
            <Text style={s.welcomeAppName}>MASTER TOUCH</Text>
            <Text style={s.welcomeHeadline}>
              {'Train every day.\nWatch your game change.'}
            </Text>
            <Text style={s.welcomeSub}>
              Log your touches. Build the habit. Climb the leaderboard.
            </Text>
          </View>

          {/* Leaderboard preview card */}
          <View style={s.leaderPreview}>
            <Text style={s.leaderPreviewLabel}>THIS WEEK'S TOP PLAYERS</Text>
            {DEMO_PLAYERS.slice(0, 3).map((p, i) => (
              <View key={p.name} style={s.leaderPreviewRow}>
                <Text style={s.leaderPreviewRank}>{['🥇', '🥈', '🥉'][i]}</Text>
                <Text style={s.leaderPreviewName}>{p.name}</Text>
                <Text style={s.leaderPreviewTouches}>
                  {p.touches.toLocaleString()}
                </Text>
              </View>
            ))}
          </View>

          <View style={s.welcomeBottom}>
            <TouchableOpacity
              style={s.welcomeBtn}
              onPress={onNext}
              activeOpacity={0.85}
            >
              <Text style={s.welcomeBtnText}>Get Started</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

// SCREEN 2B (PLAYER) — WHO'S THIS FOR

function AccountForScreen({
  onSelect,
}: {
  onSelect: (accountFor: AccountFor) => void;
}) {
  return (
    <View style={s.screen}>
      <View style={s.screenContent}>
        <Text style={s.title}>Who's training?</Text>
        <Text style={s.subtitle}>
          We'll set up the leaderboard name and reminders around the right
          person.
        </Text>
        <View style={s.personaRow}>
          <TouchableOpacity
            style={s.personaCard}
            onPress={() => onSelect('self')}
            activeOpacity={0.8}
          >
            <Text style={s.personaEmoji}>🙋</Text>
            <Text style={s.personaLabel}>Me</Text>
            <Text style={s.personaSub}>I'm the one training</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.personaCard}
            onPress={() => onSelect('child')}
            activeOpacity={0.8}
          >
            <Text style={s.personaEmoji}>👦</Text>
            <Text style={s.personaLabel}>My child</Text>
            <Text style={s.personaSub}>I'm setting this up for them</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

// SCREEN 6 (PLAYER) — SOCIAL PROOF

function SocialProofScreen({ onNext }: { onNext: () => void }) {
  return (
    <View style={s.screen}>
      <ScrollView
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={s.title}>Players are putting up real numbers</Text>
        <Text style={s.subtitle}>
          Here's what's possible when you train every day.
        </Text>

        <View style={s.heroStatCard}>
          <Text style={s.heroStatNumber}>42,030</Text>
          <Text style={s.heroStatLabel}>
            touches logged by one player in a single week
          </Text>
        </View>

        <View style={s.testimonialCard}>
          <Text style={s.testimonialText}>
            "I went from training twice a week to every single day. The
            leaderboard did that."
          </Text>
          <View style={s.testimonialFooter}>
            <View style={s.testimonialAvatar}>
              <Text style={{ fontSize: 18 }}>⚽</Text>
            </View>
            <View>
              <Text style={s.testimonialName}>Jake M.</Text>
              <Text style={s.testimonialRole}>U15 Midfielder</Text>
            </View>
          </View>
        </View>

        <View style={s.testimonialCard}>
          <Text style={s.testimonialText}>
            "My first touch used to let me down every game. One month of daily
            reps and it's a completely different story."
          </Text>
          <View style={s.testimonialFooter}>
            <View style={s.testimonialAvatar}>
              <Text style={{ fontSize: 18 }}>🌟</Text>
            </View>
            <View>
              <Text style={s.testimonialName}>Alex T.</Text>
              <Text style={s.testimonialRole}>Forward</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={s.bottomPad}>
        <PrimaryButton label='That could be me →' onPress={onNext} />
      </View>
    </View>
  );
}

// SCREEN 8 (PLAYER) — NOTIFICATION PRIMING

function NotifScreen({ onNext }: { onNext: () => void }) {
  const handleEnable = async () => {
    await Notifications.requestPermissionsAsync();
    onNext();
  };

  return (
    <View style={s.screen}>
      <View style={s.screenContent}>
        <Text style={s.notifEmoji}>🔔</Text>
        <Text style={s.title}>Never miss a training day</Text>
        <Text style={s.subtitle}>
          {"We'll remind you when you haven't hit your target yet."}
        </Text>
        <View style={s.notifBullets}>
          <View style={s.notifBulletRow}>
            <Text style={s.notifBulletIcon}>🏆</Text>
            <Text style={s.notifBulletText}>
              Stay ahead of teammates on the leaderboard
            </Text>
          </View>
          <View style={s.notifBulletRow}>
            <Text style={s.notifBulletIcon}>🔥</Text>
            <Text style={s.notifBulletText}>
              Protect your streak — one miss breaks the chain
            </Text>
          </View>
          <View style={s.notifBulletRow}>
            <Text style={s.notifBulletIcon}>📲</Text>
            <Text style={s.notifBulletText}>
              Reminders you can actually act on in 10 minutes
            </Text>
          </View>
        </View>
      </View>
      <View style={s.bottomPad}>
        <PrimaryButton label='Enable reminders' onPress={handleEnable} />
        <TouchableOpacity style={s.skipLink} onPress={onNext}>
          <Text style={s.skipLinkText}>Not now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// SCREEN — CREATE ACCOUNT
// Everything needed to start in one place. Skip from any intro step lands here.

function CreateAccountScreen({
  data,
  onChange,
  onDone,
}: {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const createClub = useCreateClub();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<'club' | 'team' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const isChild = data.accountFor === 'child';

  const handleCreate = async () => {
    const email = data.email.trim();
    if (!data.name.trim()) {
      setError(isChild ? "Enter your child's name" : 'Enter your name');
      return;
    }
    if (isChild && !data.parentName.trim()) {
      setError('Enter your name as the parent');
      return;
    }
    if (!email || !data.password) {
      setError('Enter your email and a password');
      return;
    }
    if (data.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password: data.password,
      });

      if (signUpError) {
        const msg = signUpError.message.toLowerCase();
        if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('user already')) {
          // Email exists — try signing in with the same credentials
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password: data.password,
          });
          if (signInError) {
            setError('That email is already registered. Check your password, or sign in instead.');
            return;
          }
          // An existing account, not a new signup — don't save this form over
          // their profile (name, club_id, team_id, etc.).
          onDone();
          return;
        }
        throw signUpError;
      }

      const userId = signUpData.user?.id;
      if (!userId) throw new Error('Sign up failed');
      logSignupComplete();

      let clubId = data.club?.id ?? data.team?.club_id ?? null;
      if (data.club && !data.club.id) {
        // Not fatal: the account exists either way, and they can add the club from their profile
        clubId = await createClub
          .mutateAsync(data.club.name)
          .then((club) => club.id)
          .catch(() => data.team?.club_id ?? null);
      }

      const name = data.name.trim();
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          onboarding_completed: true,
          name,
          display_name: name,
          parent_name: isChild ? data.parentName.trim() : null,
          hometown_city: data.city.trim() || null,
          hometown_state: data.state.trim() || null,
          club_id: clubId,
          team_id: data.team?.id ?? null,
        } as any)
        .eq('id', userId);
      if (profileError) throw profileError;

      if (data.team) notifyCoachOfJoin(data.team, userId);

      await supabase.from('user_targets').upsert({
        user_id: userId,
        daily_target_touches: DEFAULT_DAILY_TARGET,
      });

      await AsyncStorage.setItem('hasSeenIntro', 'true');
      onDone();
    } catch (e: any) {
      setError(e.message ?? 'Sign up failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={s.signupScrollContent}
        keyboardShouldPersistTaps='handled'
        showsVerticalScrollIndicator={false}
      >
        <View style={s.signupHeader}>
          <Image
            source={require('../../assets/images/app-logo.png')}
            style={s.signupLogo}
          />
          <Text style={s.signupTitle}>Create your account</Text>
          <Text style={s.signupSubtitle}>
            Save your progress and join the leaderboard
          </Text>
        </View>

        <View style={s.signupCard}>
          <Text style={s.signupLabel}>{"Who's training?"}</Text>
          <View style={s.segmentRow}>
            {([['self', 'Me'], ['child', 'My child']] as const).map(([value, label]) => {
              const active = (data.accountFor ?? 'self') === value;
              return (
                <TouchableOpacity
                  key={value}
                  style={[s.segment, active && s.segmentActive]}
                  onPress={() => onChange({ accountFor: value })}
                  activeOpacity={0.8}
                >
                  <Text style={[s.segmentText, active && s.segmentTextActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <SignupField
            label={isChild ? "Child's name" : 'Your name'}
            icon='person-outline'
            value={data.name}
            onChangeText={(name) => onChange({ name })}
            placeholder={isChild ? 'Shows on the leaderboard' : 'What teammates call you'}
            autoCapitalize='words'
            maxLength={30}
          />

          {isChild && (
            <SignupField
              label='Parent name'
              icon='people-outline'
              value={data.parentName}
              onChangeText={(parentName) => onChange({ parentName })}
              placeholder='Your name'
              autoCapitalize='words'
              maxLength={60}
            />
          )}

          <SignupField
            label={isChild ? 'Parent email' : 'Email'}
            icon='mail-outline'
            value={data.email}
            onChangeText={(email) => onChange({ email })}
            placeholder='you@example.com'
            autoCapitalize='none'
            keyboardType='email-address'
            autoComplete='email'
          />

          <View style={s.signupField}>
            <Text style={s.signupLabel}>Password</Text>
            <View style={s.signupInputRow}>
              <Ionicons name='lock-closed-outline' size={20} color='#78909C' />
              <TextInput
                style={s.signupInput}
                value={data.password}
                onChangeText={(password) => onChange({ password })}
                placeholder='At least 6 characters'
                placeholderTextColor='#B0BEC5'
                secureTextEntry={!showPassword}
                autoCapitalize='none'
                autoComplete='new-password'
                textContentType='newPassword'
              />
              <TouchableOpacity onPress={() => setShowPassword((p) => !p)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color='#78909C'
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.locationRow}>
            <View style={{ flex: 2 }}>
              <SignupField
                label='City'
                value={data.city}
                onChangeText={(city) => onChange({ city })}
                placeholder='Optional'
                autoCapitalize='words'
              />
            </View>
            <View style={{ flex: 1 }}>
              <SignupField
                label='State'
                value={data.state}
                onChangeText={(state) => onChange({ state })}
                placeholder='e.g. CA'
                autoCapitalize='characters'
                maxLength={20}
              />
            </View>
          </View>

          <PickerField
            label='Club'
            icon='shield-outline'
            value={data.club?.name ?? null}
            placeholder='Find your club (optional)'
            onPress={() => setPicker('club')}
            onClear={() => onChange({ club: null })}
          />

          <PickerField
            label='Team'
            icon='people-outline'
            value={data.team?.name ?? null}
            placeholder='Find your team (optional)'
            onPress={() => setPicker('team')}
            onClear={() => onChange({ team: null })}
          />

          {error && <Text style={s.signupError}>{error}</Text>}

          <TouchableOpacity
            style={[s.signupBtn, loading && s.signupBtnDisabled]}
            onPress={handleCreate}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color='#FFF' />
            ) : (
              <Text style={s.signupBtnText}>Create Account</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={s.signupSignInLink}
            onPress={() => router.replace('/(auth)')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={s.signupSignInText}>
              Already have an account?{' '}
              <Text style={{ color: '#1f89ee' }}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ClubPickerModal
        visible={picker === 'club'}
        selected={data.club}
        onSelect={(club) => {
          // A team from a different club no longer fits
          const keepTeam = !!club?.id && data.team?.club_id === club.id;
          onChange({ club, team: keepTeam ? data.team : null });
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />

      <TeamPickerModal
        visible={picker === 'team'}
        clubId={data.club?.id ?? null}
        selectedId={data.team?.id ?? null}
        onSelect={(team) => {
          // Picking a team fills in its club when none was chosen
          const club =
            data.club ?? (team.club_id && team.club_name ? { id: team.club_id, name: team.club_name } : null);
          onChange({ team, club });
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
    </KeyboardAvoidingView>
  );
}

function SignupField({
  label,
  icon,
  ...inputProps
}: {
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
} & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={s.signupField}>
      <Text style={s.signupLabel}>{label}</Text>
      <View style={s.signupInputRow}>
        {icon && <Ionicons name={icon} size={20} color='#78909C' />}
        <TextInput
          style={s.signupInput}
          placeholderTextColor='#B0BEC5'
          autoCorrect={false}
          {...inputProps}
        />
      </View>
    </View>
  );
}

function PickerField({
  label,
  icon,
  value,
  placeholder,
  onPress,
  onClear,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  value: string | null;
  placeholder: string;
  onPress: () => void;
  onClear: () => void;
}) {
  return (
    <View style={s.signupField}>
      <Text style={s.signupLabel}>{label}</Text>
      <TouchableOpacity style={s.signupInputRow} onPress={onPress} activeOpacity={0.8}>
        <Ionicons name={icon} size={20} color='#78909C' />
        <Text
          style={[s.signupInput, s.pickerValue, !value && s.pickerPlaceholder]}
          numberOfLines={1}
        >
          {value ?? placeholder}
        </Text>
        {value ? (
          <TouchableOpacity onPress={onClear} hitSlop={8}>
            <Ionicons name='close-circle' size={20} color='#B0BEC5' />
          </TouchableOpacity>
        ) : (
          <Ionicons name='chevron-forward' size={20} color='#B0BEC5' />
        )}
      </TouchableOpacity>
    </View>
  );
}

// Tapping a result picks it and closes, so there's no bottom button for the
// keyboard to cover (see Android edge-to-edge Modal keyboard issue).
function PickerModal({
  visible,
  title,
  subtitle,
  query,
  onChangeQuery,
  placeholder,
  isFetching,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle: string;
  query: string;
  onChangeQuery: (q: string) => void;
  placeholder: string;
  isFetching: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      animationType='slide'
      presentationStyle='pageSheet'
      onRequestClose={onClose}
    >
      <SafeAreaView style={s.safeArea} edges={['top', 'bottom']}>
        <View style={s.pickerHeader}>
          <Text style={s.pickerTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Ionicons name='close' size={26} color='#1a1a2e' />
          </TouchableOpacity>
        </View>
        <ScrollView
          contentContainerStyle={s.scrollContent}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
        >
          <Text style={s.subtitle}>{subtitle}</Text>
          <View style={s.clubSearchInputRow}>
            <Ionicons name='search-outline' size={20} color='#78909C' />
            <TextInput
              style={s.clubSearchInput}
              value={query}
              onChangeText={onChangeQuery}
              placeholder={placeholder}
              placeholderTextColor='#B0BEC5'
              autoCorrect={false}
              autoFocus
              returnKeyType='search'
            />
            {isFetching && <ActivityIndicator size='small' color='#1f89ee' />}
          </View>
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function ClubPickerModal({
  visible,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selected: ClubChoice | null;
  onSelect: (club: ClubChoice | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const { data: results = [], isFetching } = useClubSearch(query);
  const trimmedQuery = query.trim();
  const canAddClub =
    trimmedQuery.length >= 2 &&
    !isFetching &&
    !results.some((club) => club.name.toLowerCase() === trimmedQuery.toLowerCase());

  const isSelected = (club: ClubResult) => selected?.id === club.id;

  return (
    <PickerModal
      visible={visible}
      title='Find your club'
      subtitle='Search for your soccer club or academy to join their leaderboard.'
      query={query}
      onChangeQuery={setQuery}
      placeholder='Search club name...'
      isFetching={isFetching}
      onClose={onClose}
    >
      {trimmedQuery.length >= 2 && results.length === 0 && !isFetching && (
        <Text style={s.clubSearchEmpty}>{`No clubs found for "${trimmedQuery}"`}</Text>
      )}

      {trimmedQuery.length === 0 && results.length > 0 && (
        <Text style={s.clubSearchSectionLabel}>Clubs to check out</Text>
      )}

      {results.map((club) => (
        <TouchableOpacity
          key={club.id}
          style={[s.optionRow, isSelected(club) && s.optionRowSelected]}
          onPress={() => onSelect({ id: club.id, name: club.name })}
          activeOpacity={0.8}
        >
          {club.logo_url ? (
            <Image source={{ uri: club.logo_url }} style={s.clubLogoThumb} />
          ) : (
            <Ionicons name='shield-outline' size={22} color='#1f89ee' />
          )}
          <Text
            style={[s.optionLabel, { flex: 1 }, isSelected(club) && s.optionLabelSelected]}
          >
            {club.name}
          </Text>
          {isSelected(club) && (
            <Ionicons name='checkmark-circle' size={22} color='#1f89ee' />
          )}
        </TouchableOpacity>
      ))}

      {canAddClub && (
        <TouchableOpacity
          style={[s.optionRow, s.addClubRow]}
          onPress={() => onSelect({ id: null, name: trimmedQuery })}
          activeOpacity={0.8}
        >
          <Ionicons name='add-circle' size={22} color='#1f89ee' />
          <View style={s.optionText}>
            <Text style={s.optionLabel}>{`Add "${trimmedQuery}"`}</Text>
            <Text style={s.optionSub}>Not listed? Add your club so teammates can find it</Text>
          </View>
        </TouchableOpacity>
      )}
    </PickerModal>
  );
}

function TeamPickerModal({
  visible,
  clubId,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  clubId: string | null;
  selectedId: string | null;
  onSelect: (team: TeamResult) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const { data: results = [], isFetching } = useTeamSearch(query, clubId);

  return (
    <PickerModal
      visible={visible}
      title='Find your team'
      subtitle='Join your team to train with your teammates and see where you rank.'
      query={query}
      onChangeQuery={setQuery}
      placeholder='Search team name...'
      isFetching={isFetching}
      onClose={onClose}
    >
      {query.trim().length >= 2 && results.length === 0 && !isFetching && (
        <Text style={s.clubSearchEmpty}>{`No teams found for "${query.trim()}"`}</Text>
      )}

      {query.trim().length === 0 && results.length > 0 && (
        <Text style={s.clubSearchSectionLabel}>Teams in your club</Text>
      )}

      {results.map((team) => (
        <TouchableOpacity
          key={team.id}
          style={[s.optionRow, selectedId === team.id && s.optionRowSelected]}
          onPress={() => onSelect(team)}
          activeOpacity={0.8}
        >
          <Ionicons name='people' size={22} color='#1f89ee' />
          <View style={s.optionText}>
            <Text style={[s.optionLabel, selectedId === team.id && s.optionLabelSelected]}>
              {team.name}
            </Text>
            {team.club_name && <Text style={s.optionSub}>{team.club_name}</Text>}
          </View>
          {selectedId === team.id && (
            <Ionicons name='checkmark-circle' size={22} color='#1f89ee' />
          )}
        </TouchableOpacity>
      ))}
    </PickerModal>
  );
}

// STYLES

const s = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },

  // HEADER
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
  },
  skipBtn: {
    width: 36,
    height: 36,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
  },

  // SCREEN WRAPPER
  screen: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  screenContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
  },
  bottomPad: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 8,
  },

  // TYPOGRAPHY
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#78909C',
    marginBottom: 24,
  },

  // SIGN UP SCREEN
  signupScrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 40,
    flexGrow: 1,
    justifyContent: 'center',
  },
  signupHeader: {
    alignItems: 'center',
    marginBottom: 32,
  },
  signupLogo: {
    width: 100,
    height: 100,
    borderRadius: 22,
    marginBottom: 24,
  },
  signupTitle: {
    fontSize: 32,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  signupSubtitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
  },
  signupCard: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  signupField: {
    marginBottom: 20,
  },
  signupLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 8,
    marginLeft: 4,
  },
  signupInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#E8EAF6',
    paddingHorizontal: 16,
    gap: 12,
  },
  signupInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: '#1a1a2e',
    fontWeight: '600',
  },
  signupError: {
    color: '#E53935',
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },
  signupBtn: {
    marginTop: 8,
    borderRadius: 16,
    backgroundColor: '#ffb724',
    paddingVertical: 18,
    alignItems: 'center',
    shadowColor: '#ffb724',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  signupBtnDisabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  signupBtnText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 0.5,
  },
  signupSignInLink: {
    marginTop: 20,
    alignItems: 'center',
  },
  signupSignInText: {
    fontSize: 14,
    color: '#78909C',
    fontWeight: '600',
  },

  // PRIMARY BUTTON
  primaryBtn: {
    backgroundColor: '#1f89ee',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: '#B0BEC5',
  },
  primaryBtnText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFF',
  },

  // OPTION ROWS
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  optionRowSelected: {
    borderColor: '#1f89ee',
    backgroundColor: '#EBF4FF',
  },
  optionEmoji: {
    fontSize: 22,
  },
  clubLogoThumb: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  optionLabelSelected: {
    color: '#1f89ee',
  },
  optionSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },

  // WELCOME SCREEN
  welcomeSkipRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  welcomeContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  welcomeTop: {
    gap: 16,
  },
  welcomeAppName: {
    fontSize: 12,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 3,
  },
  welcomeHeadline: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFF',
    lineHeight: 44,
  },
  welcomeSub: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 24,
  },
  leaderPreview: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 14,
  },
  leaderPreviewLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  leaderPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leaderPreviewRank: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  leaderPreviewName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '900',
    color: '#FFF',
  },
  leaderPreviewTouches: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffb724',
  },
  welcomeBottom: {
    gap: 12,
  },
  welcomeBtn: {
    backgroundColor: '#1f89ee',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  welcomeBtnText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFF',
  },

  // PERSONA SCREEN
  personaRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 8,
  },
  personaCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    gap: 8,
  },
  personaEmoji: {
    fontSize: 40,
  },
  personaLabel: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  personaSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
  },

  // NAME SCREEN
  nameInput: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 18,
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a2e',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    marginTop: 8,
  },

  // SOCIAL PROOF
  heroStatCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  heroStatNumber: {
    fontSize: 52,
    fontWeight: '900',
    color: '#ffb724',
  },
  heroStatLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    lineHeight: 20,
  },
  testimonialCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  testimonialText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a2e',
    lineHeight: 22,
    fontStyle: 'italic',
  },
  testimonialFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  testimonialAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testimonialName: {
    fontSize: 13,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  testimonialRole: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
  starsRow: {
    fontSize: 16,
  },

  // SOLUTION SCREEN
  solutionCard: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 14,
    alignItems: 'flex-start',
  },
  solutionIcon: {
    fontSize: 24,
    marginTop: 2,
  },
  solutionText: {
    flex: 1,
    gap: 4,
  },
  solutionPain: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
  solutionFix: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
    lineHeight: 20,
  },

  // NOTIFICATION SCREEN
  notifEmoji: {
    fontSize: 56,
    marginBottom: 16,
  },
  notifBullets: {
    gap: 16,
    marginTop: 8,
  },
  notifBulletRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  notifBulletIcon: {
    fontSize: 20,
    marginTop: 2,
  },
  notifBulletText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a2e',
    lineHeight: 22,
  },
  skipLink: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  skipLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#78909C',
  },

  // PROCESSING SCREEN
  processingContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  processingBall: {
    alignItems: 'center',
    height: 120,
    justifyContent: 'flex-end',
  },
  processingEmoji: {
    fontSize: 72,
    marginBottom: 12,
  },
  processingShadow: {
    width: 48,
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 24,
  },
  processingText: {
    fontSize: 17,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
    marginTop: 32,
  },

  // DAILY GOAL SCREEN
  goalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  goalCard: {
    width: '47%',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    gap: 4,
  },
  goalCardSelected: {
    borderColor: '#1f89ee',
    backgroundColor: '#EBF4FF',
  },
  goalEmoji: {
    fontSize: 28,
    marginBottom: 4,
  },
  goalValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  goalValueSelected: {
    color: '#1f89ee',
  },
  goalSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
  goalSubSelected: {
    color: '#1f89ee',
  },
  goalCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#1f89ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalHint: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 18,
  },

  // DEMO SCREEN
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  typeCard: {
    width: '47%',
    backgroundColor: '#FFF',
    borderRadius: 16,
    paddingVertical: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    gap: 8,
  },
  typeCardSelected: {
    borderColor: '#1f89ee',
    backgroundColor: '#EBF4FF',
  },
  typeEmoji: {
    fontSize: 32,
  },
  typeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  typeLabelSelected: {
    color: '#1f89ee',
  },
  touchCountInput: {
    fontSize: 72,
    fontWeight: '900',
    color: '#1a1a2e',
    textAlign: 'center',
    marginTop: 24,
  },
  touchCountHint: {
    fontSize: 16,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginTop: 8,
  },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  demoRowMe: {
    borderColor: '#1f89ee',
    backgroundColor: '#EBF4FF',
  },
  demoRank: {
    width: 28,
    alignItems: 'center',
  },
  demoRankText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#78909C',
  },
  demoName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  demoNameMe: {
    color: '#1f89ee',
  },
  demoTouches: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  demoTouchesMe: {
    color: '#1f89ee',
  },

  // CLUB SEARCH SCREEN
  clubSearchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 12,
  },
  clubSearchInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: '#1a1a2e',
    fontWeight: '600',
  },
  addClubRow: {
    borderStyle: 'dashed',
  },

  // CREATE ACCOUNT
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    marginTop: 8,
    marginBottom: 16,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: '#1f89ee',
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#78909C',
  },
  segmentTextActive: {
    color: '#FFF',
  },
  locationRow: {
    flexDirection: 'row',
    gap: 12,
  },
  pickerValue: {
    paddingVertical: 16,
  },
  pickerPlaceholder: {
    color: '#B0BEC5',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  pickerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  clubSearchEmpty: {
    fontSize: 14,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginBottom: 16,
  },
  clubSearchSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },

  // PAYWALL SCREEN
  paywallTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
    lineHeight: 36,
  },
  paywallFeatures: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    marginBottom: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  paywallFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paywallFeatureText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a2e',
    flex: 1,
  },
  paywallPricing: {
    backgroundColor: '#F8F9FA',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 4,
  },
  pricingOption: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingHorizontal: 12,
  },
  pricingOptionSelected: {
    borderColor: '#1f89ee',
    backgroundColor: '#EFF7FF',
  },
  pricingBadge: {
    backgroundColor: '#ffb724',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 4,
  },
  pricingBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#1a1a2e',
    letterSpacing: 1,
  },
  pricingPlan: {
    fontSize: 14,
    fontWeight: '700',
    color: '#78909C',
  },
  pricingAmount: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  pricingMonthly: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
  pricingDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 8,
  },
  paywallCta: {
    backgroundColor: '#ffb724',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  paywallCtaText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFF',
  },
  paywallDisclaimer: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
    textAlign: 'center',
    marginTop: 8,
  },
});

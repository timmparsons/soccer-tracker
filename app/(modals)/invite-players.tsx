import { useCoachTeams } from '@/hooks/useCoachTeams';
import { useInvitePlayers } from '@/hooks/useInvitePlayers';
import { useUser } from '@/hooks/useUser';
import { inviteLink, inviteShareMessage, MAX_INVITE_EMAILS, parseEmails } from '@/utils/invites';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function InvitePlayers() {
  const router = useRouter();
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const { data: user } = useUser();
  const { data: teams = [], isLoading } = useCoachTeams(user?.id);
  const { mutateAsync: sendInvites, isPending: sending } = useInvitePlayers();
  const [emailText, setEmailText] = useState('');
  const [sentTo, setSentTo] = useState<number | null>(null);

  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const { valid, invalid } = parseEmails(emailText);
  const tooMany = valid.length > MAX_INVITE_EMAILS;

  // Reached by replace() from team creation and onboarding, so there may be nothing to go back to
  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  const handleSend = async () => {
    if (!team || valid.length === 0 || tooMany) return;
    try {
      const sent = await sendInvites({ teamId: team.id, emails: valid });
      setSentTo(sent);
      setEmailText('');
    } catch (e) {
      Alert.alert('Invites not sent', e instanceof Error ? e.message : 'Try again.');
    }
  };

  const handleShare = async () => {
    if (!team) return;
    try {
      await Share.share({ message: inviteShareMessage(team.name, team.code) });
    } catch {
      // user cancelled
    }
  };

  const handleCopyLink = async () => {
    if (!team) return;
    await Clipboard.setStringAsync(inviteLink(team.code));
    Alert.alert('Copied!', 'Invite link copied to clipboard.');
  };

  if (isLoading || !team) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          {isLoading ? (
            <ActivityIndicator color='#1f89ee' />
          ) : (
            <>
              <Text style={styles.title}>No team yet</Text>
              <Text style={styles.subtitle}>Create a team first, then invite your players.</Text>
              <TouchableOpacity style={styles.button} onPress={close}>
                <Text style={styles.buttonText}>Go Back</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity style={styles.closeButton} onPress={close} hitSlop={10}>
            <Ionicons name='close' size={24} color='#1a1a2e' />
          </TouchableOpacity>

          <Text style={styles.title}>Invite your players</Text>
          <Text style={styles.subtitle}>
            {`Each player gets an email with a link that signs them straight into ${team.name}.`}
          </Text>

          {sentTo !== null && (
            <View style={styles.successCard}>
              <Ionicons name='checkmark-circle' size={22} color='#31af4d' />
              <Text style={styles.successText}>
                {`Sent ${sentTo} invite${sentTo === 1 ? '' : 's'}. You'll get a notification as players join.`}
              </Text>
            </View>
          )}

          <Text style={styles.label}>Player or parent emails</Text>
          <TextInput
            style={styles.emailInput}
            value={emailText}
            onChangeText={(t) => {
              setEmailText(t);
              setSentTo(null);
            }}
            placeholder={'Paste emails, one per line or separated by commas'}
            placeholderTextColor='#B0BEC5'
            multiline
            autoCapitalize='none'
            autoCorrect={false}
            keyboardType='email-address'
            textAlignVertical='top'
          />
          <Text style={[styles.hint, (invalid.length > 0 || tooMany) && styles.hintError]}>
            {tooMany
              ? `Up to ${MAX_INVITE_EMAILS} at a time. Send these, then paste the rest.`
              : invalid.length > 0
                ? `Check these: ${invalid.join(', ')}`
                : valid.length > 0
                  ? `${valid.length} email${valid.length === 1 ? '' : 's'} ready to send`
                  : 'Tip: copy the email list from your team app and paste it here.'}
          </Text>

          <TouchableOpacity
            style={[styles.button, (valid.length === 0 || tooMany || sending) && styles.buttonDisabled]}
            onPress={handleSend}
            disabled={valid.length === 0 || tooMany || sending}
            activeOpacity={0.85}
          >
            {sending ? (
              <ActivityIndicator color='#FFF' />
            ) : (
              <>
                <Ionicons name='mail' size={20} color='#FFF' />
                <Text style={styles.buttonText}>
                  {valid.length > 1 ? `Send ${valid.length} Invites` : 'Send Invite'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or share the link</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.linkCard}>
            <Text style={styles.linkText} numberOfLines={1}>
              {inviteLink(team.code)}
            </Text>
            <View style={styles.linkActions}>
              <TouchableOpacity style={styles.linkBtn} onPress={handleCopyLink}>
                <Ionicons name='copy-outline' size={15} color='#1f89ee' />
                <Text style={styles.linkBtnText}>Copy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkBtn} onPress={handleShare}>
                <Ionicons name='share-outline' size={15} color='#1f89ee' />
                <Text style={styles.linkBtnText}>Share</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.codeHint}>{`Team code: ${team.code}`}</Text>
          </View>

          <TouchableOpacity style={styles.doneLink} onPress={close}>
            <Text style={styles.doneLinkText}>Done</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 32,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  closeButton: {
    alignSelf: 'flex-end',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: '#78909C',
    marginBottom: 20,
    lineHeight: 21,
    fontWeight: '600',
  },
  successCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E8F5E9',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  successText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  emailInput: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E8EAF6',
    padding: 14,
    minHeight: 140,
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a2e',
  },
  hint: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 8,
    marginBottom: 16,
  },
  hintError: {
    color: '#d32f2f',
  },
  button: {
    flexDirection: 'row',
    backgroundColor: '#1f89ee',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E0E6ED',
  },
  dividerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
  },
  linkCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  linkText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 12,
  },
  linkActions: {
    flexDirection: 'row',
    gap: 10,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  linkBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
  codeHint: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 12,
  },
  doneLink: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  doneLinkText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#78909C',
  },
});

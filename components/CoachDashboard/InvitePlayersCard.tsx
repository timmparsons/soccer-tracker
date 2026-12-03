import { inviteLink, inviteShareMessage } from '@/utils/invites';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Alert, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface InvitePlayersCardProps {
  team: { id: string; name: string; code: string };
  joinedCount: number;
  // Compact is the banner kept above a small roster; full is the empty-team state
  compact?: boolean;
  onDismiss?: () => void;
}

export default function InvitePlayersCard({
  team,
  joinedCount,
  compact = false,
  onDismiss,
}: InvitePlayersCardProps) {
  const router = useRouter();
  const joinedLabel = `${joinedCount} ${joinedCount === 1 ? 'player' : 'players'} joined`;

  const handleShare = async () => {
    try {
      await Share.share({ message: inviteShareMessage(team.name, team.code) });
    } catch {
      // user cancelled
    }
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(inviteLink(team.code));
    Alert.alert('Copied!', 'Invite link copied to clipboard.');
  };

  const openEmailInvites = () =>
    router.push({ pathname: '/(modals)/invite-players', params: { teamId: team.id } });

  if (compact) {
    return (
      <View style={styles.banner}>
        <View style={styles.bannerIcon}>
          <Ionicons name='person-add' size={18} color='#1f89ee' />
        </View>
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>{joinedLabel}</Text>
          <Text style={styles.bannerSub}>{`Team code ${team.code.toUpperCase()}`}</Text>
        </View>
        <TouchableOpacity style={styles.bannerShareBtn} onPress={openEmailInvites} activeOpacity={0.85}>
          <Text style={styles.bannerShareText}>Invite</Text>
        </TouchableOpacity>
        {onDismiss && (
          <TouchableOpacity onPress={onDismiss} hitSlop={10}>
            <Ionicons name='close' size={18} color='#78909C' />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Get your players in</Text>
      <Text style={styles.subtitle}>
        {"Players join with this code or link. You'll get a notification as each one joins."}
      </Text>

      <View style={styles.codeBox}>
        <Text style={styles.codeLabel}>TEAM CODE</Text>
        <Text style={styles.codeText}>{team.code.toUpperCase()}</Text>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={handleShare} activeOpacity={0.85}>
        <Ionicons name='share-outline' size={18} color='#FFF' />
        <Text style={styles.primaryBtnText}>Share invite link</Text>
      </TouchableOpacity>

      <View style={styles.secondaryRow}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleCopy} activeOpacity={0.8}>
          <Ionicons name='copy-outline' size={16} color='#1f89ee' />
          <Text style={styles.secondaryBtnText}>Copy link</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={openEmailInvites} activeOpacity={0.8}>
          <Ionicons name='mail-outline' size={16} color='#1f89ee' />
          <Text style={styles.secondaryBtnText}>Email invites</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.joinedRow}>
        <View style={[styles.joinedDot, joinedCount > 0 && styles.joinedDotActive]} />
        <Text style={styles.joinedText}>{joinedLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // FULL
  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 6,
    lineHeight: 20,
  },
  codeBox: {
    alignItems: 'center',
    backgroundColor: '#F0F7FF',
    borderRadius: 16,
    paddingVertical: 16,
    marginTop: 18,
    marginBottom: 16,
  },
  codeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78909C',
    letterSpacing: 1,
  },
  codeText: {
    fontSize: 34,
    fontWeight: '900',
    color: '#1f89ee',
    letterSpacing: 4,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1f89ee',
    borderRadius: 14,
    paddingVertical: 14,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#1f89ee',
    borderRadius: 14,
    paddingVertical: 11,
  },
  secondaryBtnText: {
    color: '#1f89ee',
    fontSize: 14,
    fontWeight: '700',
  },
  joinedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  joinedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B0BEC5',
  },
  joinedDotActive: {
    backgroundColor: '#31af4d',
  },
  joinedText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#78909C',
  },

  // COMPACT
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#D6E9FC',
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0F7FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  bannerSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 2,
  },
  bannerShareBtn: {
    backgroundColor: '#1f89ee',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  bannerShareText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '900',
  },
});

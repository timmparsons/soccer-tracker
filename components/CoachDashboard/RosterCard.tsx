import type { PlayerStats } from '@/hooks/useCoachTeamPlayers';
import type { DaySessionMap } from '@/hooks/useTeamDailySessions';
import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RosterCardProps {
  player: PlayerStats;
  weekDates: string[];
  sessionMap: DaySessionMap;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCellPress: (date: string) => void;
  onViewProfile: () => void;
  isInactiveToday?: boolean;
}

export default function RosterCard({
  player,
  weekDates,
  sessionMap,
  isExpanded,
  onToggleExpand,
  onCellPress,
  onViewProfile,
  isInactiveToday,
}: RosterCardProps) {
  return (
    <View style={[styles.card, isInactiveToday && styles.cardMuted]}>
      <TouchableOpacity style={styles.header} onPress={onToggleExpand} activeOpacity={0.7}>
        <Image
          source={{
            uri: player.avatar_url || 'https://cdn-icons-png.flaticon.com/512/4140/4140037.png',
          }}
          style={[
            styles.avatar,
            player.today_touches > 0 && styles.avatarActive,
            isInactiveToday && styles.avatarMuted,
          ]}
        />

        <View style={styles.info}>
          <Text style={[styles.name, isInactiveToday && styles.nameMuted]} numberOfLines={1}>
            {player.display_name || player.name || 'Player'}
          </Text>
          <View style={styles.weekPips}>
            {weekDates.map((date) => {
              const touches = sessionMap[player.id]?.[date]?.touches ?? 0;
              return (
                <TouchableOpacity key={date} onPress={() => onCellPress(date)} hitSlop={4}>
                  <View
                    style={[
                      styles.pip,
                      touches >= player.daily_target
                        ? styles.pipHit
                        : touches > 0
                        ? styles.pipTrained
                        : styles.pipEmpty,
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.weekTouches}>{player.week_touches.toLocaleString()}</Text>
          <View style={styles.todayRow}>
            <Ionicons name="football" size={11} color={player.today_touches > 0 ? '#31af4d' : '#B0BEC5'} />
            <Text style={[styles.todayTouches, player.today_touches > 0 && styles.todayTouchesActive]}>
              {player.today_touches.toLocaleString()} today
            </Text>
          </View>
          {player.current_streak > 0 && (
            <View style={styles.streakRow}>
              <Text style={styles.streakText}>🔥 {player.current_streak}</Text>
              {player.freezes_available > 0 && (
                <Ionicons name='snow-outline' size={11} color='#1f89ee' />
              )}
            </View>
          )}
        </View>

        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="#9CA3AF" />
      </TouchableOpacity>

      {isExpanded && (
        <View style={styles.expandedRow}>
          <View style={styles.statChips}>
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Today</Text>
              <Text style={styles.statChipValue}>{player.today_touches.toLocaleString()}</Text>
            </View>
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Yesterday</Text>
              <Text style={styles.statChipValue}>{player.yesterday_touches.toLocaleString()}</Text>
            </View>
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>This Week</Text>
              <Text style={styles.statChipValue}>{player.week_touches.toLocaleString()}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.profileBtn} onPress={onViewProfile} activeOpacity={0.7}>
            <Text style={styles.profileBtnText}>View profile</Text>
            <Ionicons name="chevron-forward" size={14} color="#1f89ee" />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingVertical: 6,
  },
  cardMuted: {
    backgroundColor: '#FAFAFA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: '#E5E7EB',
  },
  avatarActive: {
    borderColor: '#31af4d',
  },
  avatarMuted: {
    opacity: 0.5,
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  name: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  nameMuted: {
    color: '#9CA3AF',
  },
  weekPips: {
    flexDirection: 'row',
    gap: 3,
  },
  pip: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pipEmpty: {
    backgroundColor: '#E5E7EB',
  },
  pipTrained: {
    backgroundColor: '#A7DEB5',
  },
  pipHit: {
    backgroundColor: '#31af4d',
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
  },
  weekTouches: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1f89ee',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  streakText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  todayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  todayTouches: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B0BEC5',
  },
  todayTouchesActive: {
    color: '#31af4d',
  },

  // Expanded stats
  expandedRow: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 10,
  },
  statChips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  statChip: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  statChipLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#78909C',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  statChipValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F0F7FF',
  },
  profileBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f89ee',
  },
});

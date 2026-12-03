import { StyleSheet, Text, View } from 'react-native';

// Made-up week so a coach with no players yet can see what the dashboard tracks
const SAMPLE_PLAYERS = [
  { name: 'Caleb', week: 8420, days: [1, 1, 1, 0, 1, 1, 1] },
  { name: 'Lorenzo', week: 6150, days: [1, 0, 1, 1, 1, 0, 1] },
  { name: 'Beau', week: 4380, days: [0, 1, 1, 0, 1, 1, 0] },
  { name: 'Jetson', week: 1920, days: [1, 0, 0, 0, 1, 0, 0] },
];

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function SampleTeamPreview() {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>{"Here's what you'll see"}</Text>
        <View style={styles.samplePill}>
          <Text style={styles.samplePillText}>SAMPLE</Text>
        </View>
      </View>
      <Text style={styles.subheading}>
        Every touch your players log shows up here, ranked on the team leaderboard.
      </Text>

      <View style={styles.card}>
        <View style={styles.dayHeaderRow}>
          <View style={styles.nameCol} />
          <View style={styles.daysCol}>
            {DAY_LABELS.map((d, i) => (
              <Text key={i} style={styles.dayLabel}>{d}</Text>
            ))}
          </View>
          <Text style={styles.weekLabel}>WEEK</Text>
        </View>

        {SAMPLE_PLAYERS.map((p, i) => (
          <View key={p.name} style={styles.row}>
            <View style={styles.nameCol}>
              <Text style={[styles.rank, i === 0 && styles.rankFirst]}>{i + 1}</Text>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{p.name[0]}</Text>
              </View>
              <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
            </View>
            <View style={styles.daysCol}>
              {p.days.map((trained, d) => (
                <View key={d} style={[styles.dayDot, trained ? styles.dayDotOn : null]} />
              ))}
            </View>
            <Text style={styles.weekTouches}>{p.week.toLocaleString()}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 17,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  samplePill: {
    backgroundColor: '#FFF4DE',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  samplePillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#ffb724',
    letterSpacing: 0.5,
  },
  subheading: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 4,
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    opacity: 0.6,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0F2F5',
  },
  nameCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rank: {
    width: 14,
    fontSize: 13,
    fontWeight: '900',
    color: '#78909C',
  },
  rankFirst: {
    color: '#ffb724',
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E3F0FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#1f89ee',
  },
  name: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  daysCol: {
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 8,
  },
  dayLabel: {
    width: 10,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: '#78909C',
  },
  dayDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E5E7EB',
  },
  dayDotOn: {
    backgroundColor: '#31af4d',
  },
  weekLabel: {
    width: 52,
    textAlign: 'right',
    fontSize: 10,
    fontWeight: '700',
    color: '#78909C',
  },
  weekTouches: {
    width: 52,
    textAlign: 'right',
    fontSize: 14,
    fontWeight: '900',
    color: '#1a1a2e',
  },
});

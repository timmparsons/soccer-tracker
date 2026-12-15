import FreePlayTimer from '@/components/FreePlayTimer';
import { pickDailyCircuit, useWorkoutLibrary } from '@/hooks/useWorkouts';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ComponentProps, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface Tool {
  key: string;
  title: string;
  subtitle: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  onPress?: () => void;
}

// The same timers players use on the Train tab, for running drills at
// practice. Each tool checks is_coach itself, so nothing gets logged.
const TrainingToolsCard = () => {
  const router = useRouter();
  const [showTimer, setShowTimer] = useState(false);
  const { workouts } = useWorkoutLibrary();
  const fiveMinCircuit = pickDailyCircuit(workouts, 300);
  const tenMinCircuit = pickDailyCircuit(workouts, 600);

  const tools: Tool[] = [
    {
      key: 'timer',
      title: 'Free Play',
      subtitle: 'Timer + scanning',
      icon: 'timer',
      color: '#1f89ee',
      onPress: () => setShowTimer(true),
    },
    {
      key: 'burst',
      title: '4-Min Burst',
      subtitle: '20s work / 10s rest',
      icon: 'flash',
      color: '#ffb724',
      onPress: () => router.push('/(modals)/tabata'),
    },
    {
      key: 'circuit5',
      title: '5-Min Circuit',
      subtitle: '5 stations',
      icon: 'barbell',
      color: '#1f89ee',
      onPress: fiveMinCircuit
        ? () => router.push({ pathname: '/(modals)/circuit', params: { id: fiveMinCircuit.id } })
        : undefined,
    },
    {
      key: 'circuit10',
      title: '10-Min Circuit',
      subtitle: '10 stations',
      icon: 'barbell',
      color: '#1f89ee',
      onPress: tenMinCircuit
        ? () => router.push({ pathname: '/(modals)/circuit', params: { id: tenMinCircuit.id } })
        : undefined,
    },
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Training Tools</Text>
      <Text style={styles.subtitle}>Run these at practice. Nothing gets logged.</Text>
      <View style={styles.grid}>
        {tools.map((tool) => (
          <TouchableOpacity
            key={tool.key}
            style={[styles.tile, !tool.onPress && styles.tileDisabled]}
            onPress={tool.onPress}
            disabled={!tool.onPress}
            activeOpacity={0.85}
          >
            <View style={styles.iconBg}>
              <Ionicons name={tool.icon} size={20} color={tool.color} />
            </View>
            <Text style={styles.tileTitle}>{tool.title}</Text>
            <Text style={styles.tileSubtitle}>{tool.subtitle}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FreePlayTimer visible={showTimer} onClose={() => setShowTimer(false)} />
    </View>
  );
};

export default TrainingToolsCard;

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#78909C',
    marginTop: 2,
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  tileDisabled: {
    opacity: 0.5,
  },
  iconBg: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F5F8FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  tileSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78909C',
  },
});

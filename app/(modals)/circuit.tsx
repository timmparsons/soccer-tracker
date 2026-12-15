import CircuitRunnerModal from '@/components/modals/CircuitRunnerModal';
import { useWorkoutLibrary } from '@/hooks/useWorkouts';
import { useProfile } from '@/hooks/useProfile';
import { useUser } from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function CircuitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: user } = useUser();
  const { data: profile } = useProfile(user?.id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { workouts, isLoading } = useWorkoutLibrary();

  const workout = workouts.find((w) => w.id === id);

  useEffect(() => {
    if (workout) track('circuit_viewed', { workoutId: workout.id, title: workout.title });
  }, [workout]);

  const handleCompleted = () => {
    if (!user?.id) return;
    queryClient.invalidateQueries({ queryKey: ['activity-feed'] });
    queryClient.invalidateQueries({ queryKey: ['touch-tracking', user.id] });
    queryClient.invalidateQueries({ queryKey: ['active-streak', user.id] });
    queryClient.invalidateQueries({ queryKey: ['challenge-completions', user.id] });
  };

  if (isLoading || !workout || !user?.id || !profile) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' }}>
        <ActivityIndicator size='large' color='#1f89ee' />
      </View>
    );
  }

  return (
    <CircuitRunnerModal
      visible={true}
      onClose={() => router.back()}
      workout={workout}
      steps={workout.steps}
      profileId={user.id}
      onCompleted={handleCompleted}
      logTouches={!profile?.is_coach}
    />
  );
}

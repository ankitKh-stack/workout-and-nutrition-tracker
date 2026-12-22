import { Stack } from 'expo-router';

// Opening a screen from another tab (Set targets on Nutrition) keeps More underneath it.
export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false }}>
      {/* More draws its own large title. */}
      <Stack.Screen name="index" options={{ headerShown: false, title: 'More' }} />
      <Stack.Screen name="history/index" options={{ title: 'History' }} />
      <Stack.Screen name="history/[workoutId]" options={{ title: '' }} />
      <Stack.Screen name="targets" options={{ title: 'Daily targets' }} />
      <Stack.Screen name="backup" options={{ title: 'Backup' }} />
      <Stack.Screen name="updates" options={{ title: 'App updates' }} />
      <Stack.Screen name="foods" options={{ title: 'My foods' }} />
    </Stack>
  );
}

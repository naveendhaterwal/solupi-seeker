import { Tabs, router } from 'expo-router';
import { Platform } from 'react-native';
import { BottomNavigation, type NavKey } from '@/components/layout/BottomNavigation';
import { colors } from '@/theme';

/**
 * Tabs: Wallet · Swap · [Pay] · Activity · Profile.
 * Pay is the home route and the app opens on it.
 */
export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="home"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        animation: 'none',
        lazy: false,
        freezeOnBlur: Platform.OS !== 'web',
      }}
      tabBar={({ state, navigation }) => {
        const active = state.routes[state.index].name as NavKey;
        return (
          <BottomNavigation
            active={active}
            onSelect={(key) => {
              if (key === 'home' && active === 'home') {
                router.push('/pay/scan');
              } else {
                navigation.navigate(key);
              }
            }}
            onScan={() => router.push('/pay/scan')}
          />
        );
      }}
    >
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="swap" />
      <Tabs.Screen name="home" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

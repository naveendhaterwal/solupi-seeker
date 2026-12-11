import { Tabs, router } from 'expo-router';
import { Animated, Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { BottomNavigation, type NavKey } from '@/components/layout/BottomNavigation';
import { colors, motion } from '@/theme';

/**
 * Tab switch, transitions.dev #08 page side-by-side: the leaving tab fades and drifts 8 px toward its
 * side of the bar, the arriving one comes 8 px from its side. Small on purpose: tabs switch many
 * times a day, so the motion says "you moved sideways" without slowing anyone down.
 */
const tabScene = ({ current }: { current: { progress: Animated.Value } }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-motion.distance.base, 0, motion.distance.base] }) }],
  },
});

/**
 * Tabs: Wallet · Swap · [Pay] · Activity · Profile.
 * Pay is the home route and the app opens on it.
 */
export default function TabsLayout() {
  // Bottom tabs animate with RN Animated, which ignores the OS setting: honour reduce motion here.
  const reduce = useReducedMotion();
  return (
    <Tabs
      initialRouteName="home"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        animation: reduce ? 'none' : 'shift',
        sceneStyleInterpolator: tabScene,
        transitionSpec: motion.tabTransition,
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

import { Compass, House, User } from 'lucide-react-native';
import { Tabs } from 'expo-router/js-tabs';

import { makeTabBar } from '@/components/ui/tab-bar';

const TabBar = makeTabBar({
  index: { label: 'Feed', icon: House },
  explore: { label: 'Explore', icon: Compass },
  profile: { label: 'Profile', icon: User },
});

export default function UserTabs() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

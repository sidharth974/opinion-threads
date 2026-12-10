import { ChartColumn, LayoutDashboard, Plus, Users } from 'lucide-react-native';
import { Tabs } from 'expo-router/js-tabs';

import { makeTabBar } from '@/components/ui/tab-bar';
import { useDashboardStats } from '@/lib/api/owner';

const TabBar = makeTabBar({
  index: { label: 'Home', icon: LayoutDashboard },
  'compose-tab': { label: 'Compose', icon: Plus },
  insights: { label: 'Insights', icon: ChartColumn },
  users: { label: 'Users', icon: Users },
});

export default function OwnerTabs() {
  const stats = useDashboardStats();
  const openReports = stats.data?.open_reports ?? 0;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="compose-tab" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="users" options={{ tabBarBadge: openReports > 0 ? openReports : undefined }} />
    </Tabs>
  );
}

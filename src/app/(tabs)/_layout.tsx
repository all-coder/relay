import { Tabs } from 'expo-router';
import { House, Map, Radio, List } from 'lucide-react-native';
import { colors, mono } from '@/theme/tokens';
export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.text, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border, minHeight: 64, paddingTop: 8, paddingBottom: 8 }, tabBarLabelStyle: { fontFamily: mono, fontSize: 10, marginBottom: 4 }, sceneStyle: { backgroundColor: colors.bg } }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <House size={21} color={color} /> }} />
    <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: ({ color }) => <Map size={21} color={color} /> }} />
    <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: ({ color }) => <List size={21} color={color} /> }} />
    <Tabs.Screen name="mesh" options={{ title: 'Mesh', tabBarIcon: ({ color }) => <Radio size={21} color={color} /> }} />
  </Tabs>;
}

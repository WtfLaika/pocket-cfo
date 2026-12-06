import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Home,
  List,
  Settings,
  WalletCards,
} from "lucide-react-native";

import {
  tabBarLabelStyle,
} from "@/constants/screens";
import { useAppColors } from "@/hooks/use-app-colors";

export default function TabsLayout() {
  const colors = useAppColors();
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.tertiary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 78,
          paddingTop: 8,
        },
        tabBarLabelStyle: tabBarLabelStyle,
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t("navigation.home"),
          tabBarIcon: ({ color, size }) => (
            <Home color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: t("navigation.transactions"),
          tabBarIcon: ({ color, size }) => (
            <List color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="budgets"
        options={{
          title: t("navigation.budgets"),
          tabBarIcon: ({ color, size }) => (
            <WalletCards color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: t("navigation.insights"),
          tabBarIcon: ({ color, size }) => (
            <BarChart3 color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("navigation.settings"),
          tabBarIcon: ({ color, size }) => (
            <Settings color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
    </Tabs>
  );
}

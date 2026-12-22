import { Ionicons } from '@expo/vector-icons';
import { getFocusedRouteNameFromRoute, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import { HistoryScreen } from '../screens/HistoryScreen';
import { ExtraChargesScreen } from '../screens/ExtraChargesScreen';
import { ExtraFormScreen } from '../screens/ExtraFormScreen';
import { ItemFormScreen } from '../screens/ItemFormScreen';
import { PasteListScreen } from '../screens/PasteListScreen';
import { ScanListScreen } from '../screens/ScanListScreen';
import { ScanReviewScreen } from '../screens/ScanReviewScreen';
import { PersonFormScreen } from '../screens/PersonFormScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { ShoppingListScreen } from '../screens/ShoppingListScreen';
import { SlipPreviewScreen } from '../screens/SlipPreviewScreen';
import { SplitPreviewScreen } from '../screens/SplitPreviewScreen';
import { TripDetailScreen } from '../screens/TripDetailScreen';
import { TripFormScreen } from '../screens/TripFormScreen';
import { TripListScreen } from '../screens/TripListScreen';
import { colors, navigationTheme, spacing } from '../theme';
import type { MainTabParamList, SettingsStackParamList, TripsStackParamList } from './types';

const TripsStack = createNativeStackNavigator<TripsStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();

const stackScreenOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: colors.background },
  animation: 'slide_from_right' as const,
};

function TripsNavigator() {
  return (
    <TripsStack.Navigator initialRouteName="TripList" screenOptions={stackScreenOptions}>
      <TripsStack.Screen name="TripList" component={TripListScreen} />
      <TripsStack.Screen name="History" component={HistoryScreen} />
      <TripsStack.Screen name="TripForm" component={TripFormScreen} />
      <TripsStack.Screen name="PasteList" component={PasteListScreen} />
      <TripsStack.Screen name="ScanList" component={ScanListScreen} />
      <TripsStack.Screen name="ScanReview" component={ScanReviewScreen} />
      <TripsStack.Screen name="TripDetail" component={TripDetailScreen} />
      <TripsStack.Screen name="PersonForm" component={PersonFormScreen} />
      <TripsStack.Screen name="ItemForm" component={ItemFormScreen} />
      <TripsStack.Screen name="ShoppingList" component={ShoppingListScreen} />
      <TripsStack.Screen name="ExtraCharges" component={ExtraChargesScreen} />
      <TripsStack.Screen name="ExtraForm" component={ExtraFormScreen} />
      <TripsStack.Screen name="SplitPreview" component={SplitPreviewScreen} />
      <TripsStack.Screen name="SlipPreview" component={SlipPreviewScreen} />
    </TripsStack.Navigator>
  );
}

function SettingsNavigator() {
  return (
    <SettingsStack.Navigator initialRouteName="SettingsHome" screenOptions={stackScreenOptions}>
      <SettingsStack.Screen name="SettingsHome" component={SettingsScreen} />
    </SettingsStack.Navigator>
  );
}

/** Root: bottom tabs, with the tab bar hidden on nested trip screens. */
export function AppNavigator() {
  useLanguage();
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, spacing.sm);
  const tabBarStyle = {
    backgroundColor: colors.surface,
    borderTopColor: colors.borderSubtle,
    borderTopWidth: 1,
    height: 66 + bottomInset,
    paddingTop: 6,
    paddingBottom: bottomInset,
    shadowColor: colors.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  };

  return (
    <NavigationContainer theme={navigationTheme}>
      <Tabs.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle,
          tabBarItemStyle: { borderRadius: 16, marginVertical: 4, marginHorizontal: 6 },
          tabBarActiveBackgroundColor: colors.accentMuted,
          tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
          tabBarHideOnKeyboard: true,
          animation: 'fade',
          tabBarIcon: ({ focused, color, size }) => {
            const isTrips = route.name === 'TripsTab';
            const name = isTrips
              ? focused
                ? 'receipt'
                : 'receipt-outline'
              : focused
                ? 'settings'
                : 'settings-outline';
            return <Ionicons name={name} size={size} color={color} />;
          },
        })}
      >
        <Tabs.Screen
          name="TripsTab"
          component={TripsNavigator}
          options={({ route }) => {
            const routeName = getFocusedRouteNameFromRoute(route) ?? 'TripList';
            return {
              title: t('tabs.trips'),
              tabBarStyle: routeName === 'TripList' ? tabBarStyle : { display: 'none' as const },
            };
          }}
        />
        <Tabs.Screen
          name="SettingsTab"
          component={SettingsNavigator}
          options={{ title: t('tabs.settings') }}
        />
      </Tabs.Navigator>
    </NavigationContainer>
  );
}

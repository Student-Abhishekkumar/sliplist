import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import { HistoryScreen } from '../screens/HistoryScreen';
import { GlassTabBar } from '../components/GlassTabBar';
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
import { colors, navigationTheme } from '../theme';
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

/** Root: floating glass tab bar (tap to switch), hidden on nested trip screens. */
export function AppNavigator() {
  useLanguage();

  return (
    <NavigationContainer theme={navigationTheme}>
      <Tabs.Navigator
        tabBar={(props) => <GlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          animation: 'fade',
        }}
      >
        <Tabs.Screen
          name="TripsTab"
          component={TripsNavigator}
          options={{ title: t('tabs.trips') }}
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

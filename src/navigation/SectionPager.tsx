import { getFocusedRouteNameFromRoute, useNavigationState } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { GlassTabBar } from '../components/GlassTabBar';
import { useLanguage } from '../hooks/useLanguage';
import { ExtraChargesScreen } from '../screens/ExtraChargesScreen';
import { ExtraFormScreen } from '../screens/ExtraFormScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { ItemFormScreen } from '../screens/ItemFormScreen';
import { PasteListScreen } from '../screens/PasteListScreen';
import { PersonFormScreen } from '../screens/PersonFormScreen';
import { ScanListScreen } from '../screens/ScanListScreen';
import { ScanReviewScreen } from '../screens/ScanReviewScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { ShoppingListScreen } from '../screens/ShoppingListScreen';
import { SlipPreviewScreen } from '../screens/SlipPreviewScreen';
import { SplitPreviewScreen } from '../screens/SplitPreviewScreen';
import { TripDetailScreen } from '../screens/TripDetailScreen';
import { TripFormScreen } from '../screens/TripFormScreen';
import { TripListScreen } from '../screens/TripListScreen';
import { colors } from '../theme';
import type { SettingsStackParamList, TripsStackParamList } from './types';

const TripsStack = createNativeStackNavigator<TripsStackParamList>();
const HistoryStack = createNativeStackNavigator<TripsStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();

const stackScreenOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: colors.background },
  animation: 'slide_from_right' as const,
};

/**
 * Focus reporters: each wrapped root screen reports its stack's focused
 * route name up to the pager, so the tab bar can hide on nested screens.
 * (NativeStack navigators take no onStateChange prop, hence the wrappers.)
 */
const reporters: {
  trips: (name: string) => void;
  history: (name: string) => void;
  settings: (name: string) => void;
} = {
  trips: () => undefined,
  history: () => undefined,
  settings: () => undefined,
};

function useFocusedNameReport(report: (name: string) => void) {
  const name = useNavigationState((state) => {
    const route = state.routes[state.index ?? 0];
    if (!route) return '';
    return getFocusedRouteNameFromRoute(route) ?? route.name;
  });
  useEffect(() => {
    if (name) report(name);
  }, [name, report]);
}

function TripListWithReport(props: NativeStackScreenProps<TripsStackParamList, 'TripList'>) {
  useFocusedNameReport(reporters.trips);
  return <TripListScreen {...props} />;
}

function HistoryWithReport(props: NativeStackScreenProps<TripsStackParamList, 'History'>) {
  useFocusedNameReport(reporters.history);
  return <HistoryScreen {...props} />;
}

function SettingsWithReport(
  _props: NativeStackScreenProps<SettingsStackParamList, 'SettingsHome'>,
) {
  useFocusedNameReport(reporters.settings);
  return <SettingsScreen />;
}

/** All trip-flow screens, shared by the Slips page and the History page. */
function TripFlowScreens({
  Stack,
  ListScreen,
  HistoryComp,
}: {
  Stack: typeof TripsStack;
  ListScreen: ComponentType<NativeStackScreenProps<TripsStackParamList, 'TripList'>>;
  HistoryComp: ComponentType<NativeStackScreenProps<TripsStackParamList, 'History'>>;
}) {
  return (
    <>
      <Stack.Screen name="TripList" component={ListScreen} />
      <Stack.Screen name="History" component={HistoryComp} />
      <Stack.Screen name="TripForm" component={TripFormScreen} />
      <Stack.Screen name="PasteList" component={PasteListScreen} />
      <Stack.Screen name="ScanList" component={ScanListScreen} />
      <Stack.Screen name="ScanReview" component={ScanReviewScreen} />
      <Stack.Screen name="TripDetail" component={TripDetailScreen} />
      <Stack.Screen name="PersonForm" component={PersonFormScreen} />
      <Stack.Screen name="ItemForm" component={ItemFormScreen} />
      <Stack.Screen name="ShoppingList" component={ShoppingListScreen} />
      <Stack.Screen name="ExtraCharges" component={ExtraChargesScreen} />
      <Stack.Screen name="ExtraForm" component={ExtraFormScreen} />
      <Stack.Screen name="SplitPreview" component={SplitPreviewScreen} />
      <Stack.Screen name="SlipPreview" component={SlipPreviewScreen} />
    </>
  );
}

function TripsNavigator() {
  return (
    <TripsStack.Navigator initialRouteName="TripList" screenOptions={stackScreenOptions}>
      <TripFlowScreens Stack={TripsStack} ListScreen={TripListWithReport} HistoryComp={HistoryWithReport} />
    </TripsStack.Navigator>
  );
}

function HistoryNavigator() {
  return (
    <HistoryStack.Navigator initialRouteName="History" screenOptions={stackScreenOptions}>
      <TripFlowScreens Stack={HistoryStack} ListScreen={TripListScreen} HistoryComp={HistoryWithReport} />
    </HistoryStack.Navigator>
  );
}

function SettingsNavigator() {
  return (
    <SettingsStack.Navigator initialRouteName="SettingsHome" screenOptions={stackScreenOptions}>
      <SettingsStack.Screen name="SettingsHome" component={SettingsWithReport} />
    </SettingsStack.Navigator>
  );
}

const SECTION_COUNT = 3;

/**
 * Connected section pager: Slips (0) · History (1) · Settings (2).
 *
 * Both the glass tab bar (drag on the bar) and a horizontal swipe on the
 * section content drive the same continuous `pageProgress` shared value, so
 * the adjacent section literally follows the finger and springs into place
 * on release — the sections behave as one connected surface instead of
 * jumping like separate windows. Each section keeps its own navigation
 * stack; the tab bar only shows while a section root (or a transition) is
 * on screen, exactly like the previous hidden-on-nested behaviour.
 */
export function SectionPager() {
  useLanguage();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState({
    trips: 'TripList',
    history: 'History',
    settings: 'SettingsHome',
  });

  const pageProgress = useSharedValue(0);
  const itemWidth = useSharedValue(0);
  const dragStartProgress = useRef(0);
  const lastTickIndex = useRef(0);

  useEffect(() => {
    reporters.trips = (name) =>
      setFocused((prev) => (prev.trips === name ? prev : { ...prev, trips: name }));
    reporters.history = (name) =>
      setFocused((prev) => (prev.history === name ? prev : { ...prev, history: name }));
    reporters.settings = (name) =>
      setFocused((prev) => (prev.settings === name ? prev : { ...prev, settings: name }));
  }, []);

  const selectPage = useCallback(
    (index: number) => {
      const target = Math.min(SECTION_COUNT - 1, Math.max(0, index));
      pageProgress.value = withSpring(target, { damping: 22, stiffness: 240 });
      setPage(target);
    },
    [pageProgress],
  );

  const tickHaptic = useCallback((index: number) => {
    if (index === lastTickIndex.current) return;
    lastTickIndex.current = index;
    Haptics.selectionAsync().catch(() => undefined);
  }, []);

  const atSectionRoot =
    page === 0
      ? focused.trips === 'TripList' || focused.trips === 'History'
      : page === 1
        ? focused.history === 'History'
        : focused.settings === 'SettingsHome';

  const tabBarVisible = dragging || atSectionRoot;
  const selectedTab = page === 0 && focused.trips === 'History' ? 1 : page;

  const pageStyle0 = useAnimatedStyle(() => ({
    transform: [{ translateX: (0 - pageProgress.value) * width }],
  }));
  const pageStyle1 = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - pageProgress.value) * width }],
  }));
  const pageStyle2 = useAnimatedStyle(() => ({
    transform: [{ translateX: (2 - pageProgress.value) * width }],
  }));
  const pageStyles = [pageStyle0, pageStyle1, pageStyle2];

  const contentGesture = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .enabled(atSectionRoot && !dragging)
    .onStart(() => {
      dragStartProgress.current = pageProgress.value;
      runOnJS(setDragging)(true);
    })
    .onUpdate((event) => {
      if (width <= 0) return;
      const next = Math.min(
        SECTION_COUNT - 1,
        Math.max(0, dragStartProgress.current - event.translationX / width),
      );
      pageProgress.value = next;
      runOnJS(tickHaptic)(Math.round(next));
    })
    .onEnd(() => {
      const target = Math.min(
        SECTION_COUNT - 1,
        Math.max(0, Math.round(pageProgress.value)),
      );
      runOnJS(selectPage)(target);
    })
    .onFinalize(() => {
      runOnJS(setDragging)(false);
    });

  const pages = [
    <TripsNavigator key="trips" />,
    <HistoryNavigator key="history" />,
    <SettingsNavigator key="settings" />,
  ];

  return (
    <View style={styles.root}>
      <GestureDetector gesture={contentGesture}>
        <View style={styles.pager}>
          {pages.map((element, index) => (
            <Animated.View
              key={index}
              pointerEvents={page === index && !dragging ? 'auto' : 'none'}
              style={[styles.page, pageStyles[index]]}
            >
              {element}
            </Animated.View>
          ))}
        </View>
      </GestureDetector>
      {tabBarVisible ? (
        <GlassTabBar
          page={selectedTab}
          pageProgress={pageProgress}
          itemWidth={itemWidth}
          onSelectPage={selectPage}
          onDragStart={() => setDragging(true)}
          onDragEnd={() => setDragging(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  pager: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  page: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
});

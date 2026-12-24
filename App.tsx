import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useBootstrap } from './src/hooks/useBootstrap';
import { AppNavigator } from './src/navigation/AppNavigator';
import { BootstrapScreen } from './src/screens/BootstrapScreen';
import { colors } from './src/theme';

/**
 * SlipList entry point. The database and settings are prepared before the
 * navigator mounts; a failure shows a retry screen instead of a crash.
 */
export default function App() {
  const { status, detail, retry } = useBootstrap();

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <View style={styles.root}>
          <StatusBar style="dark" />
          {status === 'ready' ? (
            <AppNavigator />
          ) : (
            <BootstrapScreen status={status} detail={detail} onRetry={retry} />
          )}
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});

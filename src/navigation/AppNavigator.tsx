import { NavigationContainer } from '@react-navigation/native';
import { navigationTheme } from '../theme';
import { SectionPager } from './SectionPager';

/**
 * Root: three connected sections (Slips / History / Settings) in a pager —
 * tap the glass tab bar or drag/swipe between sections; the pages follow
 * the finger and spring into place. Each section keeps its own stack.
 */
export function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <SectionPager />
    </NavigationContainer>
  );
}

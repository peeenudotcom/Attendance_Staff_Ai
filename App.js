import React from 'react';
import { Text, TextInput } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { ThemeProvider } from './src/context/ThemeContext';
import { loadSavedBrand } from './src/services/brand';
import { applyBrand, applyTheme, T } from './src/ui/tokens';
import { followPhone, loadTheme } from './src/services/theme';
import { loadMotion } from './src/services/motion';
import { LanguageProvider } from './src/i18n';

// Phones set to very large text would push screens off the edge; let text grow a little, not without limit.
Text.defaultProps = { ...(Text.defaultProps || {}), maxFontSizeMultiplier: 1.2 };
TextInput.defaultProps = { ...(TextInput.defaultProps || {}), maxFontSizeMultiplier: 1.2 };

// The company's colours must be set before any screen file loads (their styles are made then), so the navigator is
// loaded only after the saved brand has been applied.
let AppNavigator = null;
function AppContent() {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    Promise.all([loadTheme(), loadSavedBrand(), loadMotion()]).then(([dark, brand]) => {
      applyTheme(dark); // dark mode first, then the company's colour on top
      applyBrand(brand);
      AppNavigator = require('./src/navigation/AppNavigator').default;
      setReady(true);
    });
    return followPhone();
  }, []);
  if (!ready) return null;
  return (
    <>
      <StatusBar style={T.statusBar === 'light-content' ? 'light' : 'dark'} />
      <AppNavigator />
    </>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

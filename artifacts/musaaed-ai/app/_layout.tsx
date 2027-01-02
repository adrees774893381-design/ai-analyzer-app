import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_700Bold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { Stack } from 'expo-router';
import { Head } from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { I18nManager, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setBaseUrl } from '@workspace/api-client-react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AssistantProvider } from '@/contexts/AssistantContext';
import { useColors } from '@/hooks/useColors';

// Layouts set right-to-left explicitly, so stop Arabic phones mirroring them back.
I18nManager.allowRTL(false);
if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync();
const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
  (process.env.EXPO_PUBLIC_DOMAIN ? `https://${process.env.EXPO_PUBLIC_DOMAIN}` : null);
setBaseUrl(apiBaseUrl);

export default function RootLayout() {
  const c = useColors();
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_700Bold,
  });

  useEffect(() => {
    if (Platform.OS !== 'web' && (fontsLoaded || fontError)) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // On web, render the app with the browser fallback font while bundled fonts
  // load. Returning null here leaves the Expo preview entirely white on a cold load.
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.background }}>
          <KeyboardProvider>
            <AssistantProvider>
              <Head>
                <title>مساعد</title>
                <meta name="description" content="مساعدك الذكي… معك أينما كنت" />
                <meta property="og:title" content="مساعد" />
                <meta property="og:description" content="مساعدك الذكي… معك أينما كنت" />
                <meta property="og:locale" content="ar" />
              </Head>
              <StatusBar style="auto" />
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }} />
            </AssistantProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

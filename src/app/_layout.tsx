import { Caveat_700Bold } from '@expo-google-fonts/caveat';
import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { hydrate } from '../lib/store';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, Caveat_700Bold });
  const [stored, setStored] = useState(false);

  useEffect(() => { hydrate().then(() => setStored(true)); }, []);
  const ready = fontsLoaded && stored;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F6F4EF' } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="boss" options={{ gestureEnabled: false }} />
          <Stack.Screen name="squishy" options={{ gestureEnabled: false }} />
          <Stack.Screen name="spin" options={{ gestureEnabled: false }} />
          <Stack.Screen name="smash" options={{ gestureEnabled: false }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

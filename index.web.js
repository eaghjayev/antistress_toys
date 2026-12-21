// Web entry: Skia draws with CanvasKit on the web, which must load before any screen renders.
// (Used for testing in a browser; the real app is iOS.)
import '@expo/metro-runtime';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' }).then(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-router/entry');
});

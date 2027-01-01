import { requireOptionalNativeModule } from 'expo';

type NativeApi = {
  isEnabled(): boolean;
  listApps(): { label: string; packageName: string }[];
  runAction(action: string, packageName: string, argument: string): Promise<string>;
};

// null in Expo Go, web and iOS: the service only exists in a custom Android build.
export default requireOptionalNativeModule<NativeApi>('MusaaedAccessibility');

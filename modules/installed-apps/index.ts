import { NativeModule, requireOptionalNativeModule } from 'expo';

export interface PackageInfo {
  installed: boolean;
  versionName: string | null;
  versionCode: number | null;
}

declare class InstalledAppsModule extends NativeModule {
  getPackageInfo(packageName: string): Promise<PackageInfo>;
  openApp(packageName: string): Promise<boolean>;
}

// requireOptionalNativeModule: se o módulo não estiver na compilação
// (por exemplo no Expo Go), retorna null em vez de quebrar o aplicativo.
export default requireOptionalNativeModule<InstalledAppsModule>('InstalledApps');

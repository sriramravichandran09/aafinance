import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zyncfin.app',
  appName: 'ZyncFin',
  webDir: 'dist',
  version: '1.0.1',
  server: {
    androidScheme: 'https',
  },
  ios: {
    backgroundColor: '#000000',
  },
};

export default config;

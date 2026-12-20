import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vyronex.fagram',
  appName: 'Fagram',
  webDir: 'dist',
  server: {
    hostname: 'fagram',
    androidScheme: 'https',
    iosScheme: 'capacitor'
  }
};

export default config;

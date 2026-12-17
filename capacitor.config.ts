import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.harshiya.safecampus',
  appName: 'SafeCampus',
  webDir: 'dist',
  android: {
    // The bundled app talks to the deployed API over HTTPS only
    allowMixedContent: false
  },
  // CAP_EMULATOR=1: test build that talks to the local dev server (http://10.0.2.2:5173) from the emulator
  ...(process.env.CAP_EMULATOR ? { server: { androidScheme: 'http', cleartext: true } } : {})
}

export default config

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/auth/AuthProvider';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { SettingsProvider, useSettings } from '../src/settings/SettingsProvider';

function RegionalApp() {
  const { settings } = useSettings();
  return (
    <CatalogDataProvider region={settings.region}>
      <ProfileProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
      </ProfileProvider>
    </CatalogDataProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <RegionalApp />
      </SettingsProvider>
    </AuthProvider>
  );
}

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/auth/AuthProvider';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';

export default function RootLayout() {
  return (
    <AuthProvider>
      <CatalogDataProvider>
        <ProfileProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
        </ProfileProvider>
      </CatalogDataProvider>
    </AuthProvider>
  );
}

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';

export default function RootLayout() {
  return (
    <CatalogDataProvider>
      <ProfileProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
      </ProfileProvider>
    </CatalogDataProvider>
  );
}

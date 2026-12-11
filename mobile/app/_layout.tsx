import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/auth/AuthProvider';
import { CartProvider } from '../src/cart/CartProvider';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { SaveActionProvider } from '../src/components/FolderSheet';
import { ToastProvider } from '../src/components/Toast';
import { MuteProvider } from '../src/feed/MuteProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { SavedProvider } from '../src/saved/SavedProvider';
import { SettingsProvider, useSettings } from '../src/settings/SettingsProvider';

function RegionalApp() {
  const { settings } = useSettings();
  return (
    <CatalogDataProvider region={settings.region}>
      <ProfileProvider>
        <CartProvider>
          <SavedProvider>
            <MuteProvider>
              <ToastProvider>
                <SaveActionProvider>
                  <StatusBar style="light" />
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
                </SaveActionProvider>
              </ToastProvider>
            </MuteProvider>
          </SavedProvider>
        </CartProvider>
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

// Pega aquí el objeto de configuración de tu app Web de Firebase (ver docs/firebase-setup.md).
// La apiKey web no es secreta: la seguridad la dan las reglas de Firestore.
export const firebaseConfig = {
  apiKey: 'REPLACE_WITH_API_KEY',
  authDomain: 'REPLACE_WITH_PROJECT_ID.firebaseapp.com',
  projectId: 'REPLACE_WITH_PROJECT_ID',
  storageBucket: 'REPLACE_WITH_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'REPLACE_WITH_SENDER_ID',
  appId: 'REPLACE_WITH_APP_ID',
};

/** False while the values above are still the placeholders: the app then works offline only. */
export const isFirebaseConfigured = !firebaseConfig.apiKey.startsWith('REPLACE');

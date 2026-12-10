// Pega aquí el objeto de configuración de tu app Web de Firebase (ver docs/firebase-setup.md).
// La apiKey web no es secreta: la seguridad la dan las reglas de Firestore.
export const firebaseConfig = {
  apiKey: "AIzaSyAxu_SfJ3DdY5RYIDoUjtPQQ-i8mtDlBXE",
  authDomain: "gamefeed-7e38c.firebaseapp.com",
  projectId: "gamefeed-7e38c",
  storageBucket: "gamefeed-7e38c.firebasestorage.app",
  messagingSenderId: "770997968976",
  appId: "1:770997968976:web:c088adf97e598bd6d6b155"
};

/** False while the values above are still the placeholders: the app then works offline only. */
export const isFirebaseConfigured = !firebaseConfig.apiKey.startsWith('REPLACE');

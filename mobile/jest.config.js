module.exports = {
  preset: 'jest-expo',
  // Reanimated's own Jest resolver: swaps the native-only modules for their JS versions.
  resolver: 'react-native-reanimated/jest/resolver',
  moduleNameMapper: { '^@shared/(.*)$': '<rootDir>/../shared/$1' },
  setupFiles: ['<rootDir>/test/setup.ts'],
  // jest-expo's pattern plus @shopify/flash-list, which ships ES modules.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@shopify/flash-list))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
};

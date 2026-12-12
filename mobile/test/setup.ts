jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
// FlashList's own jest setup: gives the list a measured size so it renders its cells.
require('@shopify/flash-list/jestSetup');
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
// Official mocks for the gesture libraries.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// This path is internal to the library: re-check it on every SDK upgrade.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
// Load the gesture library first: its reanimated wrapper must see the finished mock, not a partly built one
// when a test file imports something that pulls reanimated in before gesture-handler.
require('react-native-gesture-handler');

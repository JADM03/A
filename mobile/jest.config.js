module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: { '^@shared/(.*)$': '<rootDir>/../shared/$1' },
  setupFiles: ['<rootDir>/test/setup.ts'],
};

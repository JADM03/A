import { detectLanguage, en, es, stringsFor } from '../src/i18n/strings';

test('es has exactly the same keys as en', () => {
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((s) => `${k}.${s}`) : [k]));
  expect(keys(es).sort()).toEqual(keys(en).sort());
});

test('functions take the same input in both languages', () => {
  expect(en.reviews(5)).toBe('5 reviews');
  expect(es.reviews(5)).toBe('5 reseñas');
});

test('stringsFor picks the language', () => {
  expect(stringsFor('es')).toBe(es);
  expect(stringsFor('en')).toBe(en);
});

test('detectLanguage', () => {
  expect(detectLanguage('es')).toBe('es'); expect(detectLanguage('ES')).toBe('es');
  expect(detectLanguage('en')).toBe('en'); expect(detectLanguage('fr')).toBe('en'); expect(detectLanguage(null)).toBe('en');
});

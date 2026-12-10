import { formatMoney } from '../src/format';

test('formatMoney', () => {
  expect(formatMoney(1999, 'USD', 'en-US')).toBe('$19.99');
  expect(formatMoney(500, 'EUR', 'es-ES')).toMatch(/5,00\s?€/);
});

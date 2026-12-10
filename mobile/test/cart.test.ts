import { cartReducer, estimateTotal, visibleItems } from '../src/cart/cart';
import { game, item, prices } from './helpers';

test('add stores price at add time; re-adding keeps the original', () => {
  let s = cartReducer({}, { type: 'add', game: game({ appid: 1 }), price: { initial: 2000, final: 1000, discountPercent: 50, formatted: '10,00€' }, currency: 'EUR', now: 1 });
  expect(s['1']).toMatchObject({ priceAtAdd: { final: 1000, currency: 'EUR', formatted: '10,00€' }, addedAt: 1, deleted: false });
  s = cartReducer(s, { type: 'add', game: game({ appid: 1 }), price: { initial: 2000, final: 500, discountPercent: 75, formatted: '5,00€' }, currency: 'EUR', now: 2 });
  expect(s['1'].priceAtAdd?.final).toBe(1000);
});
test('free and upcoming games have no price at add', () => {
  const s = cartReducer({}, { type: 'add', game: game({ appid: 2, isFree: true }), price: undefined, currency: 'EUR', now: 1 });
  expect(s['2'].priceAtAdd).toBeNull();
});
test('remove leaves a tombstone hidden from visible items; add revives', () => {
  let s = cartReducer({}, { type: 'add', game: game({ appid: 1 }), price: undefined, currency: 'EUR', now: 1 });
  s = cartReducer(s, { type: 'remove', appid: 1, now: 5 });
  expect(s['1']).toMatchObject({ deleted: true, updatedAt: 5 });
  expect(visibleItems(s)).toEqual([]);
  s = cartReducer(s, { type: 'add', game: game({ appid: 1 }), price: undefined, currency: 'EUR', now: 9 });
  expect(s['1']).toMatchObject({ deleted: false, addedAt: 9 });
});
test('estimateTotal sums current region prices and counts exclusions', () => {
  const items = [item(1), item(2), item(3)];
  const p = prices({ 1: { initial: 1000, final: 1000, discountPercent: 0, formatted: '' }, 2: { initial: 2000, final: 500, discountPercent: 75, formatted: '' } }, 'EUR');
  expect(estimateTotal(items, p)).toEqual({ amount: 1500, currency: 'EUR', counted: 2, excluded: 1 });
});

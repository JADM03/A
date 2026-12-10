import { mergeCarts } from '../src/cart/cart';
import { item } from './helpers';

test('newer side wins per game; tombstones are respected', () => {
  const local = { '1': item(1, { updatedAt: 10 }), '2': item(2, { updatedAt: 5, deleted: true }) };
  const remote = { '1': item(1, { updatedAt: 3 }), '2': item(2, { updatedAt: 4 }), '3': item(3, { updatedAt: 7 }) };
  const { merged, toPush } = mergeCarts(local, remote);
  expect(merged['2'].deleted).toBe(true);
  expect(merged['3']).toEqual(remote['3']);
  expect(toPush.map((i) => i.appid).sort()).toEqual([1, 2]);
});

test('remote deletion newer than local add removes it', () => {
  const { merged } = mergeCarts({ '1': item(1, { updatedAt: 2 }) }, { '1': item(1, { updatedAt: 6, deleted: true }) });
  expect(merged['1'].deleted).toBe(true);
});

test('a tie keeps the local item and pushes it only when it differs', () => {
  const same = mergeCarts({ '1': item(1, { updatedAt: 4 }) }, { '1': item(1, { updatedAt: 4 }) });
  expect(same.toPush).toEqual([]);
  const differs = mergeCarts({ '1': item(1, { updatedAt: 4, carriedAt: 4 }) }, { '1': item(1, { updatedAt: 4 }) });
  expect(differs.merged['1'].carriedAt).toBe(4);
  expect(differs.toPush.map((i) => i.appid)).toEqual([1]);
});

test('a remote item newer than local replaces it and is not pushed back', () => {
  const remote = { '1': item(1, { updatedAt: 9, carriedAt: 9 }) };
  const { merged, toPush } = mergeCarts({ '1': item(1, { updatedAt: 2 }) }, remote);
  expect(merged['1']).toEqual(remote['1']);
  expect(toPush).toEqual([]);
});

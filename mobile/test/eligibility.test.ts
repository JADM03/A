import { pickSource, isEligible, isOnSale } from '../src/feed/eligibility';
import { game, prices } from './helpers';

test('pickSource prefers hls on native and needs mp4 on web', () => {
  expect(pickSource({ hls: 'h', mp4: 'm', thumbnail: 't' }, 'native')).toBe('h');
  expect(pickSource({ mp4: 'm', thumbnail: 't' }, 'native')).toBe('m');
  expect(pickSource({ hls: 'h', mp4: 'm', thumbnail: 't' }, 'web')).toBe('m');
  expect(pickSource({ hls: 'h', thumbnail: 't' }, 'web')).toBeNull();
});
test('eligible if priced in region, free or upcoming', () => {
  const p = prices({ 1: { initial: 1000, final: 500, discountPercent: 50, formatted: '5,00€' } });
  expect(isEligible(game({ appid: 1 }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 2 }), p, 'native')).toBe(false);
  expect(isEligible(game({ appid: 3, isFree: true }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 4, comingSoon: true }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 1, trailer: { hls: 'h', thumbnail: 't' } }), p, 'web')).toBe(false);
});
test('isOnSale uses the region discount', () => {
  const p = prices({ 1: { initial: 1000, final: 500, discountPercent: 50, formatted: '' }, 2: { initial: 1000, final: 1000, discountPercent: 0, formatted: '' } });
  expect(isOnSale(game({ appid: 1 }), p)).toBe(true);
  expect(isOnSale(game({ appid: 2 }), p)).toBe(false);
});

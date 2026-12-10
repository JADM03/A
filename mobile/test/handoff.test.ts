import { currentUrl, nextStep, parseAppids, progressLabel, startHandoff } from '../src/store/handoff';
import { steamGuided } from '../src/store/storeCartProvider';
import { en, es } from '../src/i18n/strings';

test('handoff walks the games then the Steam cart', () => {
  let s = startHandoff([10, 20]);
  expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/app/10/');
  expect(progressLabel(s, en)).toBe('Game 1 of 2');
  s = nextStep(s); expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/app/20/');
  expect(progressLabel(s, es)).toBe('Juego 2 de 2');
  s = nextStep(s); expect(s.phase).toBe('cart'); expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/cart/');
  expect(progressLabel(s, en)).toBe(en.steamCart);
  expect(nextStep(s)).toEqual(s);
});

test('an empty handoff starts at the Steam cart', () => {
  const s = startHandoff([]);
  expect(s).toEqual({ appids: [], index: 0, phase: 'cart' });
  expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/cart/');
});

test('parseAppids keeps numeric ids once, in order', () => {
  expect(parseAppids('10,abc,20,10, 30 ,-1,0,1.5')).toEqual([10, 20, 30]);
  expect(parseAppids(['20', '10,20'])).toEqual([20, 10]);
  expect(parseAppids(undefined)).toEqual([]);
  expect(parseAppids('')).toEqual([]);
});

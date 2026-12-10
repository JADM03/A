import { steamGuided } from '../src/store/storeCartProvider';

test('the Steam provider is guided and builds store URLs', () => {
  expect(steamGuided.name).toBe('Steam');
  expect(steamGuided.mode).toBe('guided');
  expect(steamGuided.gamePageUrl(730)).toBe('https://store.steampowered.com/app/730/');
  expect(steamGuided.cartUrl()).toBe('https://store.steampowered.com/cart/');
});

test('only Steam https hosts are allowed inside the in-app browser', () => {
  expect(steamGuided.isAllowedUrl('https://store.steampowered.com/app/1/')).toBe(true);
  expect(steamGuided.isAllowedUrl('https://login.steampowered.com/')).toBe(true);
  expect(steamGuided.isAllowedUrl('https://steamcommunity.com/login')).toBe(true);
  expect(steamGuided.isAllowedUrl('https://shared.fastly.steamstatic.com/x.png')).toBe(true);
  expect(steamGuided.isAllowedUrl('http://store.steampowered.com/')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://evil.com/?store.steampowered.com')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://store.steampowered.com.evil.com/')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://evilsteampowered.com/')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://user@evil.com/store.steampowered.com')).toBe(false);
  expect(steamGuided.isAllowedUrl('javascript:alert(1)')).toBe(false);
  expect(steamGuided.isAllowedUrl('not a url')).toBe(false);
});

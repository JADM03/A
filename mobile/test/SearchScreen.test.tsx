import { act, fireEvent, screen } from 'expo-router/testing-library';
import type { CatalogGame } from '@shared/catalog';
import { en as copy } from '../src/i18n/strings';
import { game } from './helpers';
import { renderApp } from './routerHarness';

const games: CatalogGame[] = [
  game({ appid: 10, name: 'Zelda Quest', genres: ['Role Playing'], isFree: true }),
  game({ appid: 11, name: 'Quest Zero', genres: ['Action'], isFree: true }),
];

async function openSearch() {
  const app = await renderApp('/search', { games });
  const input = await screen.findByPlaceholderText(copy.searchPlaceholder);
  return { app, input };
}

test('autofocuses the input and lists every category when blank', async () => {
  const { input } = await openSearch();
  expect(input.props.autoFocus).toBe(true);
  expect(screen.getByText(copy.categoriesTitle)).toBeTruthy();
  expect(screen.getByText(copy.chips.sale)).toBeTruthy();
  expect(screen.getByText('Action')).toBeTruthy();
  expect(screen.queryByText('Zelda Quest')).toBeNull();
});

test('tapping a category opens /category/<key>', async () => {
  await openSearch();
  await fireEvent.press(screen.getByRole('button', { name: copy.chips.new }));
  expect(screen).toHavePathname('/category/new');
});

test('a genre with spaces opens its category and keeps the name', async () => {
  await openSearch();
  await fireEvent.press(screen.getByRole('button', { name: 'Role Playing' }));
  expect(screen).toHavePathname('/category/genre:Role Playing');
  expect(await screen.findByText('Role Playing')).toBeTruthy();
});

test('typing finds games and categories, and tapping a game opens /game/<appid>', async () => {
  const { input } = await openSearch();
  await fireEvent.changeText(input, 'QUEST');
  expect(screen.getByRole('button', { name: 'Zelda Quest' })).toBeTruthy();
  expect(screen.queryByText(copy.categoriesTitle)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Quest Zero' }));
  expect(screen).toHavePathname('/game/11');
});

test('shows "No results for …"', async () => {
  const { input } = await openSearch();
  await fireEvent.changeText(input, ' zzz ');
  expect(screen.getByText(copy.noResults('zzz'))).toBeTruthy();
});

test('the back button leaves the search', async () => {
  await openSearch();
  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: copy.back })); });
  expect(screen).toHavePathname('/');
});

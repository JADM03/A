import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithSettings as render } from './helpers';
import { FilterBar } from '../src/components/FilterBar';
import { en as copy } from '../src/i18n/strings';

test('FilterBar calls onSelect with the pressed chip', async () => {
  const onSelect = jest.fn();
  await render(<FilterBar chips={[{ kind: 'all' }, { kind: 'genre', genre: 'RPG' }]} selected={{ kind: 'all' }} onSelect={onSelect} />);
  await fireEvent.press(screen.getByText('RPG'));
  expect(onSelect).toHaveBeenCalledWith({ kind: 'genre', genre: 'RPG' });
});
test('fixed chips use the copy labels and the selected chip is marked', async () => {
  await render(
    <FilterBar
      chips={[{ kind: 'all' }, { kind: 'sale' }, { kind: 'new' }, { kind: 'upcoming' }, { kind: 'genre', genre: 'RPG' }]}
      selected={{ kind: 'genre', genre: 'RPG' }}
      onSelect={jest.fn()}
    />,
  );
  for (const label of Object.values(copy.chips)) expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'RPG', selected: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: copy.chips.all, selected: false })).toBeTruthy();
});

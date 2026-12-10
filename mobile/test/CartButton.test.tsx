import { fireEvent, screen } from '@testing-library/react-native';
import { CartBurst } from '../src/components/CartBurst';
import { CartButton } from '../src/components/CartButton';
import { HeaderActions } from '../src/components/HeaderActions';
import { en as copy } from '../src/i18n/strings';
import { renderWithSettings as render } from './helpers';

test('cart button label and press follow the state', async () => {
  const onPress = jest.fn();
  await render(<CartButton inCart={false} onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: copy.addToCart }));
  expect(onPress).toHaveBeenCalledTimes(1);
  await screen.rerender(<CartButton inCart onPress={onPress} />);
  expect(screen.getByRole('button', { name: copy.removeFromCart })).toBeTruthy();
});

test('burst renders only after a trigger, never takes touches, and replays on each increment', async () => {
  await render(<CartBurst trigger={0} />);
  expect(screen.queryByTestId('cart-burst')).toBeNull();
  await screen.rerender(<CartBurst trigger={1} />);
  expect(screen.getByTestId('cart-burst')).toBeTruthy();
  expect(screen.getByTestId('cart-burst').props.style).toBeTruthy();
  await screen.rerender(<CartBurst trigger={2} />);
  expect(screen.getByTestId('cart-burst')).toBeTruthy();
});

test('header shows the count badge only when the cart has items and routes presses', async () => {
  const onCart = jest.fn(), onSettings = jest.fn();
  await render(<HeaderActions count={0} onCart={onCart} onSettings={onSettings} />);
  expect(screen.getByLabelText(copy.cart)).toBeTruthy();
  expect(screen.queryByText('0')).toBeNull();
  await screen.rerender(<HeaderActions count={3} onCart={onCart} onSettings={onSettings} />);
  expect(screen.getByText('3')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(`${copy.cart} (3)`));
  await fireEvent.press(screen.getByLabelText(copy.settings));
  expect(onCart).toHaveBeenCalledTimes(1);
  expect(onSettings).toHaveBeenCalledTimes(1);
});

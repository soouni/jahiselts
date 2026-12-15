import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhoneMapTools } from '../../src/ui/PhoneMapTools';

afterEach(cleanup);

it('offers a direct click for all four tools and announces when wind is on', () => {
  const handlers = { onSearch: vi.fn(), onWeather: vi.fn(), onWind: vi.fn(), onMeasure: vi.fn() };
  const { rerender } = render(<PhoneMapTools {...handlers} wind={false} />);
  const rail = within(screen.getByRole('navigation', { name: 'Kaardi tööriistad' }));
  const names = ['Otsi', 'Ilm', 'Tuul', 'Mõõda'];
  expect(rail.getAllByRole('button').map(button => button.textContent)).toEqual(names);
  names.forEach((name, i) => {
    fireEvent.click(rail.getByRole('button', { name }));
    expect(Object.values(handlers)[i]).toHaveBeenCalledTimes(1);
  });
  expect(rail.getByRole('button', { name: 'Tuul', pressed: false })).toBeTruthy();
  rerender(<PhoneMapTools {...handlers} wind />);
  expect(rail.getByRole('button', { name: 'Tuul', pressed: true })).toBeTruthy();
});

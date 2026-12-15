import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { MapWeatherCard } from '../../src/ui/MapWeatherCard';
import { PhoneMapTools } from '../../src/ui/PhoneMapTools';

vi.mock('../../src/WeatherPanel', () => ({ WeatherPanel: () => <p>Näidisprognoos</p> }));
afterEach(cleanup);

it('offers a direct click for all four tools and announces when wind is on', () => {
  const handlers = { onSearch: vi.fn(), onWeather: vi.fn(), onWind: vi.fn(), onMeasure: vi.fn() };
  const { rerender } = render(<PhoneMapTools {...handlers} wind={false} weatherOpen={false} />);
  const rail = within(screen.getByRole('navigation', { name: 'Kaardi tööriistad' }));
  const names = ['Otsi', 'Ilm', 'Tuul', 'Mõõda'];
  expect(rail.getAllByRole('button').map(button => button.textContent)).toEqual(names);
  names.forEach((name, i) => {
    fireEvent.click(rail.getByRole('button', { name }));
    expect(Object.values(handlers)[i]).toHaveBeenCalledTimes(1);
  });
  expect(rail.getByRole('button', { name: 'Tuul', pressed: false })).toBeTruthy();
  rerender(<PhoneMapTools {...handlers} wind weatherOpen={false} />);
  expect(rail.getByRole('button', { name: 'Tuul', pressed: true })).toBeTruthy();
});

it('keeps the weather toggle reachable and closes the card with either the toggle or X', () => {
  function Example() {
    const [open, setOpen] = useState(false);
    return <>
      <PhoneMapTools wind={false} weatherOpen={open} onWeather={() => setOpen(v => !v)}
        onWind={() => {}} onSearch={() => {}} onMeasure={() => {}} />
      {open && <MapWeatherCard onClose={() => setOpen(false)} />}
    </>;
  }
  render(<Example />);
  const button = screen.getByRole('button', { name: 'Ilm', expanded: false });
  fireEvent.click(button);
  expect(screen.getByRole('region', { name: 'Ilmateade' })).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Ilm', expanded: true })).toBe(button);
  fireEvent.click(button);
  expect(screen.queryByRole('region', { name: 'Ilmateade' })).toBeNull();
  fireEvent.click(button);
  fireEvent.click(screen.getByRole('button', { name: 'Sulge ilmateade' }));
  expect(screen.queryByRole('region', { name: 'Ilmateade' })).toBeNull();
});

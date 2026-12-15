import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Feature from 'ol/Feature';
import type Map from 'ol/Map';
import type Draw from 'ol/interaction/Draw';
import LineString from 'ol/geom/LineString';
import { MeasureTool } from '../../src/MeasureTool';

function setup(narrow: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: narrow })));
  const map = {
    getInteractions: () => ({ getArray: () => [] }),
    getViewport: () => document.createElement('div'),
    addLayer: vi.fn(),
    addInteraction: vi.fn(),
    removeLayer: vi.fn(),
    removeInteraction: vi.fn(),
  };
  render(<MeasureTool map={map as unknown as Map} onClose={vi.fn()} />);
  return map;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('starts slim on a phone and keeps the open drawing when expanding options', () => {
  const map = setup(true);
  const panel = screen.getByRole('region', { name: 'Kaardil mõõtmine' });
  expect(panel.classList.contains('is-collapsed')).toBe(true);
  expect(screen.queryByRole('button', { name: 'Pindala' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Lõpeta' })).toBeTruthy();
  const draw = map.addInteraction.mock.calls[0][0] as Draw;
  const feature = new Feature(new LineString([[0, 0], [100, 0], [200, 0]]));
  fireEvent.click(screen.getByRole('button', { name: 'Valikud – ava mõõtmispaneel' }));
  expect(screen.getByRole('button', { name: 'Pindala' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Ring' })).toBeTruthy();
  act(() => { draw.dispatchEvent({ type: 'drawstart', feature } as never); });
  fireEvent.click(screen.getByRole('button', { name: 'Vähenda mõõtmispaneeli, mõõtmine jätkub' }));
  expect(panel.classList.contains('is-collapsed')).toBe(true);
  expect(screen.getByRole('status').textContent).not.toBe('0 m');
  expect(map.addInteraction).toHaveBeenCalledTimes(1);
  expect(map.removeInteraction).not.toHaveBeenCalled();
});

it('keeps the full measurement controls by default on a wide screen', () => {
  setup(false);
  expect(screen.getByRole('button', { name: 'Pindala' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Valikud – ava mõõtmispaneel' })).toBeNull();
});

import type { MouseEventHandler } from 'react';
import { CloudSun, Ruler, Search, Wind } from 'lucide-react';

type Props = {
  wind: boolean;
  weatherOpen: boolean;
  onSearch: () => void;
  onWeather: MouseEventHandler<HTMLButtonElement>;
  onWind: () => void;
  onMeasure: () => void;
};

export function PhoneMapTools({ wind, weatherOpen, onSearch, onWeather, onWind, onMeasure }: Props) {
  return <nav className="phone-map-tools" aria-label="Kaardi tööriistad">
    <button type="button" onClick={onSearch}><Search size={18} aria-hidden="true" /><span>Otsi</span></button>
    <button type="button" onClick={onWeather} aria-expanded={weatherOpen} aria-controls={weatherOpen ? 'map-weather-card' : undefined}><CloudSun size={18} aria-hidden="true" /><span>Ilm</span></button>
    <button type="button" onClick={onWind} aria-pressed={wind}><Wind size={18} aria-hidden="true" /><span>Tuul</span></button>
    <button type="button" onClick={onMeasure}><Ruler size={18} aria-hidden="true" /><span>Mõõda</span></button>
  </nav>;
}

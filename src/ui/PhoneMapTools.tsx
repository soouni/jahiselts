import { CloudSun, Ruler, Search, Wind } from 'lucide-react';

type Props = {
  wind: boolean;
  onSearch: () => void;
  onWeather: () => void;
  onWind: () => void;
  onMeasure: () => void;
};

export function PhoneMapTools({ wind, onSearch, onWeather, onWind, onMeasure }: Props) {
  return <nav className="phone-map-tools" aria-label="Kaardi tööriistad">
    <button type="button" onClick={onSearch}><Search size={18} aria-hidden="true" /><span>Otsi</span></button>
    <button type="button" onClick={onWeather}><CloudSun size={18} aria-hidden="true" /><span>Ilm</span></button>
    <button type="button" onClick={onWind} aria-pressed={wind}><Wind size={18} aria-hidden="true" /><span>Tuul</span></button>
    <button type="button" onClick={onMeasure}><Ruler size={18} aria-hidden="true" /><span>Mõõda</span></button>
  </nav>;
}

import { X } from 'lucide-react';
import { WeatherPanel } from '../WeatherPanel';

export function MapWeatherCard({ onClose }: { onClose: () => void }) {
  return <section id="map-weather-card" className="map-weather-card" aria-labelledby="map-weather-title"
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }}>
    <header>
      <h2 id="map-weather-title">Ilmateade</h2>
      <button type="button" aria-label="Sulge ilmateade" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </header>
    <WeatherPanel />
  </section>;
}

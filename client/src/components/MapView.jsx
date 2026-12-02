import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet's default marker icons under Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function FitBounds({ stops }) {
  const map = useMap();
  useEffect(() => {
    if (stops && stops.length > 1) {
      map.fitBounds(stops.map((s) => [s.lat, s.lng]), { padding: [30, 30] });
    } else if (stops && stops.length === 1) {
      map.setView([stops[0].lat, stops[0].lng], 9);
    }
  }, [stops, map]);
  return null;
}

export default function MapView({ center, stops }) {
  const pts = stops && stops.length ? stops : (center ? [{ name: 'Destination', lat: center.lat, lng: center.lng }] : []);
  if (!pts.length) return <div className="grid h-64 place-items-center rounded-2xl bg-brand-100 text-sm text-slate-500">Map unavailable for this trip.</div>;
  const first = pts[0];
  return (
    <MapContainer center={[first.lat, first.lng]} zoom={8} scrollWheelZoom={false} className="h-72 w-full sm:h-80" style={{ zIndex: 0 }}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {pts.length > 1 && <Polyline positions={pts.map((p) => [p.lat, p.lng])} color="#047857" weight={3} dashArray="6 6" />}
      {pts.map((p, i) => (
        <Marker key={i} position={[p.lat, p.lng]}>
          <Popup><b>{i + 1}. {p.name}</b></Popup>
        </Marker>
      ))}
      <FitBounds stops={pts} />
    </MapContainer>
  );
}

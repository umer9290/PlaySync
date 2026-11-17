import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// the default pin picture breaks with Vite, so we point it to the files ourselves
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const KARACHI = [24.8607, 67.0011];

// map where the owner clicks to place a pin
// latitude and longitude are strings ('' means no pin yet)
function MapPicker({ latitude, longitude, address, onChange }) {
  const mapDiv = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [message, setMessage] = useState('');
  const [searching, setSearching] = useState(false);

  function sendPosition(lat, lng) {
    onChange(lat.toFixed(6), lng.toFixed(6));
  }

  function placeMarker(lat, lng) {
    const map = mapRef.current;
    if (!map) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        sendPosition(p.lat, p.lng);
      });
      markerRef.current = marker;
    }
    sendPosition(lat, lng);
  }

  // create the map once, when the component first shows up
  useEffect(() => {
    const hasPin = latitude !== '' && longitude !== '';
    const start = hasPin ? [Number(latitude), Number(longitude)] : KARACHI;

    const map = L.map(mapDiv.current).setView(start, hasPin ? 15 : 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e) => {
      placeMarker(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;

    // edit mode: show the saved pin
    if (hasPin) {
      const marker = L.marker(start, { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        sendPosition(p.lat, p.lng);
      });
      markerRef.current = marker;
    }

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleRemovePin() {
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    setMessage('');
    onChange('', '');
  }

  // looks up the typed address and moves the pin there
  async function handleFind() {
    if (!address.trim()) {
      setMessage('Type the address above first');
      return;
    }
    setSearching(true);
    setMessage('');
    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
        encodeURIComponent(address);
      const res = await fetch(url);
      const results = await res.json();

      if (results.length === 0) {
        setMessage('Address not found. Click on the map to place the pin yourself');
      } else {
        const lat = Number(results[0].lat);
        const lon = Number(results[0].lon);
        mapRef.current.setView([lat, lon], 16);
        placeMarker(lat, lon);
      }
    } catch (err) {
      setMessage('Could not search the address right now. Click on the map instead');
    } finally {
      setSearching(false);
    }
  }

  const hasPin = latitude !== '' && longitude !== '';

  return (
    <div className="mb-4">
      <div ref={mapDiv} className="relative z-0 w-full rounded border border-gray-300" style={{ height: '300px' }} />

      <div className="flex flex-wrap items-center gap-3 mt-2">
        <button
          type="button"
          onClick={handleFind}
          disabled={searching}
          className="text-sm bg-gray-200 px-3 py-1 rounded hover:bg-gray-300 disabled:opacity-50"
        >
          {searching ? 'Searching...' : 'Find address on map'}
        </button>
        {hasPin && (
          <button
            type="button"
            onClick={handleRemovePin}
            className="text-sm text-red-600 font-medium"
          >
            Remove pin
          </button>
        )}
        <span className="text-sm text-gray-600">
          {hasPin ? 'Pin placed. Drag it to fine tune.' : 'No pin yet. Click on the map to place one.'}
        </span>
      </div>
      {message && <p className="text-sm text-red-600 mt-1">{message}</p>}
    </div>
  );
}

export default MapPicker;
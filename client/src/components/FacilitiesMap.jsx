import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const KARACHI = [24.8607, 67.0011];

// map with one pin for each search result that has a location
function FacilitiesMap({ facilities, userLocation, onOpen }) {
  const mapDiv = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  // create the map once
  useEffect(() => {
    const map = L.map(mapDiv.current).setView(KARACHI, 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // draw the pins again every time the results change
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const points = [];

    facilities.forEach((f) => {
      if (f.latitude === null || f.longitude === null) return;

      // the popup is built with textContent so a facility name can never inject html
      const box = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = f.name;
      const price = document.createElement('div');
      price.textContent = 'PKR ' + f.price_per_slot.toLocaleString() + ' per slot';
      const button = document.createElement('button');
      button.textContent = 'View details and slots';
      button.style.color = '#15803d';
      button.style.fontWeight = '600';
      button.style.cursor = 'pointer';
      button.onclick = () => onOpen(f.id);
      box.append(title, price, button);

      L.marker([f.latitude, f.longitude]).bindPopup(box).addTo(layer);
      points.push([f.latitude, f.longitude]);
    });

    // the player's own position, if they shared it
    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: '#2563eb',
        fillColor: '#2563eb',
        fillOpacity: 0.8,
      })
        .bindTooltip('You are here')
        .addTo(layer);
      points.push([userLocation.lat, userLocation.lng]);
    }

    if (points.length > 0) {
      map.fitBounds(points, { padding: [30, 30], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facilities, userLocation]);

  const pinCount = facilities.filter((f) => f.latitude !== null && f.longitude !== null).length;

  return (
    <div className="mb-6">
      <div
        ref={mapDiv}
        className="relative z-0 w-full rounded border border-gray-300"
        style={{ height: '350px' }}
      />
      <p className="text-xs text-gray-500 mt-1">
        {pinCount === 0
          ? 'None of these facilities has a map location yet.'
          : pinCount + ' of ' + facilities.length + ' facilities have a map location.'}
      </p>
    </div>
  );
}

export default FacilitiesMap;
import L from 'leaflet';

// green pin drawn with svg, so no image files are needed
const pinSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">
    <path d="M16 0C7.2 0 0 7.2 0 16c0 11.5 16 26 16 26s16-14.5 16-26C32 7.2 24.8 0 16 0z" fill="#16a34a" stroke="#14532d" stroke-width="2"/>
    <circle cx="16" cy="16" r="6" fill="#ffffff"/>
  </svg>
`;

export const greenIcon = L.divIcon({
  html: pinSvg,
  className: '',
  iconSize: [32, 42],
  iconAnchor: [16, 42],
  popupAnchor: [0, -38],
  tooltipAnchor: [16, -24],
});
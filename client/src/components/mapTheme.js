import L from 'leaflet';

// dark map: free OpenStreetMap tiles (no key needed), darkened with a CSS filter (see .dark-tiles in index.css)
export function addDarkTiles(map) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'dark-tiles',
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
}

// red pin drawn with svg, so no image files are needed
const pinSvg = `
  <div class="ps-pin" style="position:relative;width:34px;height:44px">
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44" style="filter:drop-shadow(0 0 8px rgba(255,51,71,.65))">
      <defs>
        <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff4a5c"/>
          <stop offset="1" stop-color="#b80f1f"/>
        </linearGradient>
      </defs>
      <path d="M17 1C8.2 1 1 8.2 1 17c0 11.5 16 26 16 26s16-14.5 16-26C33 8.2 25.8 1 17 1z" fill="url(#pg)" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/>
      <circle cx="17" cy="17" r="6" fill="#0b0b0e"/>
      <circle cx="17" cy="17" r="2.6" fill="#fff"/>
    </svg>
  </div>
`;

export const redIcon = L.divIcon({
  html: pinSvg,
  className: '',
  iconSize: [34, 44],
  iconAnchor: [17, 43],
  popupAnchor: [0, -38],
  tooltipAnchor: [17, -24],
});

// moving around the map: drag with the mouse, swipe sideways on a touchpad,
// use the arrow pad (bottom left) or the keyboard arrows. Zoom with + / -, ctrl + scroll or pinch.
export function enableMapGestures(map) {
  map.scrollWheelZoom.disable();
  const el = map.getContainer();
  let lastZoom = 0;

  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        // pinch on a touchpad also arrives as ctrl + wheel
        e.preventDefault();
        const now = Date.now();
        if (now - lastZoom < 150) return;
        lastZoom = now;
        map.setZoomAround(map.mouseEventToContainerPoint(e), map.getZoom() + (e.deltaY < 0 ? 1 : -1));
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        // a sideways swipe moves the map left and right
        e.preventDefault();
        map.panBy([e.deltaX || e.deltaY, 0], { animate: false });
      }
    },
    { passive: false }
  );

  const pad = L.control({ position: 'bottomleft' });
  pad.onAdd = () => {
    const box = L.DomUtil.create('div', 'ps-pad');
    const buttons = [
      ['up', '▲', 0, -140, 'Move up'],
      ['left', '◀', -140, 0, 'Move left'],
      ['right', '▶', 140, 0, 'Move right'],
      ['down', '▼', 0, 140, 'Move down'],
    ];
    buttons.forEach(([cls, label, dx, dy, title]) => {
      const b = L.DomUtil.create('button', 'ps-pad-' + cls, box);
      b.type = 'button';
      b.textContent = label;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.onclick = () => map.panBy([dx, dy]);
    });
    L.DomEvent.disableClickPropagation(box);
    return box;
  };
  pad.addTo(map);
}

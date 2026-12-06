import { sportKey } from '../sportsData';

// line icons for the sports, drawn with svg so no image files are needed
function SportIcon({ sport, className = 'w-6 h-6', strokeWidth = 1.7 }) {
  const k = sportKey(sport);
  let shapes;

  if (k === 'football') {
    shapes = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8.2l3.4 2.5-1.3 4h-4.2l-1.3-4z" />
        <path d="M12 8.2V3.2M15.4 10.7l4.6-1.6M14.1 14.7l2.9 4M9.9 14.7l-2.9 4M8.6 10.7L4 9.1" />
      </>
    );
  } else if (k === 'futsal') {
    shapes = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3.5 9.5c5 1.6 12 1.6 17 0M3.5 14.5c5-1.6 12-1.6 17 0M12 3v18" />
      </>
    );
  } else if (k === 'cricket') {
    shapes = (
      <>
        <path d="M14.5 3.5l6 6-9.5 9.5-6-6z" />
        <path d="M5 13l-2.5 6.5L9 17" />
        <circle cx="18.5" cy="19" r="1.6" />
      </>
    );
  } else if (k === 'badminton') {
    shapes = (
      <>
        <path d="M9.5 13.5L4 19.5" />
        <path d="M8 15l-2-2M10.5 12.5l-2-2" />
        <path d="M10 12l5-9 6 6-9 5z" />
        <path d="M13 8l3 3" />
      </>
    );
  } else if (k === 'tennis') {
    shapes = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M4.2 6.5c3.4 2.2 3.4 8.8 0 11M19.8 6.5c-3.4 2.2-3.4 8.8 0 11" />
      </>
    );
  } else if (k === 'padel') {
    shapes = (
      <>
        <rect x="5" y="2.5" width="11" height="13" rx="5" />
        <path d="M10.5 15.5v5.5" />
        <circle cx="9" cy="7" r=".6" />
        <circle cx="12" cy="7" r=".6" />
        <circle cx="10.5" cy="10" r=".6" />
        <circle cx="18.5" cy="18.5" r="2.2" />
      </>
    );
  } else if (k === 'basketball') {
    shapes = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3v18M5.4 5.4c3.3 3.3 3.3 9.9 0 13.2M18.6 5.4c-3.3 3.3-3.3 9.9 0 13.2" />
      </>
    );
  } else if (k === 'table tennis') {
    shapes = (
      <>
        <circle cx="10" cy="9.5" r="6.5" />
        <path d="M14.8 14.2l5 5.3" />
        <circle cx="19" cy="5" r="1.8" />
      </>
    );
  } else if (k === 'squash') {
    shapes = (
      <>
        <ellipse cx="9.5" cy="8.5" rx="5.5" ry="6.5" transform="rotate(-35 9.5 8.5)" />
        <path d="M13.5 13.5l7 7" />
        <circle cx="19" cy="6" r="1.7" />
      </>
    );
  } else if (k === 'volleyball') {
    shapes = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3c0 6 3 9 8.5 10M12 3C8 6 6.5 9.5 7 14.5M7 14.5c3.5-.5 8 .5 10.5 4.5M3.2 14c4-1 6 .5 9 2" />
      </>
    );
  } else {
    // a trophy for any sport we do not know
    shapes = (
      <>
        <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
        <path d="M8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v4M8.5 20h7M10 17h4" />
      </>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {shapes}
    </svg>
  );
}

export default SportIcon;

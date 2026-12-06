import { useId } from 'react';
import { SPORT_TINTS, sportKey } from '../sportsData';
import SportIcon from './SportIcon';

const LINE = 'rgba(255,255,255,0.72)';
const RED = '#ff3347';

// top-down drawing of the court or pitch for each sport
function Court({ k }) {
  const p = { fill: 'none', stroke: LINE, strokeWidth: 2.2, strokeLinejoin: 'round' };
  switch (k) {
    case 'football':
      return (
        <g {...p}>
          <rect x="40" y="30" width="320" height="190" />
          <path d="M200 30v190" />
          <circle cx="200" cy="125" r="34" />
          <rect x="40" y="82" width="58" height="86" />
          <rect x="302" y="82" width="58" height="86" />
          <rect x="40" y="105" width="22" height="40" />
          <rect x="338" y="105" width="22" height="40" />
          <circle cx="200" cy="125" r="3" fill={LINE} />
        </g>
      );
    case 'futsal':
      return (
        <g {...p}>
          <rect x="60" y="40" width="280" height="170" />
          <path d="M200 40v170" />
          <circle cx="200" cy="125" r="26" />
          <path d="M60 85a40 40 0 0 1 40 40a40 40 0 0 1-40 40M340 85a40 40 0 0 0-40 40a40 40 0 0 0 40 40" />
        </g>
      );
    case 'cricket':
      return (
        <g {...p}>
          <ellipse cx="200" cy="125" rx="172" ry="104" strokeDasharray="6 7" />
          <ellipse cx="200" cy="125" rx="120" ry="72" strokeOpacity="0.35" />
          <rect x="184" y="58" width="32" height="134" fill="rgba(255,226,170,0.16)" />
          <path d="M178 72h44M178 178h44" />
          <path d="M194 58v-6M200 58v-6M206 58v-6M194 192v6M200 192v6M206 192v6" stroke={RED} />
        </g>
      );
    case 'badminton':
      return (
        <g {...p}>
          <rect x="120" y="26" width="160" height="198" />
          <rect x="135" y="26" width="130" height="198" strokeOpacity="0.55" />
          <path d="M120 125h160" strokeWidth="3.5" stroke={RED} />
          <path d="M120 88h160M120 162h160M200 26v62M200 162v62" />
        </g>
      );
    case 'tennis':
      return (
        <g {...p}>
          <rect x="82" y="40" width="236" height="170" />
          <path d="M82 62h236M82 188h236" strokeOpacity="0.6" />
          <path d="M200 40v170" strokeWidth="3.5" stroke={RED} />
          <path d="M140 62v126M260 62v126M140 125h120" />
        </g>
      );
    case 'padel':
      return (
        <g {...p}>
          <rect x="112" y="28" width="176" height="194" strokeWidth="4" stroke="rgba(150,220,235,0.7)" />
          <path d="M112 125h176" strokeWidth="3.5" stroke={RED} />
          <path d="M112 72h176M112 178h176M200 72v106" />
        </g>
      );
    case 'basketball':
      return (
        <g {...p}>
          <rect x="50" y="38" width="300" height="174" />
          <path d="M200 38v174" />
          <circle cx="200" cy="125" r="26" />
          <rect x="50" y="94" width="64" height="62" />
          <rect x="286" y="94" width="64" height="62" />
          <path d="M50 62h42a74 74 0 0 1 0 126H50M350 62h-42a74 74 0 0 0 0 126h42" />
          <circle cx="114" cy="125" r="18" />
          <circle cx="286" cy="125" r="18" />
        </g>
      );
    case 'table tennis':
      return (
        <g {...p}>
          <rect x="84" y="58" width="232" height="136" rx="4" fill="rgba(30,60,130,0.35)" />
          <path d="M84 125h232" strokeOpacity="0.8" />
          <path d="M200 50v152" strokeWidth="4" stroke={RED} />
          <path d="M200 50v152" strokeWidth="1" stroke="#fff" strokeDasharray="2 3" />
          <path d="M84 58v136M316 58v136" strokeOpacity="0.5" />
        </g>
      );
    case 'squash':
      return (
        <g {...p}>
          <rect x="112" y="32" width="176" height="188" />
          <path d="M112 128h176M200 128v92" />
          <rect x="112" y="128" width="44" height="44" />
          <rect x="244" y="128" width="44" height="44" />
          <path d="M112 62h176" stroke={RED} />
        </g>
      );
    case 'volleyball':
      return (
        <g {...p}>
          <rect x="66" y="42" width="268" height="166" />
          <path d="M200 30v190" strokeWidth="4" stroke={RED} />
          <path d="M150 42v166M250 42v166" />
        </g>
      );
    default:
      return (
        <g {...p}>
          <rect x="60" y="40" width="280" height="170" rx="10" />
          <circle cx="200" cy="125" r="34" />
          <path d="M200 40v170" />
        </g>
      );
  }
}

// a drawn picture used wherever a facility has no photo (and as a hero banner)
function FacilityArt({ sports = [], seed = 0, className = '', showIcon = true }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const list = Array.isArray(sports) ? sports : [sports];
  const known = list.find((s) => SPORT_TINTS[sportKey(s)]);
  const k = sportKey(known || list[0]);
  const tint = SPORT_TINTS[k] || ['#1c1c22', '#0b0b0e'];
  const shift = Math.abs(Number(seed) || 0) % 3;
  const lightX = [90, 200, 310][shift];

  return (
    <svg
      viewBox="0 0 400 250"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role="img"
      aria-label={known ? known + ' facility' : 'sports facility'}
    >
      <defs>
        <linearGradient id={'bg' + uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tint[0]} />
          <stop offset="1" stopColor={tint[1]} />
        </linearGradient>
        <radialGradient id={'glow' + uid} cx={lightX / 400} cy="0" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={'red' + uid} cx="0.5" cy="1.1" r="0.8">
          <stop offset="0" stopColor="#e11d2e" stopOpacity="0.45" />
          <stop offset="1" stopColor="#e11d2e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={'vig' + uid} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.7" />
        </radialGradient>
      </defs>
      <rect width="400" height="250" fill={'url(#bg' + uid + ')'} />
      <rect width="400" height="250" fill={'url(#red' + uid + ')'} />
      <g opacity="0.95">
        <Court k={k} />
      </g>
      <rect width="400" height="250" fill={'url(#glow' + uid + ')'} />
      <rect width="400" height="250" fill={'url(#vig' + uid + ')'} />
      {showIcon && (
        <foreignObject x="330" y="12" width="56" height="56">
          <div
            xmlns="http://www.w3.org/1999/xhtml"
            style={{
              width: 56,
              height: 56,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(255,255,255,0.9)',
              background: 'rgba(0,0,0,0.35)',
              borderRadius: 16,
              border: '1px solid rgba(255,255,255,0.18)',
            }}
          >
            <SportIcon sport={known || list[0]} className="w-7 h-7" />
          </div>
        </foreignObject>
      )}
    </svg>
  );
}

export default FacilityArt;

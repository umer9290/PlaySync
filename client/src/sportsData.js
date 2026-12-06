// small helpers about the sports list (colours for the drawn facility pictures)
export const SPORT_TINTS = {
  football: ['#0d2a1a', '#06140c'],
  futsal: ['#2a1210', '#12090a'],
  cricket: ['#2b2410', '#120f07'],
  badminton: ['#0f1f33', '#080e18'],
  tennis: ['#26280c', '#101106'],
  padel: ['#0d2a2c', '#07141a'],
  basketball: ['#33180a', '#150b06'],
  'table tennis': ['#1c1233', '#0c0816'],
  squash: ['#331217', '#14090b'],
  volleyball: ['#33290d', '#151007'],
};

export function sportKey(name) {
  return String(name || '').trim().toLowerCase();
}

export function hasSport(name) {
  return Boolean(SPORT_TINTS[sportKey(name)]);
}

// the first sport we have artwork for, or the first one in the list
export function mainSport(sports) {
  if (!sports || sports.length === 0) return '';
  const known = sports.find((s) => hasSport(s));
  return known || sports[0];
}

export const HOME_SPORTS = [
  'Football',
  'Futsal',
  'Cricket',
  'Badminton',
  'Tennis',
  'Padel',
  'Basketball',
  'Table Tennis',
  'Squash',
  'Volleyball',
];

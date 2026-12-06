import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

function dayLabel(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function FindGames() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [sport, setSport] = useState('');
  const [radius, setRadius] = useState('10');
  const [location, setLocation] = useState(null); // { lat, lng } once the player shares it
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');

  const [sportOptions, setSportOptions] = useState([]);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);

  // login expired -> back to login, otherwise show the message
  function handleError(err) {
    if (err.status === 401) {
      logout();
      navigate('/login');
      return;
    }
    setError(err.message);
  }

  // loc is passed in because the location state is not updated yet right after we set it
  async function runSearch(loc) {
    setLoading(true);

    const params = new URLSearchParams();
    if (sport) params.append('sport', sport);
    if (loc) {
      params.append('lat', loc.lat);
      params.append('lng', loc.lng);
      if (radius !== '') params.append('radius_km', radius);
    }

    try {
      const data = await apiRequest('/api/matches?' + params.toString());
      setGames(data.matches);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    apiRequest('/api/search/sports')
      .then((data) => setSportOptions(data.sports))
      .catch(handleError);
    runSearch(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    runSearch(location);
  }

  function handleUseLocation() {
    setLocationNotice('');
    if (!navigator.geolocation) {
      setLocationNotice('Your browser cannot share its location');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLocation(coords);
        setLocating(false);
        runSearch(coords);
      },
      () => {
        setLocating(false);
        setLocationNotice('Could not get your location. Allow location access in the browser and try again');
      }
    );
  }

  function handleClearLocation() {
    setLocation(null);
    setLocationNotice('');
    runSearch(null);
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function handleJoin(game) {
    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      const data = await apiRequest('/api/matches/' + game.id + '/join', 'POST');
      setMessage(
        data.full
          ? 'You joined the game. It is full now, everyone is in!'
          : 'You joined the game. The host will contact you.'
      );
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
      runSearch(location);
    }
  }

  async function handleLeave(game) {
    const ok = window.confirm('Leave this ' + game.sport + ' game at ' + game.facility_name + '?');
    if (!ok) return;

    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      await apiRequest('/api/matches/' + game.id + '/leave', 'POST');
      setMessage('You left the game');
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
      runSearch(location);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/search" className="text-sm text-green-700 font-medium">
              Search facilities
            </Link>
            <Link to="/my-bookings" className="text-sm text-green-700 font-medium">
              My bookings
            </Link>
            <Link to="/my-games" className="text-sm text-green-700 font-medium">
              My games
            </Link>
            <NotificationBell />
            <span className="text-sm text-gray-600">{user.full_name}</span>
            <button
              onClick={handleLogout}
              className="text-sm bg-gray-800 text-white px-3 py-1 rounded"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold mb-4">Find a game to join</h2>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="mb-3">
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              className="w-full sm:w-64 border border-gray-300 rounded px-3 py-2"
            >
              <option value="">All sports</option>
              {sportOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-3">
            {!location ? (
              <button
                type="button"
                onClick={handleUseLocation}
                disabled={locating}
                className="text-sm bg-gray-200 px-3 py-2 rounded hover:bg-gray-300 disabled:opacity-50"
              >
                {locating ? 'Finding you...' : 'Use my location'}
              </button>
            ) : (
              <>
                <span className="text-sm text-green-700 font-medium">Using your location</span>
                <select
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  className="text-sm border border-gray-300 rounded px-2 py-1"
                >
                  <option value="">Any distance</option>
                  <option value="2">Within 2 km</option>
                  <option value="5">Within 5 km</option>
                  <option value="10">Within 10 km</option>
                  <option value="25">Within 25 km</option>
                  <option value="50">Within 50 km</option>
                </select>
                <button
                  type="button"
                  onClick={handleClearLocation}
                  className="text-sm text-red-600 font-medium"
                >
                  Clear location
                </button>
              </>
            )}
          </div>
          {locationNotice && <p className="text-sm text-red-600 mb-3">{locationNotice}</p>}

          <button
            type="submit"
            className="bg-green-600 text-white px-6 py-2 rounded font-medium hover:bg-green-700"
          >
            Search
          </button>
        </form>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {message && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{message}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && games.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">No open games found</p>
            <p className="text-gray-500">
              Try another sport or distance, or post your own game from a paid booking.
            </p>
          </div>
        )}

        <div className="space-y-4">
          {games.map((g) => (
            <div key={g.id} className="bg-white rounded-lg shadow p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold">
                  {g.sport} at {g.facility_name}
                </h3>
                {g.distance_km !== null && (
                  <span className="text-xs font-medium px-2 py-1 rounded bg-blue-100 text-blue-800">
                    {g.distance_km} km away
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600">{g.address}</p>
              <p className="text-sm text-gray-700 mt-1">
                {dayLabel(g.start_time)}, {timeLabel(g.start_time)} - {timeLabel(g.end_time)}
              </p>
              <p className="text-sm mt-1">
                Hosted by {g.host_name}.{' '}
                <span className="font-medium">
                  {g.spots_left} {g.spots_left === 1 ? 'spot' : 'spots'} left
                </span>{' '}
                of {g.spots_needed}
              </p>
              {g.note && <p className="text-sm text-gray-600 mt-1">"{g.note}"</p>}

              <div className="mt-3">
                {g.joined ? (
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-green-700 font-medium">You are in this game</span>
                    <button
                      onClick={() => handleLeave(g)}
                      disabled={busyId === g.id}
                      className="text-sm text-red-700 font-medium disabled:opacity-50"
                    >
                      Leave game
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleJoin(g)}
                    disabled={busyId === g.id}
                    className="bg-green-600 text-white text-sm px-4 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {busyId === g.id ? 'Joining...' : 'Join game'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default FindGames;
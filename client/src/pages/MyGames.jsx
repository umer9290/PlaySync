import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

const statusStyles = {
  open: 'bg-green-100 text-green-800',
  full: 'bg-blue-100 text-blue-800',
  cancelled: 'bg-gray-200 text-gray-700',
};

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

function MyGames() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [hosted, setHosted] = useState([]);
  const [joined, setJoined] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);

  function handleError(err) {
    // login has expired, so go back to the login page
    if (err.status === 401) {
      logout();
      navigate('/login');
    } else {
      setError(err.message);
    }
  }

  function loadGames() {
    return apiRequest('/api/matches/mine')
      .then((data) => {
        setHosted(data.hosted);
        setJoined(data.joined);
      })
      .catch(handleError);
  }

  useEffect(() => {
    loadGames().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function handleCancel(game) {
    const ok = window.confirm('Cancel your ' + game.sport + ' game at ' + game.facility_name + '?');
    if (!ok) return;

    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      await apiRequest('/api/matches/' + game.id + '/cancel', 'PATCH');
      setMessage('Game cancelled. The players who joined were told.');
      await loadGames();
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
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
      await loadGames();
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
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
            <Link to="/games" className="text-sm text-green-700 font-medium">
              Find games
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
        <h2 className="text-2xl font-bold mb-6">My Games</h2>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {message && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{message}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && hosted.length === 0 && joined.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">No games yet</p>
            <p className="text-gray-500 mb-6">
              Join a game, or post one from a paid booking in My Bookings.
            </p>
            <Link
              to="/games"
              className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
            >
              Find games
            </Link>
          </div>
        )}

        {hosted.length > 0 && (
          <>
            <h3 className="text-lg font-bold mb-3">Games I host</h3>
            <div className="space-y-4 mb-8">
              {hosted.map((g) => {
                const upcoming = new Date(g.start_time) > new Date();
                const canCancel = g.status !== 'cancelled' && upcoming;
                return (
                  <div key={g.id} className="bg-white rounded-lg shadow p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold">
                        {g.sport} at {g.facility_name}
                      </h4>
                      <span
                        className={
                          'text-xs font-medium px-2 py-1 rounded capitalize ' +
                          (statusStyles[g.status] || '')
                        }
                      >
                        {g.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 mt-1">
                      {dayLabel(g.start_time)}, {timeLabel(g.start_time)} - {timeLabel(g.end_time)}
                    </p>
                    <p className="text-sm mt-1">
                      {g.members.length} of {g.spots_needed} spots filled
                    </p>
                    {g.note && <p className="text-sm text-gray-600 mt-1">"{g.note}"</p>}

                    {g.members.length > 0 && (
                      <div className="mt-3 border-t border-gray-100 pt-3">
                        <p className="text-sm font-medium mb-1">Players who joined</p>
                        {g.members.map((m) => (
                          <p key={m.player_id} className="text-sm text-gray-700">
                            {m.name} -{' '}
                            {m.phone ? m.phone : <span className="text-gray-500">no phone number</span>}
                          </p>
                        ))}
                      </div>
                    )}

                    {canCancel && (
                      <button
                        onClick={() => handleCancel(g)}
                        disabled={busyId === g.id}
                        className="mt-3 text-sm text-red-700 font-medium disabled:opacity-50"
                      >
                        {busyId === g.id ? 'Cancelling...' : 'Cancel game'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {joined.length > 0 && (
          <>
            <h3 className="text-lg font-bold mb-3">Games I joined</h3>
            <div className="space-y-4">
              {joined.map((g) => {
                const upcoming = new Date(g.start_time) > new Date();
                const canLeave = g.status !== 'cancelled' && upcoming;
                return (
                  <div key={g.id} className="bg-white rounded-lg shadow p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold">
                        {g.sport} at {g.facility_name}
                      </h4>
                      <span
                        className={
                          'text-xs font-medium px-2 py-1 rounded capitalize ' +
                          (statusStyles[g.status] || '')
                        }
                      >
                        {g.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 mt-1">
                      {dayLabel(g.start_time)}, {timeLabel(g.start_time)} - {timeLabel(g.end_time)}
                    </p>
                    <p className="text-sm mt-1">
                      Host: {g.host_name} -{' '}
                      {g.host_phone ? (
                        g.host_phone
                      ) : (
                        <span className="text-gray-500">no phone number</span>
                      )}
                    </p>
                    {g.note && <p className="text-sm text-gray-600 mt-1">"{g.note}"</p>}

                    {canLeave && (
                      <button
                        onClick={() => handleLeave(g)}
                        disabled={busyId === g.id}
                        className="mt-3 text-sm text-red-700 font-medium disabled:opacity-50"
                      >
                        {busyId === g.id ? 'Leaving...' : 'Leave game'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default MyGames;
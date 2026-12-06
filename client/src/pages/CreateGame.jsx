import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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

function CreateGame() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const bookingId = Number(searchParams.get('booking'));

  const [booking, setBooking] = useState(null);
  const [sports, setSports] = useState([]);
  const [sport, setSport] = useState('');
  const [spots, setSpots] = useState('2');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  function handleError(err) {
    // login has expired, so go back to the login page
    if (err.status === 401) {
      logout();
      navigate('/login');
    } else {
      setError(err.message);
    }
  }

  useEffect(() => {
    async function start() {
      try {
        const data = await apiRequest('/api/bookings/mine');
        const found = data.bookings.find((b) => b.id === bookingId);
        const upcoming = found && new Date(found.start_time) > new Date();
        if (!found || found.status !== 'confirmed' || !upcoming) {
          setError('Only a paid booking that has not started yet can have a game');
          return;
        }
        setBooking(found);

        // the sports this facility offers
        const facility = await apiRequest('/api/search/facilities/' + found.facility_id);
        setSports(facility.facility.sports);
        if (facility.facility.sports.length > 0) {
          setSport(facility.facility.sports[0]);
        }
      } catch (err) {
        handleError(err);
      } finally {
        setLoading(false);
      }
    }
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    const spotsNumber = Number(spots);
    if (!sport) {
      setFormError('Choose a sport');
      return;
    }
    if (!Number.isInteger(spotsNumber) || spotsNumber < 1 || spotsNumber > 20) {
      setFormError('Players needed must be a whole number from 1 to 20');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/matches', 'POST', {
        bookingId: bookingId,
        sport: sport,
        spotsNeeded: spotsNumber,
        note: note,
      });
      navigate('/my-games');
    } catch (err) {
      if (err.status === 401) {
        handleError(err);
      } else {
        setFormError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/games" className="text-sm text-green-700 font-medium">
              Find games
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

      <main className="max-w-xl mx-auto px-4 py-8">
        <Link to="/my-bookings" className="text-sm text-green-700 font-medium">
          &larr; Back to my bookings
        </Link>
        <h2 className="text-2xl font-bold mt-4 mb-6">Find players for your game</h2>

        {loading && <p className="text-gray-500">Loading...</p>}

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}

        {booking && (
          <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-4">
            <p className="font-bold">{booking.facility_name}</p>
            <p className="text-sm text-gray-700 mb-4">
              {dayLabel(booking.start_time)}, {timeLabel(booking.start_time)} -{' '}
              {timeLabel(booking.end_time)}
            </p>

            <label className="block text-sm font-medium mb-1">Sport</label>
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
            >
              {sports.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <label className="block text-sm font-medium mb-1">
              How many more players do you need?
            </label>
            <input
              type="number"
              min="1"
              max="20"
              value={spots}
              onChange={(e) => setSpots(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
            />

            <label className="block text-sm font-medium mb-1">Note (optional)</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="For example: friendly game, all levels welcome"
              className="w-full border border-gray-300 rounded px-3 py-2 text-sm mb-4"
            />

            {formError && (
              <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{formError}</div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="bg-green-600 text-white px-6 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
            >
              {saving ? 'Posting...' : 'Post game'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

export default CreateGame;
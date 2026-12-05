import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

const statusStyles = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-200 text-gray-700',
  expired: 'bg-red-100 text-red-800',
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

function MyBookings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  function handleError(err) {
    // login has expired, so go back to the login page
    if (err.status === 401) {
      logout();
      navigate('/login');
    } else {
      setError(err.message);
    }
  }

  function loadBookings() {
    return apiRequest('/api/bookings/mine')
      .then((data) => setBookings(data.bookings))
      .catch(handleError);
  }

  useEffect(() => {
    loadBookings().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function handleCancel(booking) {
    const ok = window.confirm(
      'Cancel your booking at ' + booking.facility_name + ' on ' + dayLabel(booking.start_time) + '?'
    );
    if (!ok) return;

    setError('');
    setMessage('');
    setCancellingId(booking.id);
    try {
      await apiRequest('/api/bookings/' + booking.id + '/cancel', 'PATCH');
      setMessage('Booking cancelled');
      await loadBookings();
    } catch (err) {
      handleError(err);
    } finally {
      setCancellingId(null);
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
        <h2 className="text-2xl font-bold mb-6">My Bookings</h2>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {message && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{message}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && bookings.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">You have no bookings yet</p>
            <p className="text-gray-500 mb-6">Find a facility and book a slot.</p>
            <Link
              to="/search"
              className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
            >
              Search facilities
            </Link>
          </div>
        )}

        <div className="space-y-4">
          {bookings.map((b) => {
            const canCancel =
              (b.status === 'pending' || b.status === 'confirmed') &&
              new Date(b.start_time) > new Date();
            return (
              <div key={b.id} className="bg-white rounded-lg shadow p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold">{b.facility_name}</h3>
                  <span
                    className={
                      'text-xs font-medium px-2 py-1 rounded capitalize ' +
                      (statusStyles[b.status] || '')
                    }
                  >
                    {b.status}
                  </span>
                </div>
                <p className="text-sm text-gray-700 mt-1">
                  {dayLabel(b.start_time)}, {timeLabel(b.start_time)} - {timeLabel(b.end_time)}
                </p>
                <p className="text-sm mt-1">PKR {Number(b.price).toLocaleString()}</p>

                {b.status === 'pending' && (
                  <p className="text-sm text-yellow-800 mt-2">
                    Held for you until {timeLabel(b.expires_at)}. Payment is added in the next step.
                  </p>
                )}

                {canCancel && (
                  <button
                    onClick={() => handleCancel(b)}
                    disabled={cancellingId === b.id}
                    className="mt-3 text-sm text-red-700 font-medium disabled:opacity-50"
                  >
                    {cancellingId === b.id ? 'Cancelling...' : 'Cancel booking'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default MyBookings;
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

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

function OwnerBookings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    apiRequest('/api/bookings/owner')
      .then((data) => setBookings(data.bookings))
      .catch((err) => {
        // login has expired, so go back to the login page
        if (err.status === 401) {
          logout();
          navigate('/login');
        } else {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const shown = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/my-facilities" className="text-sm text-green-700 font-medium">
              My facilities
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
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold">Bookings</h2>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 text-sm bg-white"
          >
            <option value="all">All bookings</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && shown.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">No bookings to show</p>
            <p className="text-gray-500">
              {filter === 'all'
                ? 'Bookings made by players at your facilities will appear here.'
                : 'There are no ' + filter + ' bookings.'}
            </p>
          </div>
        )}

        <div className="space-y-4">
          {shown.map((b) => (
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

              <div className="mt-3 pt-3 border-t border-gray-100 text-sm">
                <p className="font-medium">{b.player_name}</p>
                <p className="text-gray-600">{b.player_email}</p>
                <p className="text-gray-600">
                  {b.player_phone ? b.player_phone : 'No phone number given'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default OwnerBookings;
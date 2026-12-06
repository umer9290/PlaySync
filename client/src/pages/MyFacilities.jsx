import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

const statusStyles = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  blocked: 'bg-gray-200 text-gray-800',
};

function MyFacilities() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/facilities/mine')
      .then((data) => setFacilities(data.facilities))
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

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/owner-bookings" className="text-sm text-green-700 font-medium">
              Bookings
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
          <h2 className="text-2xl font-bold">My Facilities</h2>
          <Link
            to="/facilities/new"
            className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
          >
            Add facility
          </Link>
        </div>

        {error && (
          <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && facilities.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">You have no facilities yet</p>
            <p className="text-gray-500 mb-6">
              Add your first facility so players can find and book it.
            </p>
            <Link
              to="/facilities/new"
              className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
            >
              Add facility
            </Link>
          </div>
        )}

        <div className="space-y-4">
          {facilities.map((f) => (
            <div key={f.id} className="bg-white rounded-lg shadow flex flex-col sm:flex-row overflow-hidden">
              {f.photos.length > 0 && (
                <img
                  src={API_URL + f.photos[0].url}
                  alt={f.name}
                  className="w-full sm:w-48 h-40 object-cover"
                />
              )}
              <div className="p-4 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold">{f.name}</h3>
                  <span
                    className={
                      'text-xs font-medium px-2 py-1 rounded capitalize ' +
                      (statusStyles[f.approval_status] || '')
                    }
                  >
                    {f.approval_status}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{f.address}</p>
                <p className="text-sm mt-1">
                  PKR {f.price_per_slot.toLocaleString()} per slot
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {f.sports.map((s) => (
                    <span key={s} className="text-xs bg-gray-100 px-2 py-1 rounded">
                      {s}
                    </span>
                  ))}
                </div>
                {f.decision_reason && (
                  <p className="text-sm text-red-700 mt-2">Reason: {f.decision_reason}</p>
                )}
                <Link
                  to={'/facilities/' + f.id + '/edit'}
                  className="inline-block mt-3 text-sm text-green-700 font-medium"
                >
                  Edit
                </Link>
                <Link
                  to={'/facilities/' + f.id + '/slots'}
                  className="inline-block mt-3 ml-4 text-sm text-green-700 font-medium"
                >
                  Manage slots
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default MyFacilities;
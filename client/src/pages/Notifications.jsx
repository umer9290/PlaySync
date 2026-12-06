import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';
import { timeAgo } from '../timeAgo';

function Notifications() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // where the back link goes for each kind of user
  let backPath = '/search';
  let backText = 'Back to search';
  if (user.role === 'owner') {
    backPath = '/my-facilities';
    backText = 'Back to my facilities';
  } else if (user.role === 'admin') {
    backPath = '/admin/facilities';
    backText = 'Back to admin';
  }

  function load() {
    return apiRequest('/api/notifications')
      .then((data) => {
        setNotifications(data.notifications);
        setUnread(data.unread);
      })
      .catch((err) => {
        // login has expired, so go back to the login page
        if (err.status === 401) {
          logout();
          navigate('/login');
        } else {
          setError(err.message);
        }
      });
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function openItem(n) {
    if (!n.is_read) {
      try {
        await apiRequest('/api/notifications/' + n.id + '/read', 'PATCH');
      } catch (err) {
        // ignore, it will still show as unread
      }
      window.dispatchEvent(new Event('notifications-changed'));
    }
    if (n.type.startsWith('match_')) {
      navigate('/my-games');
    } else if (n.booking_id && user.role === 'owner') {
      navigate('/owner-bookings');
    } else if (n.booking_id && user.role === 'player') {
      navigate('/my-bookings');
    } else {
      load();
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', 'PATCH');
      window.dispatchEvent(new Event('notifications-changed'));
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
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
        <Link to={backPath} className="text-sm text-green-700 font-medium">
          &larr; {backText}
        </Link>

        <div className="flex items-center justify-between mt-4 mb-6">
          <h2 className="text-2xl font-bold">Notifications</h2>
          {unread > 0 && (
            <button onClick={markAllRead} className="text-sm text-green-700 font-medium">
              Mark all as read
            </button>
          )}
        </div>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && notifications.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">No notifications yet</p>
            <p className="text-gray-500">
              Updates about your bookings and payments will show up here.
            </p>
          </div>
        )}

        <div className="space-y-2">
          {notifications.map((n) => (
            <button
              key={n.id}
              onClick={() => openItem(n)}
              className={
                'block w-full text-left bg-white rounded-lg shadow px-4 py-3 hover:bg-gray-50 ' +
                (n.is_read ? '' : 'border-l-4 border-green-600')
              }
            >
              <p className={'text-sm ' + (n.is_read ? 'text-gray-600' : 'text-gray-900 font-medium')}>
                {n.message}
              </p>
              <p className="text-xs text-gray-500 mt-1">{timeAgo(n.created_at)}</p>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}

export default Notifications;
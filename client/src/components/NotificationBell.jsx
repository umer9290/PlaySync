import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../timeAgo';

function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  function load() {
    apiRequest('/api/notifications')
      .then((data) => {
        setUnread(data.unread);
        setItems(data.notifications.slice(0, 5));
      })
      .catch(() => {});
  }

  // load now, then every 30 seconds, and also when another page says something changed
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener('notifications-changed', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('notifications-changed', load);
    };
  }, []);

  // close the list when the player clicks somewhere else
  useEffect(() => {
    function closeOutside(e) {
      if (box.current && !box.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);

  async function openItem(n) {
    setOpen(false);
    if (!n.is_read) {
      try {
        await apiRequest('/api/notifications/' + n.id + '/read', 'PATCH');
      } catch (err) {
        // not a big problem, it will show as unread again
      }
      load();
    }
    if (n.type.startsWith('match_')) {
      navigate('/my-games');
    } else if (n.booking_id) {
      navigate(user.role === 'owner' ? '/owner-bookings' : '/my-bookings');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', 'PATCH');
    } catch (err) {
      // ignore
    }
    load();
  }

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen(!open)}
        className="relative text-gray-700 hover:text-green-700"
        aria-label="Notifications"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          stroke="currentColor"
          className="w-6 h-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
          />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-2 bg-red-600 text-white text-xs font-bold rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200"
          style={{ zIndex: 1100 }}
        >
          <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
            <span className="font-medium text-sm">Notifications</span>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-xs text-green-700 font-medium">
                Mark all as read
              </button>
            )}
          </div>

          {items.length === 0 && (
            <p className="px-4 py-6 text-sm text-gray-500 text-center">No notifications yet</p>
          )}

          {items.map((n) => (
            <button
              key={n.id}
              onClick={() => openItem(n)}
              className={
                'block w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-gray-50 ' +
                (n.is_read ? '' : 'bg-green-50')
              }
            >
              <p className={'text-sm ' + (n.is_read ? 'text-gray-600' : 'text-gray-900 font-medium')}>
                {n.message}
              </p>
              <p className="text-xs text-gray-500 mt-1">{timeAgo(n.created_at)}</p>
            </button>
          ))}

          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block text-center text-sm text-green-700 font-medium py-2"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
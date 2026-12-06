import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import { PageHeader, BackLink, EmptyState, ErrorAlert, ListSkeleton } from '../components/ui';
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
    <main className="page page-narrow">
      <PageHeader
        back={
          <Link to={backPath}>
            <BackLink>{backText}</BackLink>
          </Link>
        }
        title="Notifications"
        subtitle="Updates about your bookings, payments and games."
        action={
          unread > 0 && (
            <button onClick={markAllRead} className="btn btn-ghost btn-sm">
              <Icon name="check" className="w-4 h-4" /> Mark all as read
            </button>
          )
        }
      />

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={4} height="h-20" />}

      {!loading && !error && notifications.length === 0 && (
        <EmptyState icon="bell" title="No notifications yet" text="Updates about your bookings and payments will show up here." />
      )}

      <div className="grid gap-2.5">
        {notifications.map((n) => (
          <button
            key={n.id}
            onClick={() => openItem(n)}
            className={
              'card card-hover text-left flex items-start gap-4 px-5 py-4 ' +
              (n.is_read ? '' : '!border-brand/50 !bg-brand/[0.07]')
            }
          >
            <span
              className={
                'w-10 h-10 rounded-xl grid place-items-center shrink-0 ' +
                (n.is_read ? 'bg-white/5 text-muted' : 'bg-brand/20 text-brand-hot')
              }
            >
              <Icon name={n.type.startsWith('match_') ? 'users' : n.type.includes('pay') ? 'card' : 'ticket'} className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className={'block text-sm ' + (n.is_read ? 'text-muted' : 'text-ink font-semibold')}>{n.message}</span>
              <span className="block text-xs text-muted mt-1">{timeAgo(n.created_at)}</span>
            </span>
            {!n.is_read && <span className="w-2.5 h-2.5 rounded-full bg-brand-hot mt-2 shadow-[0_0_10px_#ff3347]" />}
          </button>
        ))}
      </div>
    </main>
  );
}

export default Notifications;

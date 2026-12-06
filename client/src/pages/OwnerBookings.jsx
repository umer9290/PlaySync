import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import { PageHeader, EmptyState, ErrorAlert, ListSkeleton, StatusBadge } from '../components/ui';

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
  const { logout } = useAuth();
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

  const shown = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  return (
    <main className="page page-narrow">
      <PageHeader
        title="Bookings"
        subtitle="Bookings players made at your facilities."
        action={
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input !w-auto min-w-44">
            <option value="all">All bookings</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        }
      />

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={3} />}

      {!loading && !error && shown.length === 0 && (
        <EmptyState
          icon="calendar"
          title="No bookings to show"
          text={
            filter === 'all'
              ? 'Bookings made by players at your facilities will appear here.'
              : 'There are no ' + filter + ' bookings.'
          }
        />
      )}

      <div className="grid gap-4">
        {shown.map((b) => {
          const d = new Date(b.start_time);
          return (
            <div key={b.id} className="card card-hover p-5 sm:p-6">
              <div className="flex gap-4 sm:gap-5">
                <div className="shrink-0 w-16 h-20 rounded-2xl bg-brand/10 border border-brand/30 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold font-display leading-none">{d.getDate()}</span>
                  <span className="text-xs uppercase tracking-wider text-brand-hot font-bold mt-1">
                    {d.toLocaleDateString('en-GB', { month: 'short' })}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-2xl font-bold leading-tight">{b.facility_name}</h3>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-sm text-soft mt-1 flex items-center gap-2">
                    <Icon name="clock" className="w-4 h-4 text-muted" />
                    {dayLabel(b.start_time)}, {timeLabel(b.start_time)} - {timeLabel(b.end_time)}
                  </p>
                  <p className="text-lg font-bold mt-1">PKR {Number(b.price).toLocaleString()}</p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <span className="flex items-center gap-2.5 font-semibold">
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-hot to-brand-deep grid place-items-center text-xs font-bold">
                    {String(b.player_name || '?').slice(0, 1).toUpperCase()}
                  </span>
                  {b.player_name}
                </span>
                <span className="text-soft flex items-center gap-1.5">
                  <Icon name="mail" className="w-4 h-4 text-muted" /> {b.player_email}
                </span>
                <span className="text-soft flex items-center gap-1.5">
                  <Icon name="phone" className="w-4 h-4 text-muted" />
                  {b.player_phone ? b.player_phone : 'No phone number given'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}

export default OwnerBookings;

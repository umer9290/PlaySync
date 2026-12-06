import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import { useToastOn } from '../toast';
import { BackLink, ErrorAlert, EmptyState, ListSkeleton, StatusBadge } from '../components/ui';

const MAX_AT_ONCE = 50;

// splits the time window into slots, and repeats it every week
function buildSlots(date, from, to, minutes, weeks) {
  const slots = [];
  const first = new Date(date + 'T' + from);
  const last = new Date(date + 'T' + to);

  for (let w = 0; w < weeks; w++) {
    let start = new Date(first);
    start.setDate(start.getDate() + 7 * w);
    const windowEnd = new Date(last);
    windowEnd.setDate(windowEnd.getDate() + 7 * w);

    while (start.getTime() + minutes * 60000 <= windowEnd.getTime()) {
      const end = new Date(start.getTime() + minutes * 60000);
      slots.push({ startTime: start.toISOString(), endTime: end.toISOString() });
      start = end;
    }
  }
  return slots;
}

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

function ManageSlots() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [facilityName, setFacilityName] = useState('');
  const [slots, setSlots] = useState([]);
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [weeks, setWeeks] = useState('1');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useToastOn(notice);

  // login expired -> back to login, otherwise show the message
  function handleError(err) {
    if (err.status === 401) {
      logout();
      navigate('/login');
      return;
    }
    setError(err.message);
  }

  async function loadSlots() {
    const data = await apiRequest('/api/facilities/' + id + '/slots');
    setSlots(data.slots);
  }

  useEffect(() => {
    async function load() {
      try {
        const data = await apiRequest('/api/facilities/' + id);
        setFacilityName(data.facility.name);
        await loadSlots();
      } catch (err) {
        handleError(err);
      } finally {
        setLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleAdd(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!date || !from || !to) {
      setError('Please choose the date, start time and end time');
      return;
    }
    if (to <= from) {
      setError('The end time must be after the start time');
      return;
    }
    const weekCount = Number(weeks);
    if (!Number.isInteger(weekCount) || weekCount < 1 || weekCount > 8) {
      setError('Repeat weeks must be a number from 1 to 8');
      return;
    }

    const newSlots = buildSlots(date, from, to, Number(minutes), weekCount);
    if (newSlots.length === 0) {
      setError('That time window is shorter than one slot');
      return;
    }
    if (newSlots.length > MAX_AT_ONCE) {
      setError(
        'That makes ' + newSlots.length + ' slots. You can add at most ' + MAX_AT_ONCE + ' at once'
      );
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/facilities/' + id + '/slots', 'POST', { slots: newSlots });
      await loadSlots();
      setNotice('Added ' + newSlots.length + ' slots');
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(slotId, status) {
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/api/facilities/' + id + '/slots/' + slotId, 'PATCH', {
        status,
      });
      setSlots(slots.map((s) => (s.id === slotId ? data.slot : s)));
    } catch (err) {
      handleError(err);
    }
  }

  async function handleDelete(slotId) {
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/facilities/' + id + '/slots/' + slotId, 'DELETE');
      setSlots(slots.filter((s) => s.id !== slotId));
    } catch (err) {
      handleError(err);
    }
  }

  // group the slots by day, they already come sorted
  const groups = [];
  slots.forEach((s) => {
    const label = dayLabel(s.start_time);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.label === label) {
      lastGroup.items.push(s);
    } else {
      groups.push({ label, items: [s] });
    }
  });

  const today = new Date().toLocaleDateString('en-CA'); // looks like 2026-11-16

  if (loading) {
    return (
      <main className="page page-narrow">
        <ListSkeleton rows={2} height="h-64" />
      </main>
    );
  }

  return (
    <main className="page page-narrow">
      <Link to="/my-facilities">
        <BackLink>Back to my facilities</BackLink>
      </Link>

      <h1 className="page-title mt-4">Manage slots</h1>
      <p className="page-sub mb-8 flex items-center gap-2">
        <Icon name="building" className="w-4 h-4" /> {facilityName}
      </p>

      <ErrorAlert>{error}</ErrorAlert>

      <form onSubmit={handleAdd} className="card p-6 sm:p-7 mb-10">
        <h2 className="text-2xl font-bold uppercase mb-5">Add slots</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="label">Date</label>
            <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">From</label>
            <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">To</label>
            <input type="time" value={to} onChange={(e) => setTo(e.target.value)} className="input" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div>
            <label className="label">Slot length</label>
            <select value={minutes} onChange={(e) => setMinutes(e.target.value)} className="input">
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
              <option value="90">90 minutes</option>
              <option value="120">120 minutes</option>
            </select>
          </div>
          <div>
            <label className="label">Repeat every week for</label>
            <input
              type="number"
              min="1"
              max="8"
              value={weeks}
              onChange={(e) => setWeeks(e.target.value)}
              className="input"
            />
            <p className="text-xs text-muted mt-1.5">1 means just this date</p>
          </div>
        </div>

        <button type="submit" disabled={saving} className="btn btn-primary btn-lg">
          <Icon name="plus" className="w-5 h-5" /> {saving ? 'Adding...' : 'Add slots'}
        </button>
      </form>

      <h2 className="text-2xl font-bold uppercase mb-4">Upcoming slots</h2>
      {groups.length === 0 && (
        <EmptyState icon="calendar" title="No upcoming slots yet" text="Add some above." />
      )}

      <div className="grid gap-4">
        {groups.map((g) => (
          <div key={g.label} className="card p-5">
            <p className="font-display text-xl font-bold uppercase mb-3 flex items-center gap-2">
              <Icon name="calendar" className="w-5 h-5 text-brand-hot" /> {g.label}
            </p>
            {g.items.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-line-soft"
              >
                <span className="text-sm font-semibold flex items-center gap-2">
                  <Icon name="clock" className="w-4 h-4 text-muted" />
                  {timeLabel(s.start_time)} - {timeLabel(s.end_time)}
                </span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={s.status} />
                  <select
                    value={s.status}
                    onChange={(e) => handleStatus(s.id, e.target.value)}
                    className="input !w-auto !py-1.5 !text-sm"
                  >
                    {s.status === 'held' && (
                      <option value="held" disabled>
                        held
                      </option>
                    )}
                    <option value="available">Available</option>
                    <option value="booked">Booked</option>
                    <option value="closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    className="btn btn-danger btn-sm"
                    aria-label="Delete slot"
                  >
                    <Icon name="trash" className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}

export default ManageSlots;

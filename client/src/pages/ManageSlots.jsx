import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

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

const statusColors = {
  available: 'bg-green-100 text-green-800',
  booked: 'bg-blue-100 text-blue-800',
  closed: 'bg-gray-200 text-gray-700',
  held: 'bg-yellow-100 text-yellow-800',
};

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
    return <div className="min-h-screen bg-gray-100 p-8 text-gray-500">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <Link to="/my-facilities" className="text-sm text-green-700 font-medium">
          &larr; Back to My Facilities
        </Link>

        <h1 className="text-2xl font-bold mt-4 mb-1">Manage slots</h1>
        <p className="text-gray-600 mb-4">{facilityName}</p>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {notice && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{notice}</div>
        )}

        <form onSubmit={handleAdd} className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="font-bold mb-4">Add slots</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Date</label>
              <input
                type="date"
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">From</label>
              <input
                type="time"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">To</label>
              <input
                type="time"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Slot length</label>
              <select
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2"
              >
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
                <option value="90">90 minutes</option>
                <option value="120">120 minutes</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Repeat every week for</label>
              <input
                type="number"
                min="1"
                max="8"
                value={weeks}
                onChange={(e) => setWeeks(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2"
              />
              <p className="text-xs text-gray-500 mt-1">1 means just this date</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? 'Adding...' : 'Add slots'}
          </button>
        </form>

        <h2 className="font-bold mb-3">Upcoming slots</h2>
        {groups.length === 0 && (
          <p className="text-gray-500 text-sm">No upcoming slots yet. Add some above.</p>
        )}

        {groups.map((g) => (
          <div key={g.label} className="bg-white rounded-lg shadow p-4 mb-4">
            <p className="font-medium mb-3">{g.label}</p>
            {g.items.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-gray-100"
              >
                <span className="text-sm">
                  {timeLabel(s.start_time)} - {timeLabel(s.end_time)}
                </span>
                <div className="flex items-center gap-2">
                  <span className={'text-xs font-medium px-2 py-1 rounded ' + statusColors[s.status]}>
                    {s.status}
                  </span>
                  <select
                    value={s.status}
                    onChange={(e) => handleStatus(s.id, e.target.value)}
                    className="border border-gray-300 rounded px-2 py-1 text-sm"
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
                    className="text-sm text-red-600 font-medium"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default ManageSlots;
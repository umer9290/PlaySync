import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { PageHeader, BackLink, ErrorAlert, ListSkeleton } from '../components/ui';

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
  const { logout } = useAuth();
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
    <main className="page page-form">
      <PageHeader
        back={
          <Link to="/my-bookings">
            <BackLink>Back to my bookings</BackLink>
          </Link>
        }
        title="Find players"
        subtitle="Post your game and let others join."
      />

      {loading && <ListSkeleton rows={1} height="h-80" />}

      <ErrorAlert>{error}</ErrorAlert>

      {booking && (
        <form onSubmit={handleSubmit} className="card p-6 sm:p-8">
          <div className="flex items-center gap-4 rounded-2xl bg-brand/10 border border-brand/30 p-4 mb-6">
            <span className="w-12 h-12 rounded-xl bg-brand grid place-items-center shrink-0">
              <Icon name="ticket" className="w-6 h-6" />
            </span>
            <div>
              <p className="font-bold text-lg leading-tight">{booking.facility_name}</p>
              <p className="text-sm text-soft">
                {dayLabel(booking.start_time)}, {timeLabel(booking.start_time)} - {timeLabel(booking.end_time)}
              </p>
            </div>
          </div>

          <label className="label">Sport</label>
          <div className="flex flex-wrap gap-2 mb-5">
            {sports.map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setSport(s)}
                aria-pressed={sport === s}
                className={
                  'chip !px-4 !py-2 transition-all ' +
                  (sport === s ? '!bg-brand !border-brand !text-white' : 'hover:!border-[#4a4a55] hover:text-white')
                }
              >
                <SportIcon sport={s} className="w-4 h-4" /> {s}
              </button>
            ))}
          </div>

          <label className="label">How many more players do you need?</label>
          <div className="flex items-center gap-3 mb-5">
            <button
              type="button"
              className="btn btn-ghost !px-4"
              aria-label="Fewer players"
              onClick={() => setSpots(String(Math.max(1, (Number(spots) || 1) - 1)))}
            >
              −
            </button>
            <input
              type="number"
              min="1"
              max="20"
              value={spots}
              onChange={(e) => setSpots(e.target.value)}
              className="input text-center text-lg font-bold !w-24"
            />
            <button
              type="button"
              className="btn btn-ghost !px-4"
              aria-label="More players"
              onClick={() => setSpots(String(Math.min(20, (Number(spots) || 0) + 1)))}
            >
              +
            </button>
          </div>

          <label className="label">Note (optional)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={3}
            placeholder="For example: friendly game, all levels welcome"
            className="input mb-5"
          />

          {formError && <ErrorAlert>{formError}</ErrorAlert>}

          <button type="submit" disabled={saving} className="btn btn-primary btn-lg w-full">
            <Icon name="users" className="w-5 h-5" /> {saving ? 'Posting...' : 'Post game'}
          </button>
        </form>
      )}
    </main>
  );
}

export default CreateGame;

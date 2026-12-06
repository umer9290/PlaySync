import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from '../components/ConfirmDialog';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { useToastOn } from '../toast';
import { PageHeader, EmptyState, ErrorAlert, ListSkeleton } from '../components/ui';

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

function FindGames() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [sport, setSport] = useState('');
  const [radius, setRadius] = useState('10');
  const [location, setLocation] = useState(null); // { lat, lng } once the player shares it
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');

  const [sportOptions, setSportOptions] = useState([]);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [ask, setAsk] = useState(null);

  useToastOn(message);

  // login expired -> back to login, otherwise show the message
  function handleError(err) {
    if (err.status === 401) {
      logout();
      navigate('/login');
      return;
    }
    setError(err.message);
  }

  // loc is passed in because the location state is not updated yet right after we set it
  async function runSearch(loc) {
    setLoading(true);

    const params = new URLSearchParams();
    if (sport) params.append('sport', sport);
    if (loc) {
      params.append('lat', loc.lat);
      params.append('lng', loc.lng);
      if (radius !== '') params.append('radius_km', radius);
    }

    try {
      const data = await apiRequest('/api/matches?' + params.toString());
      setGames(data.matches);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    apiRequest('/api/search/sports')
      .then((data) => setSportOptions(data.sports))
      .catch(handleError);
    runSearch(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    runSearch(location);
  }

  function handleUseLocation() {
    setLocationNotice('');
    if (!navigator.geolocation) {
      setLocationNotice('Your browser cannot share its location');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLocation(coords);
        setLocating(false);
        runSearch(coords);
      },
      () => {
        setLocating(false);
        setLocationNotice('Could not get your location. Allow location access in the browser and try again');
      }
    );
  }

  function handleClearLocation() {
    setLocation(null);
    setLocationNotice('');
    runSearch(null);
  }

  async function handleJoin(game) {
    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      const data = await apiRequest('/api/matches/' + game.id + '/join', 'POST');
      setMessage(
        data.full
          ? 'You joined the game. It is full now, everyone is in!'
          : 'You joined the game. The host will contact you.'
      );
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
      runSearch(location);
    }
  }

  function handleLeave(game) {
    setAsk({
      title: 'Leave this game?',
      confirmText: 'Leave game',
      text: 'Leave this ' + game.sport + ' game at ' + game.facility_name + '?',
      run: () => runHandleLeave(game),
    });
  }

  async function runHandleLeave(game) {
    setAsk(null);

    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      await apiRequest('/api/matches/' + game.id + '/leave', 'POST');
      setMessage('You left the game');
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
      runSearch(location);
    }
  }

  return (
    <main className="page">
      <PageHeader title="Find a game" subtitle="Join open games near you and never play short." />

      <div className="grid lg:grid-cols-[300px_1fr] gap-6 items-start">
        <form onSubmit={handleSubmit} className="card p-5 lg:sticky lg:top-24">
          <h2 className="text-xl font-bold uppercase flex items-center gap-2 mb-4">
            <Icon name="filter" className="w-5 h-5 text-brand-hot" /> Filters
          </h2>

          <label className="label">Sport</label>
          <select value={sport} onChange={(e) => setSport(e.target.value)} className="input mb-4">
            <option value="">All sports</option>
            {sportOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="label">Distance</label>
          <div className="mb-5">
            {!location ? (
              <button type="button" onClick={handleUseLocation} disabled={locating} className="btn btn-ghost btn-sm w-full">
                <Icon name="locate" className="w-4 h-4" /> {locating ? 'Finding you...' : 'Use my location'}
              </button>
            ) : (
              <div className="grid gap-2">
                <span className="text-sm text-ok font-semibold flex items-center gap-2">
                  <Icon name="check-circle" className="w-4 h-4" /> Using your location
                </span>
                <select value={radius} onChange={(e) => setRadius(e.target.value)} className="input">
                  <option value="">Any distance</option>
                  <option value="2">Within 2 km</option>
                  <option value="5">Within 5 km</option>
                  <option value="10">Within 10 km</option>
                  <option value="25">Within 25 km</option>
                  <option value="50">Within 50 km</option>
                </select>
                <button type="button" onClick={handleClearLocation} className="link-danger text-sm text-left">
                  Clear location
                </button>
              </div>
            )}
            {locationNotice && <p className="text-sm text-bad mt-2">{locationNotice}</p>}
          </div>

          <button type="submit" className="btn btn-primary btn-lg w-full">
            <Icon name="search" className="w-5 h-5" /> Search
          </button>
        </form>

        <section className="min-w-0">
          <ErrorAlert>{error}</ErrorAlert>

          {loading && <ListSkeleton rows={3} />}

          {!loading && !error && games.length === 0 && (
            <EmptyState
              icon="users"
              title="No open games found"
              text="Try another sport or distance, or post your own game from a paid booking."
            />
          )}

          <div className="grid gap-4">
            {games.map((g) => {
              const d = new Date(g.start_time);
              return (
                <div key={g.id} className="card card-hover p-5 sm:p-6">
                  <div className="flex gap-4 sm:gap-5">
                    <div className="shrink-0 w-16 h-20 rounded-2xl bg-brand/10 border border-brand/30 flex flex-col items-center justify-center">
                      <span className="text-3xl font-extrabold font-display leading-none">{d.getDate()}</span>
                      <span className="text-xs uppercase tracking-wider text-brand-hot font-bold mt-1">
                        {d.toLocaleDateString('en-GB', { month: 'short' })}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-2xl font-bold leading-tight flex items-center gap-2">
                          <SportIcon sport={g.sport} className="w-6 h-6 text-brand-hot shrink-0" />
                          {g.sport} at {g.facility_name}
                        </h3>
                        {g.distance_km !== null && (
                          <span className="badge b-blue">
                            <Icon name="locate" className="w-3.5 h-3.5" /> {g.distance_km} km
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted mt-1 flex items-center gap-2">
                        <Icon name="pin" className="w-4 h-4" /> {g.address}
                      </p>
                      <p className="text-sm text-soft mt-1 flex items-center gap-2">
                        <Icon name="clock" className="w-4 h-4 text-muted" />
                        {dayLabel(g.start_time)}, {timeLabel(g.start_time)} - {timeLabel(g.end_time)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-4 border-t border-line">
                    <div className="text-sm">
                      <p className="text-soft">
                        Hosted by <b className="text-ink">{g.host_name}</b>
                      </p>
                      <p className="mt-0.5">
                        <span className="badge b-amber">
                          {g.spots_left} {g.spots_left === 1 ? 'spot' : 'spots'} left
                        </span>{' '}
                        <span className="text-muted">of {g.spots_needed}</span>
                      </p>
                    </div>

                    {g.joined ? (
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-ok font-semibold flex items-center gap-1.5">
                          <Icon name="check-circle" className="w-4 h-4" /> You are in this game
                        </span>
                        <button onClick={() => handleLeave(g)} disabled={busyId === g.id} className="btn btn-danger btn-sm">
                          Leave game
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => handleJoin(g)} disabled={busyId === g.id} className="btn btn-primary">
                        <Icon name="plus" className="w-4 h-4" /> {busyId === g.id ? 'Joining...' : 'Join game'}
                      </button>
                    )}
                  </div>
                  {g.note && <p className="text-sm text-muted mt-3 italic">"{g.note}"</p>}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(ask)}
        danger
        title={ask ? ask.title : ''}
        confirmText={ask ? ask.confirmText : 'Confirm'}
        onCancel={() => setAsk(null)}
        onConfirm={() => ask && ask.run()}
      >
        {ask && ask.text}
      </ConfirmDialog>
    </main>
  );
}

export default FindGames;

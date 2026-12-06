import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from '../components/ConfirmDialog';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { useToastOn } from '../toast';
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

function MyGames() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [hosted, setHosted] = useState([]);
  const [joined, setJoined] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [ask, setAsk] = useState(null);

  useToastOn(message);

  function handleError(err) {
    // login has expired, so go back to the login page
    if (err.status === 401) {
      logout();
      navigate('/login');
    } else {
      setError(err.message);
    }
  }

  function loadGames() {
    return apiRequest('/api/matches/mine')
      .then((data) => {
        setHosted(data.hosted);
        setJoined(data.joined);
      })
      .catch(handleError);
  }

  useEffect(() => {
    loadGames().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleCancel(game) {
    setAsk({
      title: 'Cancel this game?',
      confirmText: 'Cancel game',
      text: 'Cancel your ' + game.sport + ' game at ' + game.facility_name + '?',
      run: () => runHandleCancel(game),
    });
  }

  async function runHandleCancel(game) {
    setAsk(null);

    setError('');
    setMessage('');
    setBusyId(game.id);
    try {
      await apiRequest('/api/matches/' + game.id + '/cancel', 'PATCH');
      setMessage('Game cancelled. The players who joined were told.');
      await loadGames();
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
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
      await loadGames();
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  }

  function GameHead({ g }) {
    const d = new Date(g.start_time);
    return (
      <div className="flex gap-4 sm:gap-5">
        <div className="shrink-0 w-16 h-20 rounded-2xl bg-brand/10 border border-brand/30 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold font-display leading-none">{d.getDate()}</span>
          <span className="text-xs uppercase tracking-wider text-brand-hot font-bold mt-1">
            {d.toLocaleDateString('en-GB', { month: 'short' })}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <h4 className="text-2xl font-bold leading-tight flex items-center gap-2">
              <SportIcon sport={g.sport} className="w-6 h-6 text-brand-hot shrink-0" />
              {g.sport} at {g.facility_name}
            </h4>
            <StatusBadge status={g.status} />
          </div>
          <p className="text-sm text-soft mt-1 flex items-center gap-2">
            <Icon name="clock" className="w-4 h-4 text-muted" />
            {dayLabel(g.start_time)}, {timeLabel(g.start_time)} - {timeLabel(g.end_time)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="page page-narrow">
      <PageHeader
        title="My games"
        subtitle="Games you host and games you joined."
        action={
          <Link to="/games" className="btn btn-ghost">
            <Icon name="users" className="w-4 h-4" /> Find games
          </Link>
        }
      />

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={3} />}

      {!loading && !error && hosted.length === 0 && joined.length === 0 && (
        <EmptyState icon="whistle" title="No games yet" text="Join a game, or post one from a paid booking in My Bookings.">
          <Link to="/games" className="btn btn-primary">
            <Icon name="users" className="w-4 h-4" /> Find games
          </Link>
        </EmptyState>
      )}

      {hosted.length > 0 && (
        <>
          <h2 className="text-2xl font-bold uppercase mb-4">Games I host</h2>
          <div className="grid gap-4 mb-10">
            {hosted.map((g) => {
              const upcoming = new Date(g.start_time) > new Date();
              const canCancel = g.status !== 'cancelled' && upcoming;
              const pct = Math.min(100, Math.round((g.members.length / Math.max(g.spots_needed, 1)) * 100));
              return (
                <div key={g.id} className="card card-hover p-5 sm:p-6">
                  <GameHead g={g} />

                  <div className="mt-4">
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="text-soft">
                        {g.members.length} of {g.spots_needed} spots filled
                      </span>
                      <span className="text-muted">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-hot transition-all" style={{ width: pct + '%' }} />
                    </div>
                  </div>
                  {g.note && <p className="text-sm text-muted mt-3 italic">"{g.note}"</p>}

                  {g.members.length > 0 && (
                    <div className="mt-4 border-t border-line pt-4">
                      <p className="label">Players who joined</p>
                      <div className="grid gap-2">
                        {g.members.map((m) => (
                          <div key={m.player_id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-line px-3 py-2">
                            <span className="flex items-center gap-2.5 text-sm font-semibold">
                              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-brand-hot to-brand-deep grid place-items-center text-[11px] font-bold">
                                {String(m.name || '?').slice(0, 1).toUpperCase()}
                              </span>
                              {m.name}
                            </span>
                            <span className="text-sm text-soft flex items-center gap-1.5">
                              <Icon name="phone" className="w-3.5 h-3.5 text-muted" />
                              {m.phone ? m.phone : <span className="text-muted">no phone number</span>}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {canCancel && (
                    <button onClick={() => handleCancel(g)} disabled={busyId === g.id} className="btn btn-danger btn-sm mt-5">
                      {busyId === g.id ? 'Cancelling...' : 'Cancel game'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {joined.length > 0 && (
        <>
          <h2 className="text-2xl font-bold uppercase mb-4">Games I joined</h2>
          <div className="grid gap-4">
            {joined.map((g) => {
              const upcoming = new Date(g.start_time) > new Date();
              const canLeave = g.status !== 'cancelled' && upcoming;
              return (
                <div key={g.id} className="card card-hover p-5 sm:p-6">
                  <GameHead g={g} />
                  <p className="text-sm text-soft mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="flex items-center gap-2">
                      <Icon name="user" className="w-4 h-4 text-muted" /> Host: <b className="text-ink">{g.host_name}</b>
                    </span>
                    <span className="flex items-center gap-2">
                      <Icon name="phone" className="w-4 h-4 text-muted" />
                      {g.host_phone ? g.host_phone : <span className="text-muted">no phone number</span>}
                    </span>
                  </p>
                  {g.note && <p className="text-sm text-muted mt-2 italic">"{g.note}"</p>}

                  {canLeave && (
                    <button onClick={() => handleLeave(g)} disabled={busyId === g.id} className="btn btn-danger btn-sm mt-5">
                      {busyId === g.id ? 'Leaving...' : 'Leave game'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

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

export default MyGames;

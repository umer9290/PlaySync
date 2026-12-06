import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from '../components/ConfirmDialog';
import Icon from '../components/Icon';
import Stars from '../components/Stars';
import { useToastOn } from '../toast';
import { PageHeader, EmptyState, ErrorAlert, NoticeAlert, ListSkeleton, StatusBadge } from '../components/ui';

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

function MyBookings() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [reviewingId, setReviewingId] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [ask, setAsk] = useState(null);
  const [filter, setFilter] = useState('all');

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

  function loadBookings() {
    return apiRequest('/api/bookings/mine')
      .then((data) => setBookings(data.bookings))
      .catch(handleError);
  }

  useEffect(() => {
    async function start() {
      // Stripe sends the player back here with ?payment=success or ?payment=cancelled
      const payment = searchParams.get('payment');
      const bookingId = searchParams.get('booking');

      if (payment === 'success' && bookingId) {
        try {
          // the server asks Stripe if the payment really went through
          await apiRequest('/api/bookings/' + bookingId + '/confirm-payment', 'POST');
          setMessage('Payment received. Your booking is confirmed.');
          window.dispatchEvent(new Event('notifications-changed'));
        } catch (err) {
          handleError(err);
        }
      } else if (payment === 'cancelled') {
        setNotice(
          'Payment was cancelled. Your slot is still held for a short time. Press Pay now to try again.'
        );
      }

      // remove ?payment=... from the address so a refresh does not repeat this
      if (payment) {
        setSearchParams({}, { replace: true });
      }

      await loadBookings();
      setLoading(false);
    }
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

    // opens the review form under one booking
  function openReview(booking) {
    setReviewingId(booking.id);
    setRating(0);
    setComment('');
    setReviewError('');
  }

  async function submitReview(e) {
    e.preventDefault();
    if (rating === 0) {
      setReviewError('Choose a rating from 1 to 5 stars');
      return;
    }
    setReviewError('');
    setSavingReview(true);
    try {
      await apiRequest('/api/reviews', 'POST', {
        bookingId: reviewingId,
        rating: rating,
        comment: comment,
      });
      setReviewingId(null);
      setMessage('Thank you, your review was saved');
      await loadBookings();
    } catch (err) {
      if (err.status === 401) {
        handleError(err);
      } else {
        setReviewError(err.message);
      }
    } finally {
      setSavingReview(false);
    }
  }

  async function handlePay(booking) {
    setError('');
    setMessage('');
    setNotice('');
    setPayingId(booking.id);
    try {
      const data = await apiRequest('/api/bookings/' + booking.id + '/pay', 'POST');
      // go to Stripe's payment page
      window.location.assign(data.url);
    } catch (err) {
      handleError(err);
      setPayingId(null);
      loadBookings();
    }
  }

  function handleCancel(booking) {
    setAsk({
      title: 'Cancel this booking?',
      confirmText: 'Cancel booking',
      text: 'Cancel your booking at ' + booking.facility_name + ' on ' + dayLabel(booking.start_time) + '?',
      run: () => runHandleCancel(booking),
    });
  }

  async function runHandleCancel(booking) {
    setAsk(null);

    setError('');
    setMessage('');
    setNotice('');
    setCancellingId(booking.id);
    try {
      const data = await apiRequest('/api/bookings/' + booking.id + '/cancel', 'PATCH');
      if (data.payment === 'refunded') {
        setMessage('Booking cancelled and your payment was refunded');
      } else {
        setMessage('Booking cancelled');
      }
      await loadBookings();
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (err) {
      handleError(err);
    } finally {
      setCancellingId(null);
    }
  }

  const shown = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);
  const filters = ['all', 'pending', 'confirmed', 'cancelled', 'expired'];

  return (
    <main className="page page-narrow">
      <PageHeader title="My bookings" subtitle="Pay for held slots, post games and review past matches." />

      <ErrorAlert>{error}</ErrorAlert>
      <NoticeAlert>{notice}</NoticeAlert>

      {!loading && bookings.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 mb-3">
          {filters.map((f) => (
            <button
              type="button"
              key={f}
              onClick={() => setFilter(f)}
              className={
                'chip !px-4 !py-2 capitalize shrink-0 transition-all ' +
                (filter === f ? '!bg-brand !border-brand !text-white' : 'hover:!border-[#4a4a55] hover:text-white')
              }
            >
              {f}
            </button>
          ))}
        </div>
      )}

      {loading && <ListSkeleton rows={3} />}

      {!loading && !error && bookings.length === 0 && (
        <EmptyState icon="ticket" title="You have no bookings yet" text="Find a facility and book a slot.">
          <Link to="/search" className="btn btn-primary">
            <Icon name="search" className="w-4 h-4" /> Search facilities
          </Link>
        </EmptyState>
      )}

      {!loading && bookings.length > 0 && shown.length === 0 && (
        <EmptyState icon="ticket" title={'No ' + filter + ' bookings'} />
      )}

      <div className="grid gap-4">
        {shown.map((b) => {
          const upcoming = new Date(b.start_time) > new Date();
          const canPay = b.status === 'pending' && upcoming;
          const canCancel = (b.status === 'pending' || b.status === 'confirmed') && upcoming;
          const canReview = b.status === 'confirmed' && new Date(b.end_time) <= new Date();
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

              {b.status === 'pending' && (
                <p className="text-sm text-warn mt-4 flex items-center gap-2">
                  <Icon name="clock" className="w-4 h-4" />
                  Held for you until {timeLabel(b.expires_at)}. Pay to confirm your booking.
                </p>
              )}
              {b.status === 'confirmed' && (
                <p className="text-sm text-ok mt-4 flex items-center gap-2">
                  <Icon name="check-circle" className="w-4 h-4" /> Paid. Your slot is booked.
                </p>
              )}
              {canReview && b.review_rating !== null && (
                <p className="text-sm mt-3 text-soft">
                  Your rating: <Stars value={b.review_rating} />
                </p>
              )}

              {reviewingId === b.id && (
                <form onSubmit={submitReview} className="mt-4 border-t border-line pt-4">
                  <p className="label">Your rating</p>
                  <div className="flex gap-1 mb-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        onClick={() => setRating(n)}
                        aria-label={n + ' stars'}
                        className={'text-3xl transition-transform hover:scale-110 ' + (n <= rating ? 'text-warn' : 'text-line')}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Write a comment (optional)"
                    className="input"
                  />
                  {reviewError && (
                    <p className="text-sm text-bad mt-2 flex items-center gap-1.5">
                      <Icon name="alert" className="w-4 h-4" /> {reviewError}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-3">
                    <button type="submit" disabled={savingReview} className="btn btn-primary btn-sm">
                      {savingReview ? 'Saving...' : 'Submit review'}
                    </button>
                    <button type="button" onClick={() => setReviewingId(null)} className="btn btn-ghost btn-sm">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                {canPay && (
                  <button onClick={() => handlePay(b)} disabled={payingId === b.id} className="btn btn-primary">
                    <Icon name="card" className="w-5 h-5" />
                    {payingId === b.id ? 'Opening payment...' : 'Pay now'}
                  </button>
                )}
                {b.status === 'confirmed' && upcoming && (
                  <Link to={'/games/new?booking=' + b.id} className="btn btn-ghost">
                    <Icon name="users" className="w-4 h-4" /> Find players
                  </Link>
                )}
                {canReview && b.review_rating === null && reviewingId !== b.id && (
                  <button onClick={() => openReview(b)} className="btn btn-ghost">
                    <Icon name="star" className="w-4 h-4" /> Write a review
                  </button>
                )}
                {canCancel && (
                  <button onClick={() => handleCancel(b)} disabled={cancellingId === b.id} className="btn btn-danger btn-sm ml-auto">
                    {cancellingId === b.id ? 'Cancelling...' : 'Cancel booking'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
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

export default MyBookings;

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';
import Stars from '../components/Stars';

const statusStyles = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-200 text-gray-700',
  expired: 'bg-red-100 text-red-800',
};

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
  const { user, logout } = useAuth();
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

  function handleLogout() {
    logout();
    navigate('/login');
  }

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
      window.location.href = data.url;
    } catch (err) {
      handleError(err);
      setPayingId(null);
      loadBookings();
    }
  }

  async function handleCancel(booking) {
    const ok = window.confirm(
      'Cancel your booking at ' + booking.facility_name + ' on ' + dayLabel(booking.start_time) + '?'
    );
    if (!ok) return;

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

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/search" className="text-sm text-green-700 font-medium">
              Search facilities
            </Link>
            <Link to="/games" className="text-sm text-green-700 font-medium">
              Find games
            </Link>
            <Link to="/my-games" className="text-sm text-green-700 font-medium">
              My games
            </Link>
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
        <h2 className="text-2xl font-bold mb-6">My Bookings</h2>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {notice && (
          <div className="bg-yellow-100 text-yellow-800 text-sm p-3 rounded mb-4">{notice}</div>
        )}
        {message && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{message}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && bookings.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">You have no bookings yet</p>
            <p className="text-gray-500 mb-6">Find a facility and book a slot.</p>
            <Link
              to="/search"
              className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
            >
              Search facilities
            </Link>
          </div>
        )}

        <div className="space-y-4">
          {bookings.map((b) => {
            const upcoming = new Date(b.start_time) > new Date();
            const canPay = b.status === 'pending' && upcoming;
            const canCancel = (b.status === 'pending' || b.status === 'confirmed') && upcoming;
            const canReview = b.status === 'confirmed' && new Date(b.end_time) <= new Date();
            return (
              <div key={b.id} className="bg-white rounded-lg shadow p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold">{b.facility_name}</h3>
                  <span
                    className={
                      'text-xs font-medium px-2 py-1 rounded capitalize ' +
                      (statusStyles[b.status] || '')
                    }
                  >
                    {b.status}
                  </span>
                </div>
                <p className="text-sm text-gray-700 mt-1">
                  {dayLabel(b.start_time)}, {timeLabel(b.start_time)} - {timeLabel(b.end_time)}
                </p>
                <p className="text-sm mt-1">PKR {Number(b.price).toLocaleString()}</p>

                {b.status === 'pending' && (
                  <p className="text-sm text-yellow-800 mt-2">
                    Held for you until {timeLabel(b.expires_at)}. Pay to confirm your booking.
                  </p>
                )}
                {b.status === 'confirmed' && (
                  <p className="text-sm text-green-800 mt-2">Paid. Your slot is booked.</p>
                )}
                {canReview && b.review_rating !== null && (
                  <p className="text-sm mt-2">
                    Your rating: <Stars value={b.review_rating} />
                  </p>
                )}
                {canReview && b.review_rating === null && reviewingId !== b.id && (
                  <button
                    onClick={() => openReview(b)}
                    className="mt-3 text-sm text-green-700 font-medium"
                  >
                    Write a review
                  </button>
                )}
                {reviewingId === b.id && (
                  <form onSubmit={submitReview} className="mt-3 border-t border-gray-100 pt-3">
                    <p className="text-sm font-medium mb-1">Your rating</p>
                    <div className="flex gap-1 mb-3">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          type="button"
                          key={n}
                          onClick={() => setRating(n)}
                          aria-label={n + ' stars'}
                          className={'text-2xl ' + (n <= rating ? 'text-yellow-500' : 'text-gray-300')}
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
                      className="w-full border border-gray-300 rounded px-3 py-2 text-sm"
                    />
                    {reviewError && (
                      <div className="bg-red-100 text-red-700 text-sm p-2 rounded mt-2">
                        {reviewError}
                      </div>
                    )}
                    <div className="mt-2 flex items-center gap-4">
                      <button
                        type="submit"
                        disabled={savingReview}
                        className="bg-green-600 text-white text-sm px-4 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
                      >
                        {savingReview ? 'Saving...' : 'Submit review'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewingId(null)}
                        className="text-sm text-gray-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div className="mt-3 flex items-center gap-4">
                  {canPay && (
                    <button
                      onClick={() => handlePay(b)}
                      disabled={payingId === b.id}
                      className="bg-green-600 text-white text-sm px-4 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
                    >
                      {payingId === b.id ? 'Opening payment...' : 'Pay now'}
                    </button>
                  )}
                  {b.status === 'confirmed' && upcoming && (
                    <Link
                      to={'/games/new?booking=' + b.id}
                      className="text-sm text-green-700 font-medium"
                    >
                      Find players
                    </Link>
                  )}
                  {canCancel && (
                    <button
                      onClick={() => handleCancel(b)}
                      disabled={cancellingId === b.id}
                      className="text-sm text-red-700 font-medium disabled:opacity-50"
                    >
                      {cancellingId === b.id ? 'Cancelling...' : 'Cancel booking'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default MyBookings;
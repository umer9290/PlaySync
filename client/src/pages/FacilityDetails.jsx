import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { greenIcon } from '../components/greenMarker';
import { apiRequest, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';
import Stars from '../components/Stars';

const statusStyles = {
  available: 'bg-green-100 text-green-800',
  booked: 'bg-blue-100 text-blue-800',
  held: 'bg-yellow-100 text-yellow-800',
  closed: 'bg-gray-200 text-gray-700',
};

// small read-only map with one pin
// small read-only map with one pin and the facility name next to it
function FacilityMap({ latitude, longitude, name }) {
  const mapDiv = useRef(null);

  useEffect(() => {
    const map = L.map(mapDiv.current).setView([latitude, longitude], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    // the label is a plain text element so a facility name can never inject html
    const label = document.createElement('span');
    label.textContent = name;

    L.marker([latitude, longitude], { icon: greenIcon })
      .bindTooltip(label, { permanent: true, direction: 'right' })
      .addTo(map);

    return () => map.remove();
  }, [latitude, longitude, name]);

  return (
    <div
      ref={mapDiv}
      className="relative z-0 w-full rounded border border-gray-300"
      style={{ height: '260px' }}
    />
  );
}

// the browser shows the times in the visitor's own time zone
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

function FacilityDetails() {
  const { id } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [facility, setFacility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoIndex, setPhotoIndex] = useState(0);
  const [bookingSlotId, setBookingSlotId] = useState(null);
  const [bookError, setBookError] = useState('');
  const [reviewData, setReviewData] = useState(null);

  // the reviews and the average rating of this facility
  useEffect(() => {
    apiRequest('/api/reviews/facility/' + id)
      .then((data) => setReviewData(data))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    apiRequest('/api/search/facilities/' + id)
      .then((data) => setFacility(data.facility))
      .catch((err) => {
        if (err.status === 401) {
          logout();
          navigate('/login');
        } else {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  // the player presses Book on a free slot
  async function handleBook(slot) {
    const when =
      dayLabel(slot.start_time) +
      ', ' +
      timeLabel(slot.start_time) +
      ' - ' +
      timeLabel(slot.end_time);
    const ok = window.confirm(
      'Book ' + when + ' for PKR ' + facility.price_per_slot.toLocaleString() +
        '? The slot is held for 10 minutes.'
    );
    if (!ok) return;

    setBookError('');
    setBookingSlotId(slot.id);
    try {
      await apiRequest('/api/bookings', 'POST', { slotId: slot.id });
      navigate('/my-bookings');
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/login');
        return;
      }
      setBookError(err.message);
      // reload the facility so the slot shows its real status
      apiRequest('/api/search/facilities/' + id)
        .then((data) => setFacility(data.facility))
        .catch(() => {});
    } finally {
      setBookingSlotId(null);
    }
  }

  // group the slots by date, they already come sorted
  const days = [];
  if (facility) {
    facility.slots.forEach((slot) => {
      const label = dayLabel(slot.start_time);
      let day = days.find((d) => d.label === label);
      if (!day) {
        day = { label, slots: [] };
        days.push(day);
      }
      day.slots.push(slot);
    });
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-green-700">PlaySync</h1>
          <div className="flex items-center gap-4">
            <Link to="/my-bookings" className="text-sm text-green-700 font-medium">
              My bookings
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
        <Link to="/search" className="text-sm text-green-700 font-medium">
          &larr; Back to search
        </Link>

        {loading && <p className="text-gray-500 mt-4">Loading...</p>}

        {error && (
          <div className="bg-white rounded-lg shadow p-10 text-center mt-4">
            <p className="text-lg font-medium mb-1">{error}</p>
            <p className="text-gray-500">This facility may have been removed or is not available.</p>
          </div>
        )}

        {facility && (
          <div className="mt-4">
            <div className="bg-white rounded-lg shadow overflow-hidden">
              {facility.photos.length > 0 && (
                <div>
                  <img
                    src={API_URL + facility.photos[photoIndex].url}
                    alt={facility.name}
                    className="w-full h-72 object-cover"
                  />
                  {facility.photos.length > 1 && (
                    <div className="flex gap-2 p-2 overflow-x-auto">
                      {facility.photos.map((p, i) => (
                        <img
                          key={p.id}
                          src={API_URL + p.url}
                          alt=""
                          onClick={() => setPhotoIndex(i)}
                          className={
                            'w-20 h-14 object-cover rounded cursor-pointer ' +
                            (i === photoIndex ? 'ring-2 ring-green-600' : 'opacity-70')
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="p-6">
                <h2 className="text-2xl font-bold">{facility.name}</h2>
                <p className="text-gray-600 mt-1">{facility.address}</p>
                <p className="mt-2 font-medium">
                  PKR {facility.price_per_slot.toLocaleString()} per slot
                </p>
                {reviewData && reviewData.count > 0 && (
                  <p className="text-sm mt-1">
                    <Stars value={reviewData.average} /> {reviewData.average.toFixed(1)}{' '}
                    <span className="text-gray-500">({reviewData.count})</span>
                  </p>
                )}
                <div className="flex flex-wrap gap-1 mt-3">
                  {facility.sports.map((s) => (
                    <span key={s} className="text-xs bg-gray-100 px-2 py-1 rounded">
                      {s}
                    </span>
                  ))}
                </div>
                {facility.description && (
                  <p className="text-sm text-gray-700 mt-4">{facility.description}</p>
                )}
              </div>
            </div>

            {facility.latitude !== null && facility.longitude !== null && (
              <div className="bg-white rounded-lg shadow p-6 mt-6">
                <h3 className="text-lg font-bold mb-3">Location</h3>
                <FacilityMap latitude={facility.latitude} longitude={facility.longitude} name={facility.name} />
              </div>
            )}

            <div className="bg-white rounded-lg shadow p-6 mt-6">
              <h3 className="text-lg font-bold mb-3">Upcoming slots</h3>
              {bookError && (
                <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{bookError}</div>
              )}

              {days.length === 0 && (
                <p className="text-gray-500">The owner has not added any upcoming slots yet.</p>
              )}

              {days.map((day) => (
                <div key={day.label} className="mb-5">
                  <p className="font-medium mb-2">{day.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {day.slots.map((slot) => (
                      <div
                        key={slot.id}
                        className={
                          'text-sm px-3 py-2 rounded ' +
                          (statusStyles[slot.status] || 'bg-gray-100')
                        }
                      >
                        <span className="font-medium">
                          {timeLabel(slot.start_time)} - {timeLabel(slot.end_time)}
                        </span>
                        <span className="ml-2 capitalize">{slot.status}</span>
                        {slot.status === 'available' && new Date(slot.start_time) > new Date() && (
                          <button
                            onClick={() => handleBook(slot)}
                            disabled={bookingSlotId !== null}
                            className="ml-3 bg-green-600 text-white text-xs px-2 py-1 rounded hover:bg-green-700 disabled:opacity-50"
                          >
                            {bookingSlotId === slot.id ? 'Booking...' : 'Book'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <p className="text-xs text-gray-500">
                Press Book on a free slot. It is held for you for 10 minutes.
              </p>
            </div>

            <div className="bg-white rounded-lg shadow p-6 mt-6">
              <h3 className="text-lg font-bold mb-3">Reviews</h3>

              {reviewData && reviewData.count === 0 && (
                <p className="text-gray-500">
                  No reviews yet. Players can review a facility after their booking.
                </p>
              )}

              {reviewData && reviewData.count > 0 && (
                <div>
                  <p className="mb-4">
                    <Stars value={reviewData.average} />{' '}
                    <span className="font-medium">{reviewData.average.toFixed(1)}</span>{' '}
                    <span className="text-gray-500 text-sm">
                      ({reviewData.count} {reviewData.count === 1 ? 'review' : 'reviews'})
                    </span>
                  </p>
                  {reviewData.reviews.map((r) => (
                    <div key={r.id} className="border-t border-gray-100 py-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">{r.player_name}</p>
                        <p className="text-xs text-gray-500">{dayLabel(r.created_at)}</p>
                      </div>
                      <Stars value={r.rating} />
                      {r.comment && <p className="text-sm text-gray-700 mt-1">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default FacilityDetails;
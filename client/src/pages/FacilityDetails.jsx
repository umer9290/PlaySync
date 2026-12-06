import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addDarkTiles, enableMapGestures, redIcon } from '../components/mapTheme';
import { apiRequest, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from '../components/ConfirmDialog';
import FacilityArt from '../components/FacilityArt';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import Stars from '../components/Stars';

// look of each slot status
const slotLook = {
  available: 'border-line bg-white/[0.04] text-ink hover:border-brand-hot hover:bg-brand/10',
  booked: 'border-line-soft bg-white/[0.02] text-muted line-through opacity-60 cursor-not-allowed',
  held: 'border-amber-400/30 bg-amber-400/5 text-warn opacity-80 cursor-not-allowed',
  closed: 'border-line-soft bg-white/[0.02] text-muted opacity-50 cursor-not-allowed',
};

// small read-only map with one pin and the facility name next to it
function FacilityMap({ latitude, longitude, name }) {
  const mapDiv = useRef(null);

  useEffect(() => {
    const map = L.map(mapDiv.current).setView([latitude, longitude], 15);
    addDarkTiles(map);
    enableMapGestures(map);

    // the label is a plain text element so a facility name can never inject html
    const label = document.createElement('span');
    label.textContent = name;

    L.marker([latitude, longitude], { icon: redIcon })
      .bindTooltip(label, { permanent: true, direction: 'right' })
      .addTo(map);

    return () => map.remove();
  }, [latitude, longitude, name]);

  return (
    <div
      ref={mapDiv}
      className="relative z-0 w-full rounded-2xl border border-line overflow-hidden"
      style={{ height: '300px' }}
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
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [facility, setFacility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoIndex, setPhotoIndex] = useState(0);
  const [bookingSlotId, setBookingSlotId] = useState(null);
  const [bookError, setBookError] = useState('');
  const [reviewData, setReviewData] = useState(null);
  const [selected, setSelected] = useState(null); // the slot the player clicked
  const [confirming, setConfirming] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);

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

  // the player confirms the booking in the dialog
  async function handleBook(slot) {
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
      setConfirming(false);
      setSelected(null);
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

  const activeDay = days[Math.min(dayIndex, Math.max(days.length - 1, 0))];
  const photos = facility ? facility.photos : [];

  return (
    <main className="page">
      <Link to="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-soft hover:text-white transition-colors">
        <Icon name="arrow-left" className="w-4 h-4" /> Back to search
      </Link>

      {loading && (
        <div className="mt-5 grid lg:grid-cols-[1fr_380px] gap-8">
          <div>
            <div className="skeleton aspect-[16/8]" />
            <div className="skeleton h-9 w-1/2 mt-6" />
            <div className="skeleton h-5 w-1/3 mt-3" />
          </div>
          <div className="skeleton h-96" />
        </div>
      )}

      {error && (
        <div className="card p-12 text-center mt-5">
          <span className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/40 grid place-items-center mx-auto text-brand-hot">
            <Icon name="alert" className="w-8 h-8" />
          </span>
          <p className="text-2xl font-bold uppercase mt-4">{error}</p>
          <p className="text-muted mt-1">This facility may have been removed or is not available.</p>
          <Link to="/search" className="btn btn-primary mt-6">
            Browse facilities
          </Link>
        </div>
      )}

      {facility && (
        <div className="mt-5">
          {/* ---------- gallery ---------- */}
          <div className="grid gap-3">
            <div className="group relative rounded-3xl overflow-hidden border border-line aspect-[16/8] max-h-[480px] w-full bg-raised">
              {photos.length > 0 ? (
                <img
                  key={photoIndex}
                  src={API_URL + photos[photoIndex].url}
                  alt={facility.name}
                  className="absolute inset-0 w-full h-full object-cover pop-in"
                />
              ) : (
                <FacilityArt sports={facility.sports} seed={facility.id} showIcon={false} className="absolute inset-0 w-full h-full" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setPhotoIndex((photoIndex - 1 + photos.length) % photos.length)}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full grid place-items-center bg-black/60 backdrop-blur-md border border-white/15 text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-brand hover:border-brand transition-all"
                  >
                    <Icon name="arrow-left" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoIndex((photoIndex + 1) % photos.length)}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full grid place-items-center bg-black/60 backdrop-blur-md border border-white/15 text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-brand hover:border-brand transition-all"
                  >
                    <Icon name="arrow-right" className="w-5 h-5" />
                  </button>
                </>
              )}
              {photos.length > 1 && (
                <span className="absolute bottom-4 right-4 chip bg-black/60 backdrop-blur-md">
                  <Icon name="image" className="w-4 h-4" /> {photoIndex + 1} / {photos.length}
                </span>
              )}
            </div>
            {photos.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {photos.map((p, i) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setPhotoIndex(i)}
                    aria-label={'Show photo ' + (i + 1)}
                    className={
                      'shrink-0 rounded-xl overflow-hidden border-2 transition-all ' +
                      (i === photoIndex ? 'border-brand-hot' : 'border-transparent opacity-60 hover:opacity-100')
                    }
                  >
                    <img src={API_URL + p.url} alt="" className="w-28 h-20 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ---------- title ---------- */}
          <div className="mt-8">
            <div className="flex flex-wrap gap-2 mb-3">
              {facility.sports.map((s) => (
                <span key={s} className="chip">
                  <SportIcon sport={s} className="w-3.5 h-3.5 text-brand-hot" /> {s}
                </span>
              ))}
            </div>
            <h1 className="text-5xl sm:text-6xl font-extrabold uppercase leading-none">{facility.name}</h1>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-4 text-soft">
              <span className="flex items-center gap-2">
                <Icon name="pin" className="w-5 h-5 text-brand-hot" /> {facility.address}
              </span>
              {reviewData && reviewData.count > 0 && (
                <span className="flex items-center gap-2">
                  <Stars value={reviewData.average} />
                  <span className="font-semibold text-ink">{reviewData.average.toFixed(1)}</span>
                  <span className="text-muted">({reviewData.count})</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_390px] gap-8 mt-8 items-start">
            {/* ---------- booking panel (first on phones) ---------- */}
            <aside className="order-1 lg:order-2 lg:sticky lg:top-24">
              <div className="card p-6">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="label !mb-0">Price</p>
                    <p className="text-4xl font-extrabold font-display">
                      PKR {facility.price_per_slot.toLocaleString()}
                      <span className="text-base text-muted font-medium"> / slot</span>
                    </p>
                  </div>
                  <Icon name="ticket" className="w-9 h-9 text-brand-hot" />
                </div>

                <div className="border-t border-line my-5" />

                <h2 className="text-xl font-bold uppercase mb-3">Pick a slot</h2>

                {bookError && (
                  <div className="alert alert-error" role="alert">
                    <Icon name="alert" className="w-5 h-5 shrink-0" />
                    <span>{bookError}</span>
                  </div>
                )}

                {days.length === 0 ? (
                  <p className="text-muted text-sm">The owner has not added any upcoming slots yet.</p>
                ) : (
                  <>
                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
                      {days.map((d, i) => (
                        <button
                          type="button"
                          key={d.label}
                          onClick={() => setDayIndex(i)}
                          className={
                            'shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold border transition-all ' +
                            (activeDay === d
                              ? 'bg-brand border-brand text-white shadow-[0_6px_18px_-6px_#e11d2e]'
                              : 'border-line text-soft hover:text-white hover:border-[#4a4a55]')
                          }
                        >
                          {d.label.replace(/ \d{4}$/, '')}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-3">
                      {activeDay.slots.map((slot) => {
                        const bookable = slot.status === 'available' && new Date(slot.start_time) > new Date();
                        const isSelected = selected && selected.id === slot.id;
                        return (
                          <button
                            type="button"
                            key={slot.id}
                            disabled={!bookable}
                            onClick={() => setSelected(slot)}
                            aria-pressed={isSelected}
                            className={
                              'rounded-xl border px-3 py-2.5 text-left text-sm transition-all ' +
                              (isSelected
                                ? 'border-brand-hot bg-brand/20 text-white shadow-[0_0_0_3px_rgba(255,51,71,0.18)]'
                                : bookable
                                  ? slotLook.available
                                  : slotLook[slot.status] || slotLook.closed)
                            }
                          >
                            <span className="block font-semibold">
                              {timeLabel(slot.start_time)} - {timeLabel(slot.end_time)}
                            </span>
                            <span className="block text-xs capitalize opacity-80">
                              {bookable ? 'Available' : slot.status === 'available' ? 'Past' : slot.status}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-xs text-muted mt-3 flex items-center gap-1.5">
                      <Icon name="clock" className="w-3.5 h-3.5" /> A booked slot is held for you for 10 minutes.
                    </p>

                    <button
                      type="button"
                      disabled={!selected || bookingSlotId !== null}
                      onClick={() => setConfirming(true)}
                      className="btn btn-primary btn-lg w-full mt-5"
                    >
                      <Icon name="ticket" className="w-5 h-5" />
                      {selected ? 'Book now' : 'Select a slot'}
                    </button>
                  </>
                )}
              </div>
            </aside>

            {/* ---------- details ---------- */}
            <div className="order-2 lg:order-1 grid gap-6 min-w-0">
              {facility.description && (
                <section className="card p-6">
                  <h2 className="text-2xl font-bold uppercase mb-3">About this facility</h2>
                  <p className="text-soft leading-relaxed whitespace-pre-line">{facility.description}</p>
                </section>
              )}

              <section className="card p-6">
                <h2 className="text-2xl font-bold uppercase mb-4">Sports offered</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {facility.sports.map((s) => (
                    <div key={s} className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-4 py-3">
                      <span className="w-9 h-9 rounded-lg bg-brand/15 text-brand-hot grid place-items-center">
                        <SportIcon sport={s} className="w-5 h-5" />
                      </span>
                      <span className="font-semibold text-sm">{s}</span>
                    </div>
                  ))}
                </div>
              </section>

              {facility.latitude !== null && facility.longitude !== null && (
                <section className="card p-6">
                  <h2 className="text-2xl font-bold uppercase mb-4">Location</h2>
                  <FacilityMap latitude={facility.latitude} longitude={facility.longitude} name={facility.name} />
                </section>
              )}

              <section className="card p-6">
                <h2 className="text-2xl font-bold uppercase mb-4">Reviews</h2>

                {reviewData && reviewData.count === 0 && (
                  <p className="text-muted">
                    No reviews yet. Players can review a facility after their booking.
                  </p>
                )}

                {reviewData && reviewData.count > 0 && (
                  <div>
                    <div className="flex items-center gap-4 mb-4">
                      <span className="text-5xl font-extrabold font-display">{reviewData.average.toFixed(1)}</span>
                      <div>
                        <Stars value={reviewData.average} />
                        <p className="text-sm text-muted">
                          {reviewData.count} {reviewData.count === 1 ? 'review' : 'reviews'}
                        </p>
                      </div>
                    </div>
                    {reviewData.reviews.map((r) => (
                      <div key={r.id} className="border-t border-line py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-hot to-brand-deep grid place-items-center text-xs font-bold">
                              {String(r.player_name || '?').slice(0, 1).toUpperCase()}
                            </span>
                            <p className="text-sm font-semibold">{r.player_name}</p>
                          </div>
                          <p className="text-xs text-muted">{dayLabel(r.created_at)}</p>
                        </div>
                        <div className="mt-2">
                          <Stars value={r.rating} />
                        </div>
                        {r.comment && <p className="text-sm text-soft mt-1.5">{r.comment}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirming && Boolean(selected) && Boolean(facility)}
        title="Confirm your booking"
        confirmText="Book now"
        busy={bookingSlotId !== null}
        onCancel={() => setConfirming(false)}
        onConfirm={() => handleBook(selected)}
      >
        {selected && facility && (
          <>
            <p className="font-semibold text-ink">{facility.name}</p>
            <p>
              {dayLabel(selected.start_time)}, {timeLabel(selected.start_time)} - {timeLabel(selected.end_time)}
            </p>
            <p className="mt-2">
              Total: <span className="text-ink font-bold">PKR {facility.price_per_slot.toLocaleString()}</span>. The slot
              is held for 10 minutes while you pay.
            </p>
          </>
        )}
      </ConfirmDialog>
    </main>
  );
}

export default FacilityDetails;

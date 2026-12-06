import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import FacilitiesMap from '../components/FacilitiesMap';
import FacilityCard, { FacilityCardSkeleton } from '../components/FacilityCard';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';

function SearchFacilities() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // the home page can send us here with ?q=...&sport=...
  const [keyword, setKeyword] = useState(searchParams.get('q') || '');
  const [sport, setSport] = useState(searchParams.get('sport') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [radius, setRadius] = useState('10');
  const [location, setLocation] = useState(null); // { lat, lng } once the player shares it
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [sportOptions, setSportOptions] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // login expired -> back to login, otherwise show the message
  function handleError(err) {
    if (err.status === 401) {
      logout();
      navigate('/login');
      return;
    }
    setError(err.message);
  }

  // loc is passed in because the location state is not updated yet right after we set it.
  // over lets a button search with new values before the state has updated
  async function runSearch(loc, over = {}) {
    setError('');
    setLoading(true);

    const k = over.keyword !== undefined ? over.keyword : keyword;
    const sp = over.sport !== undefined ? over.sport : sport;
    const min = over.minPrice !== undefined ? over.minPrice : minPrice;
    const max = over.maxPrice !== undefined ? over.maxPrice : maxPrice;

    const params = new URLSearchParams();
    if (k.trim()) params.append('q', k.trim());
    if (sp) params.append('sport', sp);
    if (min !== '') params.append('min_price', min);
    if (max !== '') params.append('max_price', max);
    if (loc) {
      params.append('lat', loc.lat);
      params.append('lng', loc.lng);
      if (radius !== '') params.append('radius_km', radius);
    }

    try {
      const data = await apiRequest('/api/search/facilities?' + params.toString());
      setFacilities(data.facilities);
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
    setFiltersOpen(false);
    runSearch(location);
  }

  function pickSport(s) {
    setSport(s);
    runSearch(location, { sport: s });
  }

  function resetFilters() {
    setKeyword('');
    setSport('');
    setMinPrice('');
    setMaxPrice('');
    runSearch(location, { keyword: '', sport: '', minPrice: '', maxPrice: '' });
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

  const hasFilters = keyword.trim() !== '' || sport !== '' || minPrice !== '' || maxPrice !== '';

  return (
    <main className="page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Find a facility</h1>
          <p className="page-sub">Search courts and grounds, check free slots and book in seconds.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="btn btn-ghost lg:hidden"
          >
            <Icon name="filter" className="w-4 h-4" /> Filters
          </button>
          <div className="inline-flex p-1 rounded-xl bg-surface border border-line" role="group" aria-label="View">
            <button
              type="button"
              onClick={() => setShowMap(false)}
              aria-pressed={!showMap}
              className={
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ' +
                (!showMap ? 'bg-brand text-white shadow-[0_6px_18px_-6px_#e11d2e]' : 'text-soft hover:text-white')
              }
            >
              <Icon name="list" className="w-4 h-4" /> List
            </button>
            <button
              type="button"
              onClick={() => setShowMap(true)}
              aria-pressed={showMap}
              className={
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ' +
                (showMap ? 'bg-brand text-white shadow-[0_6px_18px_-6px_#e11d2e]' : 'text-soft hover:text-white')
              }
            >
              <Icon name="map" className="w-4 h-4" /> Map
            </button>
          </div>
        </div>
      </div>

      {/* sport pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 -mx-1 px-1 mb-4">
        <button
          type="button"
          onClick={() => pickSport('')}
          className={
            'chip !px-4 !py-2 shrink-0 transition-all ' +
            (sport === '' ? '!bg-brand !border-brand !text-white' : 'hover:!border-[#4a4a55] hover:text-white')
          }
        >
          All sports
        </button>
        {sportOptions.map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => pickSport(s)}
            className={
              'chip !px-4 !py-2 shrink-0 transition-all ' +
              (sport === s ? '!bg-brand !border-brand !text-white' : 'hover:!border-[#4a4a55] hover:text-white')
            }
          >
            <SportIcon sport={s} className="w-4 h-4" /> {s}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-6 items-start">
        {/* ---------- filter panel ---------- */}
        <form
          onSubmit={handleSubmit}
          className={'card p-5 lg:sticky lg:top-24 ' + (filtersOpen ? 'block' : 'hidden lg:block')}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold uppercase flex items-center gap-2">
              <Icon name="filter" className="w-5 h-5 text-brand-hot" /> Filters
            </h2>
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="link text-xs">
                Reset
              </button>
            )}
          </div>

          <label className="label">Name or area</label>
          <div className="relative mb-4">
            <Icon name="search" className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Name or area"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="input pl-11"
            />
          </div>

          <label className="label">Sport</label>
          <select value={sport} onChange={(e) => setSport(e.target.value)} className="input mb-4">
            <option value="">All sports</option>
            {sportOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="label">Price per slot (PKR)</label>
          <div className="grid grid-cols-2 gap-2 mb-5">
            <input
              type="number"
              min="0"
              placeholder="Min"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="input"
            />
            <input
              type="number"
              min="0"
              placeholder="Max"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="input"
            />
          </div>

          <label className="label">Distance</label>
          <div className="mb-5">
            {!location ? (
              <button
                type="button"
                onClick={handleUseLocation}
                disabled={locating}
                className="btn btn-ghost btn-sm w-full"
              >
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
                <p className="text-xs text-muted">
                  Facilities without a map location are not shown while you search by distance.
                </p>
              </div>
            )}
            {locationNotice && <p className="text-sm text-bad mt-2">{locationNotice}</p>}
          </div>

          <button type="submit" className="btn btn-primary w-full btn-lg">
            <Icon name="search" className="w-5 h-5" /> Search
          </button>
        </form>

        {/* ---------- results ---------- */}
        <section className="min-w-0">
          {error && (
            <div className="alert alert-error" role="alert">
              <Icon name="alert" className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between mb-4 min-h-6">
            <p className="text-sm text-muted">
              {!loading && facilities.length > 0
                ? facilities.length + (facilities.length === 1 ? ' facility found' : ' facilities found')
                : ''}
            </p>
          </div>

          {showMap && (
            <div className="mb-6">
              <FacilitiesMap
                facilities={facilities}
                userLocation={location}
                onOpen={(id) => navigate('/facilities/' + id + '/view')}
              />
            </div>
          )}

          {loading && (
            <div className={showMap ? 'grid gap-5' : 'grid sm:grid-cols-2 xl:grid-cols-3 gap-5'}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <FacilityCardSkeleton key={n} layout={showMap ? 'row' : 'grid'} />
              ))}
            </div>
          )}

          {!loading && !error && facilities.length === 0 && (
            <div className="card p-12 text-center">
              <span className="w-16 h-16 rounded-2xl bg-white/5 border border-line grid place-items-center mx-auto text-muted">
                <Icon name="search" className="w-8 h-8" />
              </span>
              <p className="text-2xl font-bold uppercase mt-4">No facilities found</p>
              <p className="text-muted mt-1">Try a different word, sport or price range.</p>
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="btn btn-ghost mt-5">
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!loading && facilities.length > 0 && (
            <div className={showMap ? 'grid gap-5' : 'grid sm:grid-cols-2 xl:grid-cols-3 gap-5'}>
              {facilities.map((f) => (
                <FacilityCard key={f.id} facility={f} layout={showMap ? 'row' : 'grid'} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default SearchFacilities;

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import FacilitiesMap from '../components/FacilitiesMap';
import NotificationBell from '../components/NotificationBell';
import Stars from '../components/Stars';

function SearchFacilities() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [keyword, setKeyword] = useState('');
  const [sport, setSport] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [radius, setRadius] = useState('10');
  const [location, setLocation] = useState(null); // { lat, lng } once the player shares it
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
    const [showMap, setShowMap] = useState(false);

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

  // loc is passed in because the location state is not updated yet right after we set it
  async function runSearch(loc) {
    setError('');
    setLoading(true);

    const params = new URLSearchParams();
    if (keyword.trim()) params.append('q', keyword.trim());
    if (sport) params.append('sport', sport);
    if (minPrice !== '') params.append('min_price', minPrice);
    if (maxPrice !== '') params.append('max_price', maxPrice);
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

  function handleLogout() {
    logout();
    navigate('/login');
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
        <h2 className="text-2xl font-bold mb-4">Find a facility</h2>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            <input
              type="text"
              placeholder="Name or area"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="sm:col-span-2 border border-gray-300 rounded px-3 py-2"
            />
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              className="border border-gray-300 rounded px-3 py-2"
            >
              <option value="">All sports</option>
              {sportOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <input
              type="number"
              min="0"
              placeholder="Min price (PKR)"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="border border-gray-300 rounded px-3 py-2"
            />
            <input
              type="number"
              min="0"
              placeholder="Max price (PKR)"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="border border-gray-300 rounded px-3 py-2"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-3">
            {!location ? (
              <button
                type="button"
                onClick={handleUseLocation}
                disabled={locating}
                className="text-sm bg-gray-200 px-3 py-2 rounded hover:bg-gray-300 disabled:opacity-50"
              >
                {locating ? 'Finding you...' : 'Use my location'}
              </button>
            ) : (
              <>
                <span className="text-sm text-green-700 font-medium">Using your location</span>
                <select
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  className="text-sm border border-gray-300 rounded px-2 py-1"
                >
                  <option value="">Any distance</option>
                  <option value="2">Within 2 km</option>
                  <option value="5">Within 5 km</option>
                  <option value="10">Within 10 km</option>
                  <option value="25">Within 25 km</option>
                  <option value="50">Within 50 km</option>
                </select>
                <button
                  type="button"
                  onClick={handleClearLocation}
                  className="text-sm text-red-600 font-medium"
                >
                  Clear location
                </button>
              </>
            )}
          </div>
          {location && (
            <p className="text-xs text-gray-500 mb-3">
              Facilities without a map location are not shown while you search by distance.
            </p>
          )}
          {locationNotice && <p className="text-sm text-red-600 mb-3">{locationNotice}</p>}

          <button
            type="submit"
            className="bg-green-600 text-white px-6 py-2 rounded font-medium hover:bg-green-700"
          >
            Search
          </button>
        </form>

        {error && (
          <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && facilities.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center">
            <p className="text-lg font-medium mb-1">No facilities found</p>
            <p className="text-gray-500">Try a different word, sport or price range.</p>
          </div>
        )}

        <div className="flex items-center justify-between mb-3">
          <p className="text-sm text-gray-600">
            {!loading && facilities.length > 0 ? facilities.length + ' found' : ''}
          </p>
          <button
            type="button"
            onClick={() => setShowMap(!showMap)}
            className="text-sm text-green-700 font-medium"
          >
            {showMap ? 'Hide map' : 'Show map'}
          </button>
        </div>

        {showMap && (
          <FacilitiesMap
            facilities={facilities}
            userLocation={location}
            onOpen={(id) => navigate('/facilities/' + id + '/view')}
          />
        )}

        <div className="space-y-4">
          {facilities.map((f) => (
            <div key={f.id} className="bg-white rounded-lg shadow flex flex-col sm:flex-row overflow-hidden">
              {f.photos.length > 0 && (
                <img
                  src={API_URL + f.photos[0].url}
                  alt={f.name}
                  className="w-full sm:w-48 h-40 object-cover"
                />
              )}
              <div className="p-4 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold">{f.name}</h3>
                  {f.distance_km !== null && (
                    <span className="text-xs font-medium px-2 py-1 rounded bg-blue-100 text-blue-800">
                      {f.distance_km} km away
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600">{f.address}</p>
                <p className="text-sm mt-1">PKR {f.price_per_slot.toLocaleString()} per slot</p>
                {f.review_count > 0 ? (
                  <p className="text-sm mt-1">
                    <Stars value={f.avg_rating} /> {f.avg_rating.toFixed(1)}{' '}
                    <span className="text-gray-500">
                      ({f.review_count} {f.review_count === 1 ? 'review' : 'reviews'})
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-gray-500 mt-1">No reviews yet</p>
                )}
                <div className="flex flex-wrap gap-1 mt-2">
                  {f.sports.map((s) => (
                    <span key={s} className="text-xs bg-gray-100 px-2 py-1 rounded">
                      {s}
                    </span>
                  ))}
                </div>
                <Link
                  to={'/facilities/' + f.id + '/view'}
                  className="inline-block mt-3 text-sm text-green-700 font-medium"
                >
                  View details and slots
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default SearchFacilities;
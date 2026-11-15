import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest, apiForm, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';

const MAX_PHOTOS = 10;
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

// checks the chosen photos before we send them
function checkFiles(files, alreadySaved) {
  for (const f of files) {
    if (f.type !== 'image/jpeg' && f.type !== 'image/png') {
      return f.name + ' is not a JPEG or PNG image';
    }
    if (f.size > MAX_SIZE) {
      return f.name + ' is bigger than 5 MB';
    }
  }
  if (alreadySaved + files.length > MAX_PHOTOS) {
    return 'A facility can have at most ' + MAX_PHOTOS + ' photos';
  }
  return '';
}

// one form for both "add facility" and "edit facility"
function FacilityForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [allSports, setAllSports] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState('');
  const [sports, setSports] = useState([]);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [photos, setPhotos] = useState([]); // photos already saved (edit mode)
  const [newFiles, setNewFiles] = useState([]); // photos chosen in add mode
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(isEdit);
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

  useEffect(() => {
    async function load() {
      try {
        const sportsData = await apiRequest('/api/facilities/sports');
        setAllSports(sportsData.sports);

        if (isEdit) {
          const data = await apiRequest('/api/facilities/' + id);
          const f = data.facility;
          setName(f.name);
          setDescription(f.description || '');
          setAddress(f.address);
          setPrice(String(f.price_per_slot));
          setSports(f.sports);
          setLatitude(f.latitude === null ? '' : String(f.latitude));
          setLongitude(f.longitude === null ? '' : String(f.longitude));
          setPhotos(f.photos);
        }
      } catch (err) {
        handleError(err);
      } finally {
        setLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function toggleSport(sport) {
    if (sports.includes(sport)) {
      setSports(sports.filter((s) => s !== sport));
    } else {
      setSports([...sports, sport]);
    }
  }

  // add mode: remember the chosen photos until the form is saved
  function handleChoosePhotos(e) {
    const chosen = Array.from(e.target.files);
    const problem = checkFiles(chosen, 0);
    if (problem) {
      setError(problem);
      e.target.value = '';
      return;
    }
    setError('');
    setNewFiles(chosen);
  }

  // edit mode: upload more photos straight away
  async function handleAddPhotos(e) {
    const chosen = Array.from(e.target.files);
    e.target.value = '';
    if (chosen.length === 0) return;

    const problem = checkFiles(chosen, photos.length);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setNotice('');

    const form = new FormData();
    chosen.forEach((f) => form.append('photos', f));
    try {
      const data = await apiForm('/api/facilities/' + id + '/photos', 'POST', form);
      setPhotos(data.facility.photos);
      if (data.rejected.length > 0) {
        setNotice('Some files were not added: ' + data.rejected.join(', '));
      }
    } catch (err) {
      handleError(err);
    }
  }

  async function handleRemovePhoto(photoId) {
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/api/facilities/' + id + '/photos/' + photoId, 'DELETE');
      setPhotos(data.facility.photos);
    } catch (err) {
      handleError(err);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!name.trim() || !address.trim() || price === '') {
      setError('Please fill in the name, address and price');
      return;
    }
    if (sports.length === 0) {
      setError('Choose at least one sport');
      return;
    }
    if (!isEdit && newFiles.length === 0) {
      setError('Add at least one photo');
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        await apiRequest('/api/facilities/' + id, 'PUT', {
          name,
          description,
          address,
          pricePerSlot: price,
          sports,
          latitude: latitude === '' ? null : latitude,
          longitude: longitude === '' ? null : longitude,
        });
      } else {
        const form = new FormData();
        form.append('name', name);
        form.append('description', description);
        form.append('address', address);
        form.append('pricePerSlot', price);
        sports.forEach((s) => form.append('sports', s));
        if (latitude !== '') form.append('latitude', latitude);
        if (longitude !== '') form.append('longitude', longitude);
        newFiles.forEach((f) => form.append('photos', f));
        await apiForm('/api/facilities', 'POST', form);
      }
      navigate('/my-facilities');
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 p-8 text-gray-500">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <Link to="/my-facilities" className="text-sm text-green-700 font-medium">
          &larr; Back to My Facilities
        </Link>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-8 mt-4">
          <h1 className="text-2xl font-bold mb-6">{isEdit ? 'Edit facility' : 'Add facility'}</h1>

          {error && (
            <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>
          )}
          {notice && (
            <div className="bg-yellow-100 text-yellow-800 text-sm p-3 rounded mb-4">{notice}</div>
          )}

          <label className="block text-sm font-medium mb-1">Facility name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
          />

          <label className="block text-sm font-medium mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
          />

          <label className="block text-sm font-medium mb-1">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
          />

          <label className="block text-sm font-medium mb-1">Price per slot (PKR)</label>
          <input
            type="number"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
          />

          <p className="text-sm font-medium mb-2">Sports</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
            {allSports.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sports.includes(s)}
                  onChange={() => toggleSport(s)}
                />
                {s}
              </label>
            ))}
          </div>

          <p className="text-sm font-medium mb-1">Map position (optional)</p>
          <div className="grid grid-cols-2 gap-4 mb-1">
            <input
              type="number"
              step="any"
              placeholder="Latitude"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="border border-gray-300 rounded px-3 py-2"
            />
            <input
              type="number"
              step="any"
              placeholder="Longitude"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="border border-gray-300 rounded px-3 py-2"
            />
          </div>
          <p className="text-xs text-gray-500 mb-4">
            You can leave this empty and add it later. A map picker is coming.
          </p>

          <p className="text-sm font-medium mb-2">Photos</p>
          {isEdit ? (
            <div className="mb-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
                {photos.map((p) => (
                  <div key={p.id} className="relative">
                    <img
                      src={API_URL + p.url}
                      alt=""
                      className="w-full h-28 object-cover rounded"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(p.id)}
                      disabled={photos.length <= 1}
                      className="absolute top-1 right-1 bg-white text-xs px-2 py-1 rounded shadow disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png"
                onChange={handleAddPhotos}
                className="text-sm"
              />
              <p className="text-xs text-gray-500 mt-1">
                JPEG or PNG, up to 5 MB each, at most 10 photos. At least one must stay.
              </p>
            </div>
          ) : (
            <div className="mb-6">
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png"
                onChange={handleChoosePhotos}
                className="text-sm"
              />
              <p className="text-xs text-gray-500 mt-1">
                At least one photo. JPEG or PNG, up to 5 MB each, at most 10 photos.
              </p>
              {newFiles.length > 0 && (
                <ul className="text-sm text-gray-700 mt-2 list-disc list-inside">
                  {newFiles.map((f) => (
                    <li key={f.name + f.size}>{f.name}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-green-600 text-white py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add facility'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default FacilityForm;
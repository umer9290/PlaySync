import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest, apiForm, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import MapPicker from '../components/MapPicker';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { BackLink, ErrorAlert, NoticeAlert, ListSkeleton } from '../components/ui';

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
    return (
      <main className="page page-form">
        <ListSkeleton rows={2} height="h-64" />
      </main>
    );
  }

  return (
    <main className="page page-form">
      <Link to="/my-facilities">
        <BackLink>Back to my facilities</BackLink>
      </Link>

      <h1 className="page-title mt-4">{isEdit ? 'Edit facility' : 'Add facility'}</h1>
      <p className="page-sub mb-8">
        {isEdit ? 'Update your venue details, photos and location.' : 'Tell players about your venue. An admin approves it before it goes live.'}
      </p>

      <form onSubmit={handleSubmit} className="grid gap-6">
        <ErrorAlert>{error}</ErrorAlert>
        <NoticeAlert>{notice}</NoticeAlert>

        <section className="card p-6 sm:p-7">
          <h2 className="text-2xl font-bold uppercase mb-5">Basic details</h2>

          <label className="label">Facility name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Karachi Arena Futsal"
            className="input mb-4"
          />

          <label className="label">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Facilities, parking, changing rooms, opening hours..."
            className="input mb-4"
          />

          <label className="label">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, area, city"
            className="input mb-4"
          />

          <label className="label">Price per slot (PKR)</label>
          <input
            type="number"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="e.g. 4500"
            className="input"
          />
        </section>

        <section className="card p-6 sm:p-7">
          <h2 className="text-2xl font-bold uppercase mb-5">Sports</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {allSports.map((s) => {
              const on = sports.includes(s);
              return (
                <label
                  key={s}
                  className={
                    'flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-all select-none ' +
                    (on
                      ? 'border-brand-hot bg-brand/15 shadow-[0_0_0_3px_rgba(255,51,71,0.12)]'
                      : 'border-line bg-white/[0.03] hover:border-[#4a4a55]')
                  }
                >
                  <input type="checkbox" checked={on} onChange={() => toggleSport(s)} className="sr-only" />
                  <SportIcon sport={s} className={'w-5 h-5 ' + (on ? 'text-brand-hot' : 'text-muted')} />
                  <span className="text-sm font-semibold">{s}</span>
                  {on && <Icon name="check" className="w-4 h-4 ml-auto text-brand-hot" />}
                </label>
              );
            })}
          </div>
        </section>

        <section className="card p-6 sm:p-7">
          <h2 className="text-2xl font-bold uppercase mb-1">Location on the map</h2>
          <p className="text-sm text-muted mb-4">Optional. Players can find you by distance when a pin is set.</p>
          <MapPicker
            latitude={latitude}
            longitude={longitude}
            address={address}
            onChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
        </section>

        <section className="card p-6 sm:p-7">
          <h2 className="text-2xl font-bold uppercase mb-5">Photos</h2>
          {isEdit ? (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                {photos.map((p) => (
                  <div key={p.id} className="relative group rounded-xl overflow-hidden border border-line">
                    <img src={API_URL + p.url} alt="" className="w-full h-32 object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(p.id)}
                      disabled={photos.length <= 1}
                      className="absolute top-2 right-2 btn btn-sm btn-danger !bg-black/70 backdrop-blur-md"
                    >
                      <Icon name="trash" className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
              <input type="file" multiple accept="image/jpeg,image/png" onChange={handleAddPhotos} className="text-sm" />
              <p className="text-xs text-muted mt-2">
                JPEG or PNG, up to 5 MB each, at most 10 photos. At least one must stay.
              </p>
            </div>
          ) : (
            <div>
              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line hover:border-brand-hot/70 bg-white/[0.02] px-4 py-10 cursor-pointer transition-colors text-center">
                <Icon name="image" className="w-9 h-9 text-brand-hot" />
                <span className="font-semibold">Click to choose photos</span>
                <span className="text-xs text-muted">
                  At least one photo. JPEG or PNG, up to 5 MB each, at most 10 photos.
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png"
                  onChange={handleChoosePhotos}
                  className="sr-only"
                />
              </label>
              {newFiles.length > 0 && (
                <ul className="mt-4 grid gap-2">
                  {newFiles.map((f) => (
                    <li
                      key={f.name + f.size}
                      className="flex items-center gap-2 text-sm text-soft rounded-lg bg-white/[0.03] border border-line px-3 py-2"
                    >
                      <Icon name="check-circle" className="w-4 h-4 text-ok" /> {f.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <button type="submit" disabled={saving} className="btn btn-primary btn-lg w-full">
          {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add facility'}
        </button>
      </form>
    </main>
  );
}

export default FacilityForm;

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, API_URL } from '../api';
import { useAuth } from '../context/AuthContext';

const statusStyles = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  blocked: 'bg-gray-200 text-gray-800',
};

const filters = ['pending', 'approved', 'rejected', 'blocked', 'all'];

function AdminFacilities() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('pending');
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // while the admin is typing a reason: { id, status }
  const [acting, setActing] = useState(null);
  const [reason, setReason] = useState('');

  // login expired -> back to login, otherwise show the message
  function handleError(err) {
    if (err.status === 401) {
      logout();
      navigate('/login');
      return;
    }
    setError(err.message);
  }

  async function loadFacilities(which) {
    setLoading(true);
    try {
      const path =
        which === 'all' ? '/api/admin/facilities' : '/api/admin/facilities?status=' + which;
      const data = await apiRequest(path);
      setFacilities(data.facilities);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFacilities(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  async function changeStatus(id, status, why) {
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/facilities/' + id + '/status', 'PATCH', {
        status: status,
        reason: why,
      });
      setActing(null);
      setReason('');
      setNotice('Facility ' + status);
      await loadFacilities(filter);
    } catch (err) {
      handleError(err);
    }
  }

  // approving needs no reason, rejecting and blocking do
  function startAction(id, status) {
    setError('');
    setNotice('');
    if (status === 'approved') {
      changeStatus(id, 'approved', '');
    } else {
      setActing({ id: id, status: status });
      setReason('');
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
            <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold text-green-700">PlaySync Admin</h1>
            <nav className="flex gap-4 text-sm font-medium">
              <Link to="/admin/facilities" className="text-green-700">
                Facilities
              </Link>
              <Link to="/admin/users" className="text-gray-600">
                Users
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-4">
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
        <h2 className="text-2xl font-bold mb-4">Facilities</h2>

        <div className="flex flex-wrap gap-2 mb-6">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={
                'px-3 py-1 rounded text-sm font-medium capitalize ' +
                (filter === f ? 'bg-green-600 text-white' : 'bg-white text-gray-700 shadow')
              }
            >
              {f}
            </button>
          ))}
        </div>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {notice && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{notice}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && facilities.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center text-gray-500">
            No {filter === 'all' ? '' : filter} facilities
          </div>
        )}

        <div className="space-y-4">
          {facilities.map((f) => (
            <div
              key={f.id}
              className="bg-white rounded-lg shadow flex flex-col sm:flex-row overflow-hidden"
            >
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
                  <span
                    className={
                      'text-xs font-medium px-2 py-1 rounded capitalize ' +
                      (statusStyles[f.approval_status] || '')
                    }
                  >
                    {f.approval_status}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{f.address}</p>
                <p className="text-sm mt-1">PKR {f.price_per_slot.toLocaleString()} per slot</p>
                <p className="text-sm text-gray-600 mt-1">
                  Owner: {f.owner.full_name} ({f.owner.email})
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {f.sports.map((s) => (
                    <span key={s} className="text-xs bg-gray-100 px-2 py-1 rounded">
                      {s}
                    </span>
                  ))}
                </div>
                {f.decision_reason && (
                  <p className="text-sm text-red-700 mt-2">Reason: {f.decision_reason}</p>
                )}

                {acting && acting.id === f.id ? (
                  <div className="mt-3">
                    <label className="block text-sm font-medium mb-1">
                      Reason for {acting.status === 'rejected' ? 'rejecting' : 'blocking'}
                    </label>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                      className="w-full border border-gray-300 rounded px-3 py-2 text-sm"
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={() => changeStatus(f.id, acting.status, reason)}
                        className="bg-red-600 text-white text-sm px-3 py-1 rounded"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setActing(null)}
                        className="bg-gray-200 text-sm px-3 py-1 rounded"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 mt-3">
                    {f.approval_status === 'pending' && (
                      <>
                        <button
                          onClick={() => startAction(f.id, 'approved')}
                          className="bg-green-600 text-white text-sm px-3 py-1 rounded"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => startAction(f.id, 'rejected')}
                          className="bg-red-600 text-white text-sm px-3 py-1 rounded"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {f.approval_status === 'approved' && (
                      <button
                        onClick={() => startAction(f.id, 'blocked')}
                        className="bg-gray-800 text-white text-sm px-3 py-1 rounded"
                      >
                        Block
                      </button>
                    )}
                    {f.approval_status === 'rejected' && (
                      <button
                        onClick={() => startAction(f.id, 'approved')}
                        className="bg-green-600 text-white text-sm px-3 py-1 rounded"
                      >
                        Approve
                      </button>
                    )}
                    {f.approval_status === 'blocked' && (
                      <button
                        onClick={() => startAction(f.id, 'approved')}
                        className="bg-green-600 text-white text-sm px-3 py-1 rounded"
                      >
                        Reinstate
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default AdminFacilities;
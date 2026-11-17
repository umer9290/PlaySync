import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

const statusStyles = {
  active: 'bg-green-100 text-green-800',
  suspended: 'bg-red-100 text-red-800',
};

function AdminUsers() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // the user whose suspension reason is being typed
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

  async function loadUsers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (appliedSearch) params.set('search', appliedSearch);
      if (role) params.set('role', role);
      if (status) params.set('status', status);
      const query = params.toString();
      const data = await apiRequest('/api/admin/users' + (query ? '?' + query : ''));
      setUsers(data.users);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedSearch, role, status]);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  function handleSearch(e) {
    e.preventDefault();
    setAppliedSearch(search.trim());
  }

  async function changeStatus(id, newStatus, why) {
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/users/' + id + '/status', 'PATCH', {
        status: newStatus,
        reason: why,
      });
      setActing(null);
      setReason('');
      setNotice(newStatus === 'suspended' ? 'User suspended' : 'User reactivated');
      await loadUsers();
    } catch (err) {
      handleError(err);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold text-green-700">PlaySync Admin</h1>
            <nav className="flex gap-4 text-sm font-medium">
              <Link to="/admin/facilities" className="text-gray-600">
                Facilities
              </Link>
              <Link to="/admin/users" className="text-green-700">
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
        <h2 className="text-2xl font-bold mb-4">Users</h2>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2 mb-6">
          <input
            type="text"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 flex-1 min-w-48 bg-white"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 bg-white"
          >
            <option value="">All roles</option>
            <option value="player">Players</option>
            <option value="owner">Owners</option>
            <option value="admin">Admins</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 bg-white"
          >
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <button
            type="submit"
            className="bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700"
          >
            Search
          </button>
        </form>

        {error && <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">{error}</div>}
        {notice && (
          <div className="bg-green-100 text-green-800 text-sm p-3 rounded mb-4">{notice}</div>
        )}

        {loading && <p className="text-gray-500">Loading...</p>}

        {!loading && !error && users.length === 0 && (
          <div className="bg-white rounded-lg shadow p-10 text-center text-gray-500">
            No users found
          </div>
        )}

        <div className="space-y-3">
          {users.map((u) => (
            <div key={u.id} className="bg-white rounded-lg shadow p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{u.full_name}</p>
                  <p className="text-sm text-gray-600">{u.email}</p>
                  <p className="text-xs text-gray-500 mt-1 capitalize">
                    {u.role} &middot; joined {new Date(u.created_at).toLocaleDateString('en-GB')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={
                      'text-xs font-medium px-2 py-1 rounded capitalize ' +
                      (statusStyles[u.status] || '')
                    }
                  >
                    {u.status}
                  </span>
                  {u.role !== 'admin' && u.status === 'active' && (
                    <button
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setActing(u.id);
                        setReason('');
                      }}
                      className="bg-red-600 text-white text-sm px-3 py-1 rounded"
                    >
                      Suspend
                    </button>
                  )}
                  {u.role !== 'admin' && u.status === 'suspended' && (
                    <button
                      onClick={() => changeStatus(u.id, 'active', '')}
                      className="bg-green-600 text-white text-sm px-3 py-1 rounded"
                    >
                      Reactivate
                    </button>
                  )}
                </div>
              </div>

              {acting === u.id && (
                <div className="mt-3">
                  <label className="block text-sm font-medium mb-1">Reason for suspending</label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => changeStatus(u.id, 'suspended', reason)}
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
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default AdminUsers;
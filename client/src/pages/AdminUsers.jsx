import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import { useToastOn } from '../toast';
import { PageHeader, EmptyState, ErrorAlert, ListSkeleton, StatusBadge } from '../components/ui';

function AdminUsers() {
  const { logout } = useAuth();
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

  useToastOn(notice);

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
    <main className="page">
      <PageHeader title="Users" subtitle="Search accounts and suspend or reactivate them." />

      <form onSubmit={handleSearch} className="card p-4 mb-6 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Icon name="search" className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-11"
          />
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="input !w-auto">
          <option value="">All roles</option>
          <option value="player">Players</option>
          <option value="owner">Owners</option>
          <option value="admin">Admins</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input !w-auto">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <button type="submit" className="btn btn-primary">
          <Icon name="search" className="w-4 h-4" /> Search
        </button>
      </form>

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={4} height="h-24" />}

      {!loading && !error && users.length === 0 && <EmptyState icon="users" title="No users found" />}

      <div className="grid gap-3">
        {users.map((u) => (
          <div key={u.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 min-w-0">
                <span className="w-11 h-11 rounded-full bg-gradient-to-br from-brand-hot to-brand-deep grid place-items-center font-bold shrink-0">
                  {String(u.full_name || '?').slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{u.full_name}</p>
                  <p className="text-sm text-soft truncate">{u.email}</p>
                  <p className="text-xs text-muted mt-0.5 capitalize">
                    {u.role} &middot; joined {new Date(u.created_at).toLocaleDateString('en-GB')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={u.status} />
                {u.role !== 'admin' && u.status === 'active' && (
                  <button
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setActing(u.id);
                      setReason('');
                    }}
                    className="btn btn-danger btn-sm"
                  >
                    Suspend
                  </button>
                )}
                {u.role !== 'admin' && u.status === 'suspended' && (
                  <button onClick={() => changeStatus(u.id, 'active', '')} className="btn btn-success btn-sm">
                    Reactivate
                  </button>
                )}
              </div>
            </div>

            {acting === u.id && (
              <div className="mt-4 pop-in">
                <label className="label">Reason for suspending</label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="input" />
                <div className="flex gap-2 mt-3">
                  <button onClick={() => changeStatus(u.id, 'suspended', reason)} className="btn btn-danger btn-sm">
                    Confirm
                  </button>
                  <button onClick={() => setActing(null)} className="btn btn-ghost btn-sm">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}

export default AdminUsers;

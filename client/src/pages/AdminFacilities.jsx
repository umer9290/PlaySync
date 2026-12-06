import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import FacilityImage from '../components/FacilityImage';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { useToastOn } from '../toast';
import { PageHeader, EmptyState, ErrorAlert, ListSkeleton, StatusBadge } from '../components/ui';

const filters = ['pending', 'approved', 'rejected', 'blocked', 'all'];

function AdminFacilities() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('pending');
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // while the admin is typing a reason: { id, status }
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
    <main className="page">
      <PageHeader title="Facilities" subtitle="Review, approve or block facilities listed by owners." />

      <div className="flex flex-wrap gap-2 mb-6">
        {filters.map((f) => (
          <button
            type="button"
            key={f}
            onClick={() => setFilter(f)}
            className={
              'chip !px-4 !py-2 capitalize transition-all ' +
              (filter === f ? '!bg-brand !border-brand !text-white' : 'hover:!border-[#4a4a55] hover:text-white')
            }
          >
            {f}
          </button>
        ))}
      </div>

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={3} height="h-44" />}

      {!loading && !error && facilities.length === 0 && (
        <EmptyState icon="building" title={'No ' + (filter === 'all' ? '' : filter + ' ') + 'facilities'} />
      )}

      <div className="grid gap-5">
        {facilities.map((f) => (
          <div key={f.id} className="card overflow-hidden flex flex-col sm:flex-row">
            <div className="sm:w-72 sm:shrink-0 aspect-[16/10] sm:aspect-auto relative bg-raised overflow-hidden">
              <FacilityImage facility={f} showIcon={false} className="absolute inset-0 w-full h-full object-cover" />
            </div>
            <div className="p-5 sm:p-6 flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-2xl font-bold leading-tight">{f.name}</h3>
                <StatusBadge status={f.approval_status} />
              </div>
              <p className="text-sm text-muted mt-1.5 flex items-center gap-1.5">
                <Icon name="pin" className="w-4 h-4" /> {f.address}
              </p>
              <p className="text-lg font-bold mt-2">
                PKR {f.price_per_slot.toLocaleString()} <span className="text-sm font-medium text-muted">per slot</span>
              </p>
              <p className="text-sm text-soft mt-1 flex items-center gap-1.5">
                <Icon name="user" className="w-4 h-4 text-muted" /> Owner: {f.owner.full_name} ({f.owner.email})
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {f.sports.map((s) => (
                  <span key={s} className="chip">
                    <SportIcon sport={s} className="w-3.5 h-3.5 text-brand-hot" /> {s}
                  </span>
                ))}
              </div>
              {f.decision_reason && (
                <p className="text-sm text-bad mt-3 flex items-start gap-2">
                  <Icon name="alert" className="w-4 h-4 mt-0.5 shrink-0" /> Reason: {f.decision_reason}
                </p>
              )}

              {acting && acting.id === f.id ? (
                <div className="mt-4 pop-in">
                  <label className="label">Reason for {acting.status === 'rejected' ? 'rejecting' : 'blocking'}</label>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="input" />
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => changeStatus(f.id, acting.status, reason)} className="btn btn-danger btn-sm">
                      Confirm
                    </button>
                    <button onClick={() => setActing(null)} className="btn btn-ghost btn-sm">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 mt-5">
                  {f.approval_status === 'pending' && (
                    <>
                      <button onClick={() => startAction(f.id, 'approved')} className="btn btn-success btn-sm">
                        <Icon name="check" className="w-4 h-4" /> Approve
                      </button>
                      <button onClick={() => startAction(f.id, 'rejected')} className="btn btn-danger btn-sm">
                        <Icon name="x" className="w-4 h-4" /> Reject
                      </button>
                    </>
                  )}
                  {f.approval_status === 'approved' && (
                    <button onClick={() => startAction(f.id, 'blocked')} className="btn btn-dark btn-sm">
                      Block
                    </button>
                  )}
                  {f.approval_status === 'rejected' && (
                    <button onClick={() => startAction(f.id, 'approved')} className="btn btn-success btn-sm">
                      <Icon name="check" className="w-4 h-4" /> Approve
                    </button>
                  )}
                  {f.approval_status === 'blocked' && (
                    <button onClick={() => startAction(f.id, 'approved')} className="btn btn-success btn-sm">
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
  );
}

export default AdminFacilities;

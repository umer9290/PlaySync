import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import FacilityImage from '../components/FacilityImage';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { PageHeader, EmptyState, ErrorAlert, ListSkeleton, StatusBadge } from '../components/ui';

function MyFacilities() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/facilities/mine')
      .then((data) => setFacilities(data.facilities))
      .catch((err) => {
        // login has expired, so go back to the login page
        if (err.status === 401) {
          logout();
          navigate('/login');
        } else {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="page">
      <PageHeader
        title="My facilities"
        subtitle="Manage your venues, photos and time slots."
        action={
          <Link to="/facilities/new" className="btn btn-primary">
            <Icon name="plus" className="w-5 h-5" /> Add facility
          </Link>
        }
      />

      <ErrorAlert>{error}</ErrorAlert>

      {loading && <ListSkeleton rows={3} height="h-44" />}

      {!loading && !error && facilities.length === 0 && (
        <EmptyState icon="building" title="You have no facilities yet" text="Add your first facility so players can find and book it.">
          <Link to="/facilities/new" className="btn btn-primary">
            <Icon name="plus" className="w-5 h-5" /> Add facility
          </Link>
        </EmptyState>
      )}

      <div className="grid gap-5">
        {facilities.map((f) => (
          <div key={f.id} className="card card-hover overflow-hidden flex flex-col sm:flex-row">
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
              <div className="flex flex-wrap gap-3 mt-5">
                <Link to={'/facilities/' + f.id + '/edit'} className="btn btn-ghost btn-sm">
                  <Icon name="edit" className="w-4 h-4" /> Edit
                </Link>
                <Link to={'/facilities/' + f.id + '/slots'} className="btn btn-ghost btn-sm">
                  <Icon name="calendar" className="w-4 h-4" /> Manage slots
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

export default MyFacilities;

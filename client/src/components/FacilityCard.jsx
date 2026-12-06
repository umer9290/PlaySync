import { Link } from 'react-router-dom';
import FacilityImage from './FacilityImage';
import SportIcon from './SportIcon';
import Icon from './Icon';

// one facility in the search results: photo (or drawn picture), price, rating, sports
function FacilityCard({ facility: f, layout = 'grid' }) {
  const row = layout === 'row';
  return (
    <Link
      to={'/facilities/' + f.id + '/view'}
      className={
        'group card card-hover overflow-hidden flex ' + (row ? 'flex-col sm:flex-row' : 'flex-col')
      }
    >
      <div
        className={
          'relative overflow-hidden bg-raised ' +
          (row ? 'sm:w-72 sm:shrink-0 aspect-[16/10] sm:aspect-auto' : 'aspect-[16/10]')
        }
      >
        <FacilityImage facility={f} className="art-zoom absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />

        {f.distance_km !== null && f.distance_km !== undefined && (
          <span className="absolute top-3 left-3 badge b-blue backdrop-blur-md bg-black/50">
            <Icon name="locate" className="w-3.5 h-3.5" /> {f.distance_km} km away
          </span>
        )}
        <span className="absolute bottom-3 left-3 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 px-3 py-1.5 text-sm font-bold">
          PKR {f.price_per_slot.toLocaleString()}
          <span className="text-muted font-medium"> / slot</span>
        </span>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-2xl font-bold leading-tight group-hover:text-brand-hot transition-colors">
            {f.name}
          </h3>
          <div className="shrink-0 flex items-center gap-1 text-sm font-semibold pt-1">
            <Icon name="star" className="w-4 h-4 text-warn fill-warn" />
            {f.review_count > 0 ? (
              <>
                {f.avg_rating.toFixed(1)}
                <span className="text-muted font-normal">({f.review_count})</span>
              </>
            ) : (
              <span className="text-muted font-normal">New</span>
            )}
          </div>
        </div>

        <p className="text-sm text-muted mt-1.5 flex items-start gap-1.5">
          <Icon name="pin" className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="line-clamp-2">{f.address}</span>
        </p>

        <div className="flex flex-wrap gap-1.5 mt-4">
          {f.sports.slice(0, 4).map((s) => (
            <span key={s} className="chip">
              <SportIcon sport={s} className="w-3.5 h-3.5 text-brand-hot" /> {s}
            </span>
          ))}
          {f.sports.length > 4 && <span className="chip">+{f.sports.length - 4}</span>}
        </div>

        <span className="mt-auto pt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-hot group-hover:gap-3 transition-all">
          View details and slots <Icon name="arrow-right" className="w-4 h-4" />
        </span>
      </div>
    </Link>
  );
}

export function FacilityCardSkeleton({ layout = 'grid' }) {
  const row = layout === 'row';
  return (
    <div className={'card overflow-hidden flex ' + (row ? 'flex-col sm:flex-row' : 'flex-col')}>
      <div className={'skeleton rounded-none ' + (row ? 'sm:w-72 aspect-[16/10] sm:aspect-auto sm:min-h-52' : 'aspect-[16/10]')} />
      <div className="p-5 flex-1">
        <div className="skeleton h-6 w-2/3" />
        <div className="skeleton h-4 w-1/2 mt-3" />
        <div className="flex gap-2 mt-5">
          <div className="skeleton h-6 w-20 rounded-full" />
          <div className="skeleton h-6 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export default FacilityCard;

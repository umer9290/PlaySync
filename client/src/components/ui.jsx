import Icon from './Icon';

// heading at the top of a page, with an optional button on the right
export function PageHeader({ title, subtitle, action, back }) {
  return (
    <div className="mb-8">
      {back}
      <div className={'flex flex-wrap items-end justify-between gap-4 ' + (back ? 'mt-4' : '')}>
        <div>
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="page-sub">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}

export function BackLink({ children }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold text-soft hover:text-white transition-colors">
      <Icon name="arrow-left" className="w-4 h-4" /> {children}
    </span>
  );
}

export function ErrorAlert({ children }) {
  if (!children) return null;
  return (
    <div className="alert alert-error" role="alert">
      <Icon name="alert" className="w-5 h-5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function NoticeAlert({ children }) {
  if (!children) return null;
  return (
    <div className="alert alert-warn">
      <Icon name="info" className="w-5 h-5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function SuccessAlert({ children }) {
  if (!children) return null;
  return (
    <div className="alert alert-success">
      <Icon name="check-circle" className="w-5 h-5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

// shown when a list is empty
export function EmptyState({ icon = 'info', title, text, children }) {
  return (
    <div className="card p-12 text-center">
      <span className="w-16 h-16 rounded-2xl bg-white/5 border border-line grid place-items-center mx-auto text-muted">
        <Icon name={icon} className="w-8 h-8" />
      </span>
      <p className="text-2xl font-bold uppercase mt-4">{title}</p>
      {text && <p className="text-muted mt-1">{text}</p>}
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

// grey placeholder rows while a list loads
export function ListSkeleton({ rows = 3, height = 'h-32' }) {
  return (
    <div className="grid gap-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={'skeleton ' + height} />
      ))}
    </div>
  );
}

const STATUS_LOOK = {
  pending: 'b-amber',
  confirmed: 'b-green',
  approved: 'b-green',
  active: 'b-green',
  open: 'b-green',
  available: 'b-green',
  full: 'b-blue',
  booked: 'b-blue',
  held: 'b-amber',
  cancelled: 'b-gray',
  closed: 'b-gray',
  blocked: 'b-gray',
  expired: 'b-red',
  rejected: 'b-red',
  suspended: 'b-red',
};

export function StatusBadge({ status }) {
  return <span className={'badge ' + (STATUS_LOOK[status] || 'b-gray')}>{status}</span>;
}

// a small "icon + text" line used inside cards
export function Meta({ icon, children }) {
  return (
    <p className="flex items-center gap-2 text-sm text-soft">
      <Icon name={icon} className="w-4 h-4 text-muted shrink-0" /> <span>{children}</span>
    </p>
  );
}

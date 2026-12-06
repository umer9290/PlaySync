import Icon from './Icon';

// a labelled input with an icon on the left and an optional hint or error below
function Field({ label, icon, hint, error, right, children }) {
  return (
    <div className="mb-4">
      {label && <label className="label">{label}</label>}
      <div className="relative">
        {icon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none">
            <Icon name={icon} className="w-[18px] h-[18px]" />
          </span>
        )}
        {children}
        {right && <span className="absolute right-3 top-1/2 -translate-y-1/2">{right}</span>}
      </div>
      {error ? (
        <p className="text-xs text-bad mt-1.5 flex items-center gap-1.5">
          <Icon name="alert" className="w-3.5 h-3.5" /> {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted mt-1.5">{hint}</p>
      ) : null}
    </div>
  );
}

export default Field;

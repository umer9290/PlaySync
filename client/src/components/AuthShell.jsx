import { Link } from 'react-router-dom';
import Icon from './Icon';
import SportIcon from './SportIcon';

// dark stadium background with a centered glass card, used by login and register
function AuthShell({ title, subtitle, children, footer, wide = false }) {
  return (
    <div className="stadium-bg relative min-h-screen overflow-hidden flex items-center justify-center px-4 py-10">
      <div className="stadium-lines absolute inset-0 pointer-events-none" />
      <div className="absolute -left-32 top-1/3 w-96 h-96 rounded-full bg-brand/20 blur-[120px] pointer-events-none" />
      <div className="absolute -right-32 bottom-0 w-96 h-96 rounded-full bg-white/5 blur-[120px] pointer-events-none" />

      {/* faint sport icons floating in the background */}
      <div className="absolute inset-0 pointer-events-none text-white/[0.05] hidden md:block">
        <SportIcon sport="Football" className="absolute w-24 h-24 left-[8%] top-[18%] float-slow" strokeWidth={1} />
        <SportIcon sport="Tennis" className="absolute w-20 h-20 right-[10%] top-[14%] float-slow" strokeWidth={1} />
        <SportIcon sport="Cricket" className="absolute w-28 h-28 left-[12%] bottom-[12%] float-slow" strokeWidth={1} />
        <SportIcon sport="Basketball" className="absolute w-24 h-24 right-[14%] bottom-[16%] float-slow" strokeWidth={1} />
      </div>

      <Link
        to="/"
        className="absolute left-5 top-5 inline-flex items-center gap-2 text-sm font-semibold text-soft hover:text-white transition-colors"
      >
        <Icon name="arrow-left" className="w-4 h-4" /> Back to home
      </Link>

      <div className={'relative w-full reveal ' + (wide ? 'max-w-xl' : 'max-w-md')}>
        <div className="flex justify-center mb-3">
          <img
            src="/logo-full.png"
            alt="PlaySync"
            className="h-28 w-auto drop-shadow-[0_0_30px_rgba(225,29,46,0.45)]"
          />
        </div>
        <div className="glass rounded-3xl p-7 sm:p-9">
          <h1 className="text-3xl font-bold uppercase tracking-wide">{title}</h1>
          <p className="text-muted mt-1 mb-6">{subtitle}</p>
          {children}
        </div>
        {footer && <p className="text-center text-sm text-muted mt-5">{footer}</p>}
      </div>
    </div>
  );
}

export default AuthShell;

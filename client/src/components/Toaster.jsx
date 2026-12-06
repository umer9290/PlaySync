import { useEffect, useState } from 'react';
import Icon from './Icon';

function Toaster() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    function onToast(e) {
      const id = Date.now() + Math.random();
      setItems((list) => [...list, { id, ...e.detail }].slice(-4));
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4500);
    }
    window.addEventListener('ps-toast', onToast);
    return () => window.removeEventListener('ps-toast', onToast);
  }, []);

  return (
    <div className="toast-wrap" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={'toast flex items-start gap-3 toast-' + t.type}>
          <Icon
            name={t.type === 'error' ? 'alert' : 'check-circle'}
            className={'w-5 h-5 mt-0.5 shrink-0 ' + (t.type === 'error' ? 'text-bad' : 'text-ok')}
          />
          <span className="flex-1">{t.message}</span>
          <button
            onClick={() => setItems((list) => list.filter((x) => x.id !== t.id))}
            className="text-muted hover:text-ink"
            aria-label="Close"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export default Toaster;

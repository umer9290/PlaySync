// the PlaySync emblem plus the wordmark
function Logo({ size = 'md' }) {
  const img = size === 'lg' ? 'h-14' : size === 'sm' ? 'h-7' : 'h-8 sm:h-9';
  const text = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-xl' : 'text-xl sm:text-2xl';
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img src="/logo-mark.png" alt="" className={img + ' w-auto drop-shadow-[0_0_14px_rgba(225,29,46,0.45)]'} />
      <span
        className={'font-display font-extrabold italic tracking-tight leading-none ' + text}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        <span className="text-brand-hot">Play</span>
        <span className="text-white">Sync</span>
      </span>
    </span>
  );
}

export default Logo;

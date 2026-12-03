// Custom sort dropdown — replaces the plain native <select> on the Trips page.
// Premium, on-brand (Alpine Slate & Warm Ochre): styled button with a rotating
// chevron, animated menu, ochre check on the active option. Closes on outside
// click / Escape, full keyboard support (arrows + Enter + Escape), same
// ?sort= query-param values as before ('' / price-asc / price-desc / rating /
// shortest) so sorting behaviour is unchanged.
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';

export default function SortDropdown({ value, onChange }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(-1);
  const [flipUp, setFlipUp] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const optionRefs = useRef([]);

  const OPTIONS = [
    { value: '', label: 'Recommended' },
    { value: 'price-asc', label: t('priceLowHigh') },
    { value: 'price-desc', label: t('priceHighLow') },
    { value: 'rating', label: t('topRated') },
    { value: 'shortest', label: t('shortest') },
  ];
  const active = OPTIONS.find((o) => o.value === value) || OPTIONS[0];

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  useEffect(() => {
    if (open && focusIdx >= 0) optionRefs.current[focusIdx]?.focus();
  }, [open, focusIdx]);

  const choose = (v) => { onChange(v); setOpen(false); setFocusIdx(-1); };

  // Open the menu, flipping it upward when there is not enough room below
  // the button (5 options ≈ 220px tall). Measured at open time, so the menu
  // never sits cut off at the fold.
  const openMenu = () => {
    const r = buttonRef.current?.getBoundingClientRect();
    setFlipUp(!!r && window.innerHeight - r.bottom < 240);
    setOpen(true);
  };

  const onButtonKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu();
      setFocusIdx(Math.max(0, OPTIONS.findIndex((o) => o.value === value)));
    }
  };
  const onOptionKeyDown = (e, idx) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocusIdx((idx + 1) % OPTIONS.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFocusIdx((idx - 1 + OPTIONS.length) % OPTIONS.length); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(OPTIONS[idx].value); }
    else if (e.key === 'Tab') { setOpen(false); }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { if (open) { setOpen(false); setFocusIdx(-1); } else { openMenu(); setFocusIdx(-1); } }}
        onKeyDown={onButtonKeyDown}
        className={`input flex items-center justify-between gap-2 !py-3 text-left font-semibold text-slate-800 ${open ? '!border-brand-600 !ring-2 !ring-brand-600/20' : ''}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-brand-700">⇅</span>
          <span className="truncate">{active.label}</span>
        </span>
        <span className={`shrink-0 text-lg font-bold text-brand-800 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true">⌄</span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Sort trips"
          className={`menu-pop absolute left-0 right-0 z-30 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white py-1.5 shadow-lift ${flipUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}
        >
          {OPTIONS.map((o, i) => {
            const isActive = o.value === value;
            return (
              <li key={o.value || 'recommended'} role="option" aria-selected={isActive}>
                <button
                  ref={(el) => { optionRefs.current[i] = el; }}
                  type="button"
                  onClick={() => choose(o.value)}
                  onKeyDown={(e) => onOptionKeyDown(e, i)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[15px] transition focus:outline-none focus-visible:bg-brand-50 ${isActive ? 'bg-sun-100 font-bold text-brand-950' : 'font-medium text-slate-700 hover:bg-brand-50'}`}
                >
                  <span>{o.label}</span>
                  {isActive && <span className="font-extrabold text-brand-800" aria-hidden="true">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

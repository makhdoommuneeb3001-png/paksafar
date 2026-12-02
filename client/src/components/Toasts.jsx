import { useApp } from '../context/AppContext';

export default function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 space-y-2">
      {toasts.map((t) => (
        <div key={t.id} className={`anim-fade-up pointer-events-auto rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lift ${t.kind === 'drop' ? 'bg-red-600' : 'bg-brand-800'}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

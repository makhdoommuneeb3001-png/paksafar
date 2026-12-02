import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// GSAP scroll-reveal wrapper: fades + rises once when the element enters view.
// Safe for async content — each card mounts (and animates) when its data arrives.
export default function Reveal({ children, className = '', delay = 0, y = 28 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tween = gsap.fromTo(
      el,
      { y, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.75, delay, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%', toggleActions: 'play none none none' } },
    );
    return () => { if (tween.scrollTrigger) tween.scrollTrigger.kill(); tween.kill(); };
  }, [delay, y]);
  return <div ref={ref} className={className}>{children}</div>;
}

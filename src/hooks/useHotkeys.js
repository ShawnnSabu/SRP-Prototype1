import { useEffect, useRef } from 'react';

// Registers global key handlers while mounted. Ignores key events while the
// user is typing in form fields.
export function useHotkeys(handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable || t.tagName === 'SELECT')) {
        return;
      }
      const map = ref.current || {};
      const candidates = [e.key, e.key?.toLowerCase(), e.code];
      for (const c of candidates) {
        if (c && Object.prototype.hasOwnProperty.call(map, c)) {
          const fn = map[c];
          if (typeof fn === 'function') {
            e.preventDefault();
            fn(e);
            return;
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

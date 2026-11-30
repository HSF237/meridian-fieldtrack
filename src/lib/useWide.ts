import { useEffect, useState } from 'react';

// Matches the desktop breakpoint in index.css, where the sidebar replaces the tab bar.
const QUERY = '(min-width: 1024px)';

/** True on desktop-width screens. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Reset the scroll position to the top whenever the route changes —
 * otherwise new pages open at whatever depth the previous one left.
 * Also nudges the focus to the main landmark for screen readers.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // instant jump — animated smooth-scroll would feel sluggish on tab change
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

    const main = document.querySelector('main');
    if (main) main.setAttribute('tabindex', '-1');
    // focus the main landmark so keyboard/SR users land on the new page
    (main as HTMLElement | null)?.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}

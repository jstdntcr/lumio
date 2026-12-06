import type { ReactNode } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { useLocation, useNavigationType } from 'react-router-dom';

export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  const reduced = useReducedMotion();
  const auth = pathname === '/register' || pathname === '/login';
  const direction = navigation === 'POP' ? -1 : 1;
  // Key only the pathname: filtering, language changes and anchors keep their current state.
  // Unmount the previous page immediately so old forms and protected content cannot linger.
  return (
    <m.div
      key={pathname}
      className="route-page space-y-6"
      initial={
        reduced
          ? false
          : {
              opacity: 0,
              x: auth ? (pathname === '/register' ? 20 : -20) * direction : 0,
              y: auth ? 0 : 14 * direction,
              filter: 'blur(3px)',
            }
      }
      animate={{
        opacity: 1,
        x: 0,
        y: 0,
        filter: 'blur(0px)',
        transitionEnd: { filter: 'none' },
      }}
      transition={reduced ? { duration: 0 } : { duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.div>
  );
}

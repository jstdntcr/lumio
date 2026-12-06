import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const speed = 24;

export function AutoScrollRail({
  label,
  children,
}: {
  label: string;
  children: (duplicate: boolean) => ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const reduced = useReducedMotion();
  const outer = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLUListElement>(null);
  const animation = useRef<Animation | null>(null);
  const drag = useRef<{ x: number; time: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [cycle, setCycle] = useState(0);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const staticList = reduced || keyboard;
  const stopped = hovered || focused || paused || dragging || !visible;

  useEffect(() => {
    const measure = () => {
      setWidth(document.documentElement.clientWidth);
      setCycle(group.current?.getBoundingClientRect().width || 0);
    };
    const observer = new ResizeObserver(measure);

    observer.observe(document.documentElement);

    if (group.current) observer.observe(group.current);

    measure();

    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!outer.current) return;

    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));

    observer.observe(outer.current);

    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const node = track.current;

    if (!node || !cycle || staticList) return;
    // Browser-composited transform avoids per-frame scrollLeft rounding and main-thread work.
    const motion = node.animate(
      [{ transform: `translate3d(${-cycle}px,0,0)` }, { transform: 'translate3d(0,0,0)' }],
      {
        duration: (cycle / speed) * 1000,
        iterations: Infinity,
        easing: 'linear',
      }
    );

    animation.current = motion;

    return () => {
      motion.cancel();
      animation.current = null;
    };
  }, [cycle, staticList]);
  useEffect(() => {
    const motion = animation.current;

    if (!motion) return;

    if (stopped) motion.pause();
    else motion.play();
  }, [stopped, cycle, staticList]);

  function shift(pixels: number) {
    const motion = animation.current;

    if (!motion || !cycle) return;

    const duration = (cycle / speed) * 1000;

    motion.currentTime =
      (((Number(motion.currentTime || 0) + (pixels / speed) * 1000) % duration) + duration) %
      duration;
  }

  function scroll(sign: number) {
    if (staticList)
      viewport.current?.scrollBy({
        left: sign * width * 0.6,
        behavior: 'instant',
      });
    else shift(-sign * Math.min(width * 0.6, 480));
  }

  const copies = cycle ? Math.max(2, Math.ceil(width / cycle) + 1) : 2;

  return (
    <div
      ref={outer}
      className="auto-scroll-rail"
      style={{ width: width || '100%' }}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        setFocused(true);

        if (
          !reduced &&
          event.target.closest('.rail-primary') &&
          event.target.matches(':focus-visible')
        ) {
          setKeyboard(true);

          const target = event.target;

          requestAnimationFrame(() => {
            target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          });
        }
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
          setKeyboard(false);

          if (viewport.current) viewport.current.scrollLeft = 0;
        }
      }}
    >
      <div
        ref={viewport}
        id={id}
        className={`rail-viewport ${staticList ? 'rail-static' : ''}`}
        onPointerDown={(event) => {
          if (staticList || event.pointerType === 'mouse') return;

          suppressClick.current = false;
          drag.current = {
            x: event.clientX,
            time: Number(animation.current?.currentTime || 0),
            moved: false,
          };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const start = drag.current;

          if (!start || !animation.current) return;

          const delta = event.clientX - start.x;

          if (Math.abs(delta) > 6) {
            start.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }

          if (start.moved) {
            animation.current.currentTime = start.time;
            shift(delta);
          }
        }}
        onPointerUp={() => {
          suppressClick.current = !!drag.current?.moved;
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onClickCapture={(event) => {
          if (suppressClick.current) event.preventDefault();

          suppressClick.current = false;
        }}
        onWheel={(event) => {
          if (!staticList && Math.abs(event.deltaX) > Math.abs(event.deltaY)) shift(-event.deltaX);
        }}
      >
        <div ref={track} className="rail-track">
          {!reduced && (
            <ul aria-hidden="true" className="auto-scroll-rail-list rail-copy">
              {children(true)}
            </ul>
          )}
          <ul ref={group} aria-label={label} className="auto-scroll-rail-list rail-primary">
            {children(false)}
          </ul>
          {!reduced &&
            Array.from({ length: copies }, (_, index) => (
              <ul key={index} aria-hidden="true" className="auto-scroll-rail-list rail-copy">
                {children(true)}
              </ul>
            ))}
        </div>
      </div>
      <div className="rail-controls site-width">
        {!reduced && (
          <button
            type="button"
            aria-controls={id}
            aria-label={t(paused ? 'rail.resume' : 'rail.pause')}
            onClick={() => setPaused((value) => !value)}
            className="rail-control"
          >
            {paused ? (
              <Play aria-hidden className="size-4" />
            ) : (
              <Pause aria-hidden className="size-4" />
            )}
          </button>
        )}
        <div className="rail-navigation">
          <button
            type="button"
            aria-controls={id}
            aria-label={t('rail.previous')}
            onClick={() => scroll(-1)}
            className="rail-control"
          >
            <ArrowLeft aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-controls={id}
            aria-label={t('rail.next')}
            onClick={() => scroll(1)}
            className="rail-control"
          >
            <ArrowRight aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

import { m, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';

export function AmbientBackground() {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const offset = useTransform(scrollY, [0, 4000], [0, -180], { clamp: false });
  const y = useSpring(offset, { stiffness: 45, damping: 24 });

  return (
    <div aria-hidden="true" className="ambient-background">
      <m.svg
        viewBox="0 0 1600 1400"
        preserveAspectRatio="xMidYMid slice"
        style={{ y: reduced ? 0 : y }}
      >
        <g fill="none" stroke="var(--primary)" strokeWidth="1.5" opacity=".12">
          <path d="M-180 1140C260 1510 810 910 430 540S640-80 1170 120s570 630 210 790-90 570 380 440" />
          <path d="M-160 1170C280 1540 850 930 460 550S660-50 1190 150s540 590 180 750-70 560 400 430" />
          <path d="M-140 1200C300 1570 890 950 490 560S680-20 1210 180s510 550 150 710-50 550 420 420" />
        </g>
        <g fill="none" stroke="var(--muted-foreground)" opacity=".09" strokeWidth="2">
          <ellipse cx="260" cy="380" rx="360" ry="170" transform="rotate(-38 260 380)" />
          <ellipse cx="260" cy="380" rx="390" ry="190" transform="rotate(-38 260 380)" />
          <path d="M1260 1460c-160-340-40-690 290-820m-270 350c-200-10-260-140-200-270 160 20 230 120 200 270Zm40-120c-20-180 80-290 230-270-10 160-100 250-230 270Z" />
        </g>
      </m.svg>
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import "./GiftBox.css";

const COLORS = ["#11B6A3", "#27D3C1", "#83DED4", "#113740", "#98EAE1", "#0D2C33"];

// Deterministic pseudo-random so the layout is stable between renders.
const rand = (i, seed) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const BURST = Array.from({ length: 34 }, (_, i) => {
  const angle = (-175 + rand(i, 1) * 170) * (Math.PI / 180);
  const dist = 110 + rand(i, 2) * 140;
  return {
    x: Math.round(Math.cos(angle) * dist),
    y: Math.round(Math.sin(angle) * dist),
    r: Math.round((rand(i, 3) - 0.5) * 900),
    c: COLORS[i % COLORS.length],
    d: Math.round(rand(i, 4) * 120),
    shape: i % 4, // 0 rect, 1 circle, 2 strip, 3 star
  };
});

const RAIN = Array.from({ length: 42 }, (_, i) => ({
  left: (rand(i, 5) * 100).toFixed(2),
  d: Math.round(rand(i, 6) * 1200),
  t: (2.4 + rand(i, 7) * 1.8).toFixed(2),
  sway: Math.round((rand(i, 8) - 0.5) * 120),
  r: Math.round(360 + rand(i, 9) * 720),
  c: COLORS[i % COLORS.length],
  shape: i % 3,
}));

const BEAMS = [-64, -42, -21, 0, 21, 42, 64];

const SPARKLES = [
  { x: -104, y: -150, s: 1, d: 0 },
  { x: 96, y: -168, s: 0.8, d: 400 },
  { x: -118, y: -60, s: 0.7, d: 800 },
  { x: 112, y: -78, s: 1.1, d: 1200 },
  { x: -40, y: -205, s: 0.6, d: 600 },
  { x: 48, y: -215, s: 0.9, d: 1000 },
];

const CHARGE_MS = 650;

/**
 * Animated gift box.
 * - `open=false` → idle wiggle with sparkles (teaser / loader).
 * - `open=true`  → charge-up shake, flash, lid pops, beams + confetti,
 *   and `children` (the coupon) rises out of the box.
 * - `onCouponOut` fires when the coupon starts rising.
 * - `rain` adds full-screen falling confetti on open.
 */
const GiftBox = ({
  open = false,
  onClick,
  onCouponOut,
  children,
  label,
  rain = false,
  className = "",
}) => {
  const [charged, setCharged] = useState(false);
  const couponCb = useRef(onCouponOut);

  const phase = !open ? "idle" : charged ? "open" : "charging";

  useEffect(() => {
    couponCb.current = onCouponOut;
  }, [onCouponOut]);

  useEffect(() => {
    if (!open) return;

    const toOpen = setTimeout(() => setCharged(true), CHARGE_MS);
    const couponOut = setTimeout(
      () => couponCb.current?.(),
      CHARGE_MS + 280
    );

    return () => {
      clearTimeout(toOpen);
      clearTimeout(couponOut);
    };
  }, [open]);

  const interactive = phase === "idle" && typeof onClick === "function";

  return (
    <div
      className={`gb gb--${phase} ${className}`}
      onClick={interactive ? onClick : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? label || "Open gift" : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="gb__glow" />

      <div className="gb__beams" aria-hidden="true">
        {BEAMS.map((deg, i) => (
          <span key={deg} style={{ "--a": `${deg}deg`, "--d": `${i * 35}ms` }} />
        ))}
      </div>

      <div className="gb__sparkles" aria-hidden="true">
        {SPARKLES.map((s, i) => (
          <span
            key={i}
            style={{
              "--x": `${s.x}px`,
              "--y": `${s.y}px`,
              "--s": s.s,
              "--d": `${s.d}ms`,
            }}
          />
        ))}
      </div>

      {children && (
        <div className="gb__coupon">
          {children}
          <span className="gb__shine" aria-hidden="true" />
        </div>
      )}

      <div className="gb__box">
        <div className="gb__lid">
          <span className="gb__bow gb__bow--l" />
          <span className="gb__bow gb__bow--r" />
          <span className="gb__tail gb__tail--l" />
          <span className="gb__tail gb__tail--r" />
          <span className="gb__knot" />
        </div>
        <div className="gb__body">
          <span className="gb__inner-light" />
        </div>
      </div>

      <div className="gb__flash" aria-hidden="true" />

      <div className="gb__confetti" aria-hidden="true">
        {BURST.map((p, i) => (
          <span
            key={i}
            className={`gb__piece gb__piece--${p.shape}`}
            style={{
              "--x": `${p.x}px`,
              "--y": `${p.y}px`,
              "--r": `${p.r}deg`,
              "--c": p.c,
              "--d": `${p.d}ms`,
            }}
          />
        ))}
      </div>

      <div className="gb__shadow" />

      {rain && phase === "open" && (
        <div className="gb__rain" aria-hidden="true">
          {RAIN.map((p, i) => (
            <span
              key={i}
              className={`gb__drop gb__drop--${p.shape}`}
              style={{
                left: `${p.left}%`,
                "--d": `${p.d}ms`,
                "--t": `${p.t}s`,
                "--sway": `${p.sway}px`,
                "--r": `${p.r}deg`,
                "--c": p.c,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default GiftBox;

import React, { useEffect, useRef } from "react";

// Project palette (teal) + a little gold.
const COLORS = ["#11B6A3", "#27D3C1", "#E5B567", "#0D2C33", "#98EAE1", "#F2CF8A"];

/**
 * Paper-confetti burst: one big burst from the centre, then two side
 * bursts. Fires once when `active` becomes true.
 */
const Confetti = ({ active, originY = 0.46, colors = COLORS }) => {
  const ref = useRef(null);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = (c.width = window.innerWidth * dpr);
    const H = (c.height = window.innerHeight * dpr);
    const P = [];
    const timers = [];
    let frame;
    let alive = true;

    const burst = (n, ox, oy, spread) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * spread;
        const v = (14 + Math.random() * 22) * (dpr / 2) * 1.1;
        P.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          r: Math.random() * 3,
          vr: (Math.random() - 0.5) * 0.4,
          s: (10 + Math.random() * 14) * (dpr / 2) * 1.1,
          c: colors[i % colors.length],
          sh: i % 3,
          l: 0,
          w: Math.random() * 10,
        });
      }
    };

    burst(window.innerWidth < 600 ? 150 : 190, W / 2, H * originY, Math.PI * 2);
    timers.push(
      setTimeout(() => {
        burst(60, 0, H * 0.72, 1.2);
        burst(60, W, H * 0.72, 1.2);
      }, 350)
    );

    const g = 0.55 * (dpr / 2) * 1.1;
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      P.forEach((p) => {
        p.l++;
        p.vy += g;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx + Math.sin(p.l / 8 + p.w) * 1.2;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p.l / 220);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        const sx = Math.cos(p.l / 6 + p.w);
        if (p.sh === 0) {
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s * sx, p.s / 2);
        } else if (p.sh === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.s / 3, 0, 7);
          ctx.fill();
        } else {
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const rr = k % 2 ? p.s / 5 : p.s / 2;
            const an = (k * Math.PI) / 5;
            ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr * sx);
          }
          ctx.fill();
        }
        ctx.restore();
      });
      if (alive && P.some((p) => p.l < 220)) frame = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      ctx.clearRect(0, 0, W, H);
    };
  }, [active, originY, colors]);

  return <canvas ref={ref} className="tv-confetti" aria-hidden="true" />;
};

export default Confetti;

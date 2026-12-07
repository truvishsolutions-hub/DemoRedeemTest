import React, { useEffect, useRef } from "react";
import { createFireworksAudio } from "../utils/fireworksAudio";

/**
 * Full-screen "patakha" fireworks drawn on a canvas.
 *
 * - `active`  : when it turns true the show starts (runs once).
 * - `originRef`: element to fire the first big burst from (e.g. the gift).
 * - `sound`   : play synthesized boom/crackle sounds (needs a user gesture).
 */

// Gold, white and pink pop against the teal page; a few teals keep it on-brand.
const COLORS = [
  "#FFD45A", "#FFC233", "#FFE9A8",       // gold
  "#FFFFFF", "#FFFFFF",                   // white sparkle
  "#FF6B9A", "#FF8A5B", "#C084FC",       // pink / coral / violet
  "#51DCCD", "#98EAE1",                   // brand teal
];

const SHOW_MS = 4200; // how long new rockets keep launching
const ROCKETS = 9;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------- component ----------------

const Fireworks = ({ active, originRef, sound = false }) => {
  const canvasRef = useRef(null);
  const soundRef = useRef(sound);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const audio = soundRef.current ? createFireworksAudio() : null;
    const small = W < 480;
    const rockets = [];
    const particles = [];
    const timers = [];

    const vibrate = (p) => {
      try {
        navigator.vibrate?.(p);
      } catch {
        // not supported
      }
    };

    const explode = (x, y, big = false) => {
      const type = big ? "big" : pick(["round", "round", "ring", "crackle", "willow"]);
      const base = pick(COLORS);
      const second = pick(COLORS);
      const count = (big ? 190 : type === "ring" ? 80 : 110) * (small ? 0.75 : 1);
      const power = (big ? 9 : rand(5, 7.5)) * (small ? 0.8 : 1);

      for (let i = 0; i < count; i++) {
        const angle = type === "ring" ? (i / count) * Math.PI * 2 : Math.random() * Math.PI * 2;
        const speed = type === "ring" ? power : Math.random() * power;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          decay: type === "willow" ? rand(0.006, 0.01) : rand(0.012, 0.022),
          color: Math.random() < 0.7 ? base : second,
          size: big ? rand(2.4, 3.8) : rand(2, 3.2),
          gravity: type === "willow" ? 0.03 : 0.06,
          friction: type === "willow" ? 0.985 : 0.965,
          crackle: type === "crackle" || (big && Math.random() < 0.3),
          trail: [],
        });
      }

      // bright flash at the centre
      particles.push({
        x, y, vx: 0, vy: 0, life: 1, decay: big ? 0.1 : 0.16, color: "#FFFFFF",
        size: big ? 34 : 16, gravity: 0, friction: 1, flash: true, trail: [],
      });

      audio?.boom(big);
      vibrate(big ? [40, 30, 60] : 25);
    };

    const launch = () => {
      const x = rand(W * 0.12, W * 0.88);
      rockets.push({
        x,
        y: H + 10,
        vx: rand(-0.8, 0.8),
        vy: -rand(H * 0.0105, H * 0.0135) - 4,
        targetY: rand(H * 0.12, H * 0.42),
        color: pick(COLORS),
        trail: [],
      });
      audio?.whistle();
    };

    // 1) big burst right above the gift
    const origin = originRef?.current?.getBoundingClientRect();
    const ox = origin ? origin.left + origin.width / 2 : W / 2;
    const oy = origin ? Math.max(origin.top - 90, H * 0.16) : H * 0.2;
    explode(ox, oy, true);

    // 2) rockets launched over the show
    for (let i = 0; i < ROCKETS; i++) {
      timers.push(setTimeout(launch, 250 + (i * SHOW_MS) / ROCKETS + rand(-120, 120)));
    }
    // a double "dhamaka" finale
    timers.push(setTimeout(() => { launch(); launch(); }, SHOW_MS - 300));

    let frame;
    let lastLaunchWindow = performance.now() + SHOW_MS + 600;

    const tick = () => {
      // fade previous frame -> light trails
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over"; // normal blend so sparks show on the light scene

      // rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 10) r.trail.shift();
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.12;

        ctx.beginPath();
        r.trail.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.strokeStyle = "rgba(255, 230, 170, 0.8)";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = "#FFF6D6";
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.5) {
          explode(r.x, r.y);
          rockets.splice(i, 1);
        }
      }

      // particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        if (p.flash) {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          g.addColorStop(0, `rgba(255,255,255,${0.55 * p.life})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          p.size *= 1.07;
        } else {
          p.vx *= p.friction;
          p.vy = p.vy * p.friction + p.gravity;
          p.x += p.vx;
          p.y += p.vy;

          const visible = !p.crackle || Math.random() > 0.35; // flicker
          if (visible) {
            const r = p.size * (p.crackle ? rand(0.6, 1.5) : 1);
            ctx.fillStyle = p.color;
            // bright core
            ctx.globalAlpha = Math.max(p.life, 0);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        p.life -= p.decay;
        if (p.life <= 0) particles.splice(i, 1);
      }

      const now = performance.now();
      if (rockets.length || particles.length || now < lastLaunchWindow) {
        frame = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      window.removeEventListener("resize", resize);

    };
  }, [active, originRef]);

  return <canvas ref={canvasRef} className="tv-fireworks" aria-hidden="true" />;
};

export default Fireworks;

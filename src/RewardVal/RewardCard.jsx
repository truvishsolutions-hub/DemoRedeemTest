import { API_BASE_URL as BASE_URL } from "../config/api";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./RewardCard.css";

import truvishLogo from "../assets/logo/TV-BG.png";
import diwaliBg from "../assets/reveal/themes/diwali.jpg";
import birthdayBg from "../assets/reveal/themes/birthday.jpg";
// Thank You art already has the words on it: OPLUS gets its own signed version
import thankYouOplusBg from "../assets/reveal/themes/thankyou-oplus.jpg";
import thankYouBg from "../assets/reveal/themes/thankyou-generic.jpg";
import rewardCardImg from "../assets/reveal/reward-card.png";
import Confetti from "../components/Confetti";
import RewardReveal from "../components/RewardReveal";
import AppNavbar from "../components/AppNavbar";
import Fireworks from "../components/Fireworks";
import {
  unlockFireworksAudio,
  playGiftOpenSound,
} from "../utils/fireworksAudio";



const COUNT_DURATION = 1100; // amount count-up
const MELT_DURATION = 1400; // coupon flowing into the navbar card
const STAY_AFTER_LAND = 1000; // let the user see it land
const LEAVE_DURATION = 450; // page fade before showing brands
const QUICK_LEAVE = 180; // Continue with no melt animation: just a short fade

const DROPS = [22, 18, 16, 14, 12, 10, 8];

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const OCCASIONS = [
  { match: /anniv|anv\b|anv\.|anv_/i, title: "Happy Anniversary" },
  { match: /birth|bday/i, title: "Happy Birthday" },
  { match: /congrat|congort|congo/i, title: "Congratulations" },
  { match: /thank/i, title: "Thank You" },
  { match: /diwali|festiv/i, title: "Happy Diwali" },
  { match: /holi/i, title: "Happy Holi" },
  { match: /new.?year/i, title: "Happy New Year" },
  { match: /christmas|xmas/i, title: "Merry Christmas" },
];

// "HAPPY_ANNIVERSARY" / ".../birthday-theme.png" → "Happy Anniversary"
const getOccasionTitle = (occasion, themeImg) => {
  const source = `${occasion || ""} ${themeImg || ""}`;
  const hit = OCCASIONS.find((o) => o.match.test(source));
  if (hit) return hit.title;
  if (!occasion) return "";
  return String(occasion)
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
};

const fileKey = (p) => {
  if (!p) return "";
  let name = String(p).trim().replace(/['"]/g, "").replace(/\\/g, "/");
  name = name.split("?")[0].split("/").pop() || "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep as-is
  }
  return name.toLowerCase();
};

/**
 * Look the coupon's theme image up in the admin theme list
 * (/api/admin/config → imgN + imgNName) and return its display name.
 */
const findThemeName = (config, themeImg) => {
  const key = fileKey(themeImg);
  if (!config || !key) return "";
  for (const [k, v] of Object.entries(config)) {
    const m = /^(img\d+|themeImg\d+)$/.exec(k);
    if (!m || !v || fileKey(v) !== key) continue;
    const name =
        config[`${k}Name`] ||
        config[k.replace("themeImg", "themeName")] ||
        "";
    if (name) return String(name).trim();
  }
  return "";
};

// Full-screen backdrop shown after the box opens, per occasion.
// width / height of the Thank You artwork (its words fill the top ~48%)
const TEXT_ART_RATIO = 893 / 1600;

const DEFAULT_ART_ZONE = { top: 0.49, bottom: 1 };
const OPLUS_ART_ZONE = { top: 0.3, bottom: 0.8 };

const THEME_SCENES = {
  "Happy Diwali": {
    key: "diwali",
    image: diwaliBg,
    confetti: ["#FFB020", "#FF7A1A", "#F6D365", "#FFE7A3", "#E5B567", "#FFFFFF"],
  },
  "Happy Birthday": {
    noFireworks: true,
    key: "birthday",
    image: birthdayBg,
    confetti: ["#27D3C1", "#11B6A3", "#98EAE1", "#E5B567", "#F6D365", "#FFFFFF"],
  },
  "Thank You": {
    key: "thank-you",
    image: thankYouBg,
    oplusImage: thankYouOplusBg,
    textInArt: true,
    confetti: ["#27D3C1", "#11B6A3", "#98EAE1", "#E5B567", "#FFFFFF"],
  },
};

const RewardCard = ({
                      onChooseReward,
                      onCodeHistory,
                      rewardValue,
                      brandLogo,
                      clientThemeImg, // theme chosen when the coupon was generated
                      occasion, // theme / occasion name, if the API sends one
                      clientName, // who sent the reward, if the API sends it

                    }) => {
  const [opened, setOpened] = useState(false);

  const [couponOut, setCouponOut] = useState(false);
  const [counted, setCounted] = useState(false);
  const [melting, setMelting] = useState(false);
  const [landed, setLanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [displayValue, setDisplayValue] = useState(0);

  const [themeConfig, setThemeConfig] = useState(null);

  // Theme names live in the admin config (img1 → img1Name, …).
  useEffect(() => {
    if (!clientThemeImg) return;
    let cancelled = false;
    fetch(`${BASE_URL}/api/admin/config`)
        .then((res) => (res.ok ? res.json() : null))
        .then((cfg) => {
          if (!cancelled && cfg) setThemeConfig(cfg);
        })
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [clientThemeImg]);

  const couponRef = useRef(null);
  const cardRef = useRef(null);
  const blobRef = useRef(null);
  const dropRefs = useRef([]);
  const nextRef = useRef(onChooseReward);

  const targetValue = Number(rewardValue ?? 0);

  useEffect(() => {
    nextRef.current = onChooseReward;
  }, [onChooseReward]);

  // 1. The gift opens when the user taps it (see RewardReveal `onOpen`).

  // Haptic "rumble" on phones when the gift opens.
  useEffect(() => {
    if (!opened) return;
    try {
      navigator.vibrate?.([20, 40, 20, 40, 60]);
    } catch {
      // vibration not supported
    }
  }, [opened]);

  // 2. Count the amount up once the card rises out of the box.
  //    The melt into the navbar only starts when the user taps "Continue".
  useEffect(() => {
    if (!couponOut) return;

    let frame;
    let start;
    const step = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / COUNT_DURATION, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(targetValue * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      } else {
        setCounted(true);
      }
    };
    frame = requestAnimationFrame(step);

    // rAF can be paused (background tab, battery saver) – a timer guarantees
    // the final amount is shown and the flow keeps going.
    const doneTimer = setTimeout(() => {
      cancelAnimationFrame(frame);
      setDisplayValue(targetValue);
      setCounted(true);
    }, COUNT_DURATION + 80);


    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(doneTimer);
    };
  }, [couponOut, targetValue]);

  // 3. Melt the coupon and let it flow into the navbar card.
  useEffect(() => {
    if (!melting) return;

    const coupon = couponRef.current;
    const card = cardRef.current;
    const blob = blobRef.current;
    const target = card?.querySelector(".nav-card__visual") || card;

    const navHidden = !target || target.offsetParent === null;
    if (!coupon || navHidden || !blob || prefersReducedMotion()) {
      const t = setTimeout(() => setLanded(true), 300);
      return () => clearTimeout(t);
    }

    const c = coupon.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const cx = c.left + c.width / 2;
    const cy = c.top + c.height / 2;
    const dx = t.left + t.width / 2 - cx;
    const dy = t.top + t.height / 2 - cy;
    const endScale = Math.max(t.width / c.width, 0.12);

    Object.assign(blob.style, {
      display: "flex",
      left: `${c.left}px`,
      top: `${c.top}px`,
      width: `${c.width}px`,
      height: `${c.height}px`,
    });

    const animations = [];

    animations.push(
        blob.animate(
            [
              { transform: "translate(0,0) scale(1,1)", borderRadius: "18px" },
              { offset: 0.16, transform: "translate(0,6px) scale(1.08,0.88)", borderRadius: "22px" },
              { offset: 0.34, transform: "translate(0,14px) scale(0.5,0.62)", borderRadius: "48%" },
              { offset: 0.48, transform: "translate(0,4px) scale(0.42,0.58)", borderRadius: "50%" },
              {
                offset: 0.78,
                transform: `translate(${dx * 0.62}px, ${dy * 0.62 - 70}px) scale(${endScale * 2.4})`,
                borderRadius: "50%",
              },
              {
                transform: `translate(${dx}px, ${dy}px) scale(${endScale})`,
                borderRadius: "30%",
                opacity: 0.9,
              },
            ],
            { duration: MELT_DURATION, easing: "cubic-bezier(.55,0,.35,1)", fill: "forwards" }
        )
    );

    const content = blob.firstElementChild;
    if (content) {
      animations.push(
          content.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: MELT_DURATION * 0.3,
            fill: "forwards",
          })
      );
    }

    // Liquid drops dripping off the coupon and trailing behind the blob.
    dropRefs.current.forEach((drop, i) => {
      if (!drop) return;
      const size = DROPS[i];
      Object.assign(drop.style, {
        display: "block",
        left: `${cx - size / 2}px`,
        top: `${cy - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
      });
      const spread = (i % 2 ? 1 : -1) * (12 + i * 6);
      animations.push(
          drop.animate(
              [
                { transform: "translate(0,0) scale(0)", opacity: 0 },
                { offset: 0.3, transform: `translate(${spread}px, ${c.height * 0.35}px) scale(1)`, opacity: 1 },
                { offset: 0.45, transform: `translate(${spread * 0.4}px, ${c.height * 0.2}px) scale(1)`, opacity: 1 },
                {
                  offset: 0.8,
                  transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 60}px) scale(0.9)`,
                  opacity: 1,
                },
                { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
              ],
              {
                duration: MELT_DURATION,
                delay: 60 + i * 55,
                easing: "cubic-bezier(.55,0,.35,1)",
                fill: "forwards",
              }
          )
      );
    });

    // Drive the flow with a timer, not `onfinish`: Web Animations can be
    // paused (background tab, battery saver) and the page would get stuck.
    const landTimer = setTimeout(() => {
      blob.style.display = "none";
      setLanded(true);
      try {
        navigator.vibrate?.(30);
      } catch {
        // vibration not supported
      }
    }, MELT_DURATION);

    return () => {
      clearTimeout(landTimer);
      animations.forEach((a) => a.cancel());
    };
  }, [melting]);

  // 4. After it lands in the card, fade out and show the brand page.
  useEffect(() => {
    if (!landed) return;

    const leaveTimer = setTimeout(() => setLeaving(true), STAY_AFTER_LAND);
    const nextTimer = setTimeout(
        () => nextRef.current?.(),
        STAY_AFTER_LAND + LEAVE_DURATION
    );

    return () => {
      clearTimeout(leaveTimer);
      clearTimeout(nextTimer);
    };
  }, [landed]);

  const makeFullUrl = (url) => {
    if (!url) return "";

    let clean = String(url)
        .trim()
        .replace(/['"]/g, "");

    clean = clean.replace(/\\/g, "/");

    const looksLikeWindowsPath =
        /^[A-Za-z]:\//.test(clean);

    if (looksLikeWindowsPath) {
      const parts = clean.split("/");
      clean = parts[parts.length - 1];
    }

    clean = clean.replace(/ /g, "%20");

    if (
        clean.startsWith("http://") ||
        clean.startsWith("https://")
    ) {
      return clean;
    }

    if (clean.startsWith("/")) {
      return `${BASE_URL}${clean}`;
    }

    return `${BASE_URL}/uploads/${clean}`;
  };

  const fullBrandLogoUrl = makeFullUrl(brandLogo);
  const occasionTitle =
      findThemeName(themeConfig, clientThemeImg) ||
      getOccasionTitle(occasion, clientThemeImg);
  const isThankYouTheme =
      /thank/i.test(`${occasionTitle} ${occasion || ""}`) ||
      /thank/i.test(fileKey(clientThemeImg));
  const scene =
      THEME_SCENES[occasionTitle] ||
      (isThankYouTheme ? THEME_SCENES["Thank You"] : null);
  // "Thank You" theme → generic art; "Thank You Oplus" theme (admin theme name,
  // its image file, or the API's client name) → the OPLUS-signed art
  const isOplus = /oplus/i.test(
      `${occasionTitle} ${occasion || ""} ${fileKey(clientThemeImg)} ${clientName || ""}`
  );
  const useOplusArt = !!scene?.oplusImage && isOplus;
  const sceneImage = useOplusArt ? scene.oplusImage : scene?.image;
  // empty band of each artwork (share of its height) where the card can sit:
  // generic → below the words; OPLUS (dark) → between the title and the footer

  // Art with words on it (Thank You): once open, size and place the reward card
  // in the empty space between the words and the Continue button, on any screen.
  const stageRef = useRef(null);
  const fitCardToArt = couponOut && !!scene?.textInArt; // same as `revealed` below
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const vars = ["--fit-y", "--fit-s", "--fit-o"];
    if (!fitCardToArt) {
      vars.forEach((v) => stage.style.removeProperty(v));
      return;
    }

    const fit = () => {
      const card = stage.querySelector(".rv__card");
      if (!card || !stage.offsetParent) return;

      // where the card would be without our transform: undo the one on screen
      // right now (read from the live matrix, so it is right mid-transition too)
      const cs = getComputedStyle(stage);
      const m = new DOMMatrixReadOnly(cs.transform === "none" ? undefined : cs.transform);
      const s = m.d || 1;
      const origin = parseFloat(cs.transformOrigin.split(" ")[1]) || 0; // matrix acts around this
      const stageTop = stage.offsetParent.getBoundingClientRect().top + stage.offsetTop;
      const r = card.getBoundingClientRect();
      // card centre, stage-local
      const local = origin + (r.top + r.height / 2 - stageTop - origin - m.f) / s;
      const cardH = r.height / s;
      const center = stageTop + local;

      const w = window.innerWidth;
      const h = window.innerHeight;
      // the art is drawn full height, or full width (top aligned) on screens wider than it
      const artH = w < 900 && w / h > TEXT_ART_RATIO ? w / TEXT_ART_RATIO : h;
      const cta = document.querySelector(".rw__cta");
      const zone = useOplusArt ? OPLUS_ART_ZONE : DEFAULT_ART_ZONE;
      const zoneTop = artH * zone.top + 12;
      const zoneBottom = Math.min(cta ? cta.getBoundingClientRect().top : h, artH * zone.bottom) - 20;
      const scale = Math.min(1.35, Math.max(0.5, (zoneBottom - zoneTop) / cardH));

      stage.style.setProperty("--fit-o", `${local}px`);
      stage.style.setProperty("--fit-s", scale.toFixed(3));
      stage.style.setProperty("--fit-y", `${Math.round((zoneTop + zoneBottom) / 2 - center)}px`);
    };

    fit();
    // the card may still be rising when the box opens: fit again once it settles
    const card = stage.querySelector(".rv__card");
    card?.addEventListener("animationend", fit);
    const settle = setTimeout(fit, 1200);
    window.addEventListener("resize", fit);
    return () => {
      card?.removeEventListener("animationend", fit);
      clearTimeout(settle);
      window.removeEventListener("resize", fit);
    };
  }, [fitCardToArt, useOplusArt]);
  const amountNumber = displayValue.toLocaleString("en-IN");
  const amountText = `₹${amountNumber}`;
  const revealed = couponOut;

  const openGift = () => {
    unlockFireworksAudio();

    setOpened(true);
  };

  // Continue: melt into the navbar card when there is one; this page hides
  // the navbar, so normally go straight on with a short fade (no waiting).
  const leaveTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(leaveTimerRef.current), []);
  const handleContinue = () => {
    if (leaving || melting) return;
    const target = cardRef.current?.querySelector(".nav-card__visual") || cardRef.current;
    if (target && target.offsetParent !== null && !prefersReducedMotion()) {
      setMelting(true);
      return;
    }
    setLeaving(true);
    leaveTimerRef.current = setTimeout(() => nextRef.current?.(), QUICK_LEAVE);
  };

  return (
      <div
          className={`rw ${leaving ? "is-leaving" : ""} ${revealed ? "is-revealed" : ""} ${opened ? "is-opened" : ""} ${
              scene ? `rw--theme rw--${scene.key}` : ""
          } ${useOplusArt ? "rw--oplus" : ""
          }`}
      >
        <AppNavbar
            logoSrc={fullBrandLogoUrl}
            fallbackLogo={truvishLogo}
            balance={landed ? targetValue : null}
            onCardClick={onCodeHistory}
            cardRef={cardRef}
            gulp={landed}
            gulpText={`+₹${targetValue.toLocaleString("en-IN")}`}
        />

        {/* SCENE BACKGROUND (light mint ribbons, phone / desktop art) */}
        <div className="rw__bg" aria-hidden="true" />

        {/* occasion scene (e.g. Diwali) fades in once the box is open */}
        {scene && (
            <div
                className={`rw__scene ${revealed ? "is-on" : ""}`}
                style={{ backgroundImage: `url(${sceneImage})` }}
                aria-hidden="true"
            >
              <img className="rw__scene-img" src={sceneImage} alt="" />
            </div>
        )}

        <main className="rw__main">
          {/* the artwork itself says "Thank you" → keep the title for screen readers only */}
          {occasionTitle && revealed && scene?.textInArt && (
              <h1 className="rw__sr-only">{occasionTitle}</h1>
          )}
          {occasionTitle && revealed && !scene?.textInArt && (
              <div className="rw__occasion" key={occasionTitle}>
                <span className="rw__occasion-spark" aria-hidden="true">✦</span>
                <h1>{occasionTitle}</h1>
                <span className="rw__occasion-spark" aria-hidden="true">✦</span>
              </div>
          )}

          <div className="rw__stage" ref={stageRef}>
            <RewardReveal
                open={opened}
                onOpen={openGift}
                onCouponOut={() => setCouponOut(true)}
                onBurst={playGiftOpenSound}
            >
              <div
                  ref={couponRef}
                  className={`rw-coupon ${counted ? "is-counted" : ""} ${
                      melting ? "is-melted" : ""
                  }`}
              >
                <img className="rw-coupon__art" src={rewardCardImg} alt="" />
                <div className="rw-coupon__txt">
                  <strong
                      className="rw-coupon__amount"
                      style={{ "--len": targetValue.toLocaleString("en-IN").length }}
                  >
                    <sup>₹</sup>
                    {amountNumber}
                  </strong>
                </div>
              </div>
            </RewardReveal>

            <div className={`rw__hint ${opened ? "is-hidden" : ""}`}>
              <i aria-hidden="true" />
              Tap the gift to open
            </div>
          </div>

          <button
              type="button"
              className={`rw__cta ${revealed && !melting ? "is-visible" : ""}`}
              onClick={handleContinue}
              tabIndex={revealed && !melting ? 0 : -1}
          >
            Continue <span className="rw__cta-arrow" aria-hidden="true">→</span>
          </button>
        </main>

        {/* CONFETTI (like the reveal creative) + PATAKHA FIREWORKS */}
        <Confetti active={couponOut} colors={scene?.confetti} />
        {!scene?.noFireworks && <Fireworks active={counted} />}

        {/* MELT LAYER (liquid coupon flowing into the navbar card) */}
        <div className="rw-melt" aria-hidden="true">
          <div className="rw-melt__blob" ref={blobRef}>
            <div className="rw-melt__content">
              <strong className="rw-coupon__amount">{amountText}</strong>
            </div>
          </div>
          {DROPS.map((_, i) => (
              <span
                  key={i}
                  className="rw-melt__drop"
                  ref={(el) => {
                    dropRefs.current[i] = el;
                  }}
              />
          ))}
        </div>

        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
          <defs>
            <filter id="rw-goo">
              <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
              <feColorMatrix
                  in="blur"
                  mode="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
                  result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
        </svg>
      </div>
  );
};

export default RewardCard;

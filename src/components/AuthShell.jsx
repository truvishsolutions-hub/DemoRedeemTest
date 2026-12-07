import React from "react";
import { FiArrowLeft, FiLock, FiZap, FiShield, FiGift, FiMail, FiPhone } from "react-icons/fi";
// Same layout + styles as the code-entry landing, so the card stays in
// exactly the same place on every step (code → phone → OTP).
import "../CodeEnter/TruvCod.css";
import "./AuthShell.css";
import RedeemSteps from "./RedeemSteps";
import RedeemGuide from "./RedeemGuide";

import logo from "../assets/logo/TVBG.png";
import heroImg from "../assets/landing/hero.jpg";
import amazonLogo from "../assets/landing/amazon.png";
import myntraLogo from "../assets/landing/myntra.png";
import flipkartLogo from "../assets/landing/flipkart.png";
import swiggyLogo from "../assets/landing/swiggy.png";
import zomatoLogo from "../assets/landing/zomato.png";

// TODO: replace with real support contact details (same as the landing)
const SUPPORT_EMAIL = "hello@truvish.com";
const SUPPORT_PHONE = "+91 99009 45241";

const BRANDS = [
  { name: "Amazon", src: amazonLogo },
  { name: "Myntra", src: myntraLogo },
  { name: "Flipkart", src: flipkartLogo },
  { name: "Swiggy", src: swiggyLogo },
  { name: "Zomato", src: zomatoLogo },
];

const FEATURES = [
  { icon: FiGift, title: "Choose gift cards", sub: "from your favorite brands" },
  { icon: FiShield, title: "OTP Verified", sub: "safe & secure redemption" },
  { icon: FiZap, title: "Instant Delivery", sub: "get your voucher right away" },
];

/**
 * Phone-number / OTP step shell.
 * `title` / `sub` go in the card; `children` is the step's form.
 */
const AuthShell = ({ title, sub, secureText, onBack, backLabel = "Go back", step = 2, children }) => (
  <div className="lp">
    <RedeemGuide current={step} />

    {onBack && (
      <button type="button" className="ap__back" onClick={onBack} aria-label={backLabel}>
        <FiArrowLeft />
      </button>
    )}

    {/* ================= TOP BAR ================= */}
    <header className="lp__top lp__top--with-back">
      <div className="lp__brand">
        <img src={logo} alt="" className="lp__brand-logo" />
        <span>TRUVISH</span>
      </div>
      <div className="lp__trusted lp__trusted--top">
        <span>Popular brands</span>
        <div className="lp__logos">
          {BRANDS.map((b) => (
            <img key={b.name} src={b.src} alt={b.name} />
          ))}
        </div>
      </div>
    </header>

    <main className="lp__main">
      {/* ================= LEFT: MESSAGE ================= */}
      <section className="lp__intro">
        <span className="lp__eyebrow">Rewards for a brighter you</span>
        <h1 className="lp__title">
          Your rewards <span>are waiting</span>
        </h1>
        <p className="lp__lead">
          Verify your number to unlock instant gift cards from your favorite brands.
        </p>

        <ul className="lp__features">
          {FEATURES.map(({ icon, title: t, sub: s }) => (
            <li key={t}>
              <span className="lp__feature-icon">{React.createElement(icon)}</span>
              <span>
                <strong>{t}</strong>
                <small>{s}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* ================= CENTRE: GIFT ART ================= */}
      <div className="lp__art">
        <img src={heroImg} alt="" aria-hidden="true" />
        <div className="lp__mbrand">
          <img src={logo} alt="Truvish" />
          <strong>TRUVISH</strong>
          <span>Rewards for a brighter you</span>
        </div>
      </div>

      {/* ================= RIGHT: STEP CARD ================= */}
      <section className="lp__card">
        <div className="lp__card-logo">
          <img src={logo} alt="Truvish" />
          <span>TRUVISH</span>
        </div>

        <h2 className="lp__card-title">{title}</h2>
        {sub && <p className="lp__card-sub">{sub}</p>}

        {/* mobile-only card heading (same as landing) */}
        <div className="lp__mhead">
          <span className="lp__maccent" aria-hidden="true" />
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>

        <div className="ap__form">{children}</div>

        {secureText && (
          <p className="lp__secure">
            <span className="lp__secure-icon">
              <FiLock />
            </span>
            {secureText}
          </p>
        )}

        <RedeemSteps current={step} />
      </section>
    </main>

    {/* SUPPORT FOOTER */}
    <footer className="tc-footer">
      <span className="tc-footer__title">Need help?</span>
      <span className="tc-footer__row">
        <span className="tc-footer__item">
          <FiMail />
          {SUPPORT_EMAIL}
        </span>
        <span className="tc-footer__dot" aria-hidden="true">•</span>
        <span className="tc-footer__item">
          <FiPhone />
          {SUPPORT_PHONE}
        </span>
      </span>
    </footer>
  </div>
);

export default AuthShell;

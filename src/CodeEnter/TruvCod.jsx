import React, { useState } from "react";

import {
  FiMail,
  FiPhone,
  FiGift,
  FiShield,
  FiZap,
  FiStar,
  FiSmartphone,
} from "react-icons/fi";

import "../CodeEnter/TruvCod.css";

import FieldError from "../components/FieldError";
import RedeemSteps from "../components/RedeemSteps";
import RedeemGuide from "../components/RedeemGuide";

import {
  cleanCode,
  toApiCode,
  useCodeInput,
} from "../utils/codeFormat";

import { fetchCard } from "../utils/cardsApi";

import heroImg from "../assets/landing/hero.jpg";
import amazonLogo from "../assets/landing/amazon.png";
import myntraLogo from "../assets/landing/myntra.png";
import flipkartLogo from "../assets/landing/flipkart.png";
import swiggyLogo from "../assets/landing/swiggy.png";
import zomatoLogo from "../assets/landing/zomato.png";
import logo from "../assets/logo/TVBG.png";

// =====================================================
// FONTS
// =====================================================

import "@fontsource/lato/300.css";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/lato/900.css";

// =====================================================
// SUPPORT DETAILS
// =====================================================

const SUPPORT_EMAIL = "hello@truvish.com";
const SUPPORT_PHONE = "+91 99009 45241";

// =====================================================
// POPULAR BRANDS
// =====================================================

const BRANDS = [
  { name: "Amazon", src: amazonLogo },
  { name: "Myntra", src: myntraLogo },
  { name: "Flipkart", src: flipkartLogo },
  { name: "Swiggy", src: swiggyLogo },
  { name: "Zomato", src: zomatoLogo },
];

// =====================================================
// FEATURES
// =====================================================

const FEATURES = [
  {
    icon: FiGift,
    title: "Choose gift cards",
    sub: "from your favorite brands",
  },
  {
    icon: FiShield,
    title: "OTP Verified",
    sub: "safe & secure redemption",
  },
  {
    icon: FiZap,
    title: "Instant Delivery",
    sub: "get your voucher right away",
  },
];

// =====================================================
// MAIN COMPONENT
// =====================================================

const TruvCod = ({
                   onSuccess,
                   onLogin,
                   onVerifyCode,
                   redemptionSlug = "",
                   companyBranding = null,
                   companyBrandingLoading = false,
                   companyBrandingError = "",
                 }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { code, inputProps } = useCodeInput(() => setError(""));

  // A company link uses its company logo/name. The regular root URL
  // continues to use the existing Truvish logo without any UI change.
  const isCompanyLink = Boolean(redemptionSlug);
  const displayLogo = companyBranding?.logoUrl || logo;
  const displayName = companyBranding?.companyName || "TRUVISH";

  // =====================================================
  // 1. VERIFY TRUVISH CODE
  // =====================================================

  const handleRedeem = async () => {
    if (loading) return;

    if (!cleanCode(code)) {
      setError("Please enter your code");
      return;
    }

    const finalCode = toApiCode(code);

    if (!finalCode) {
      setError("Invalid code format. Please check your code.");
      return;
    }

    if (isCompanyLink && companyBrandingLoading) {
      setError("Loading company details. Please try again in a moment.");
      return;
    }

    if (isCompanyLink && (companyBrandingError || !companyBranding?.companyName)) {
      setError(
          companyBrandingError ||
          "This company redemption link is unavailable. Please check the link."
      );
      return;
    }

    setError("");
    setLoading(true);

    try {
      // On a company URL, App.jsx supplies the company-scoped verify callback.
      // That endpoint checks code ownership against the URL's company ID.
      // On the old root URL, keep the existing generic verify API.
      if (isCompanyLink && typeof onVerifyCode !== "function") {
        throw new Error(
            "Company-specific code verification is unavailable. Please refresh this redemption link."
        );
      }

      const res =
          typeof onVerifyCode === "function"
              ? await onVerifyCode(finalCode)
              : await fetchCard(finalCode);

      if (!res || !res.ok) {
        setError(res?.message || res?.error || "Invalid Truvish code");
        return;
      }

      if (!res.card) {
        setError("Unable to retrieve Truvish code information.");
        return;
      }

      const verifiedCard = {
        ...res.card,
        code: res.card.code || finalCode,
        codeType:
            res.card.codeType || res.card.code_type || null,
        existingPhone: res.card.existingPhone || null,
        redemptionMode: res.card.redemptionMode || "WITH_OTP",
        value: Number(res.card.value || 0),
        clientBrand: Array.isArray(res.card.clientBrand)
            ? res.card.clientBrand
            : [],
        clientCategory: Array.isArray(res.card.clientCategory)
            ? res.card.clientCategory
            : [],
        clientImg: res.card.clientImg || companyBranding?.logoUrl || null,
        clientName: res.card.clientName || companyBranding?.companyName || null,
        redemptionSlug: redemptionSlug || null,
      };

      if (typeof onSuccess === "function") {
        await onSuccess(verifiedCard);
      } else {
        setError("Unable to continue. Please refresh and try again.");
      }
    } catch (err) {
      console.error("Truvish code verification error:", err);
      setError(
          err?.message ||
          "Something went wrong while verifying your code."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // 2. ENTER KEY SUPPORT
  // =====================================================

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleRedeem();
    }
  };

  // =====================================================
  // 3. RETURNING USER LOGIN
  // =====================================================

  const handleLogin = () => {
    if (loading) return;

    setError("");

    if (typeof onLogin === "function") {
      onLogin();
    } else {
      setError("Login is temporarily unavailable. Please try again.");
    }
  };

  // =====================================================
  // RENDER UI
  // =====================================================

  return (
      <div className="lp">
        <RedeemGuide current={1} />

        {/* TOP BAR */}
        <header className="lp__top">
          <div className="lp__brand">
            <img
                src={displayLogo}
                alt={displayName}
                className="lp__brand-logo"
            />
            <span>{displayName}</span>
          </div>

          <div className="lp__trusted lp__trusted--top">
            <span>Popular brands</span>
            <div className="lp__logos">
              {BRANDS.map((brand) => (
                  <img key={brand.name} src={brand.src} alt={brand.name} />
              ))}
            </div>
          </div>
        </header>

        {/* MAIN */}
        <main className="lp__main">
          {/* LEFT SECTION */}
          <section className="lp__intro">
            <span className="lp__eyebrow">Rewards for a brighter you</span>

            <h1 className="lp__title">
              Your rewards <span>are waiting</span>
            </h1>

            <p className="lp__lead">
              Enter your reward code to unlock instant gift cards from your favorite brands.
            </p>

            <ul className="lp__features">
              {FEATURES.map(({ icon, title, sub }) => (
                  <li key={title}>
                <span className="lp__feature-icon">
                  {React.createElement(icon)}
                </span>
                    <span>
                  <strong>{title}</strong>
                  <small>{sub}</small>
                </span>
                  </li>
              ))}
            </ul>
          </section>

          {/* CENTRE GIFT ART */}
          <div className="lp__art">
            <img src={heroImg} alt="" aria-hidden="true" />

            {/* Mobile-only brand */}
            <div className="lp__mbrand">
              <img src={displayLogo} alt={displayName} />
              <strong>{displayName}</strong>
              <span>Rewards for a brighter you</span>
            </div>
          </div>

          {/* RIGHT CODE CARD */}
          <section className="lp__card">
            {/* Company logo replaces Truvish logo only on company links. */}
            <div className="lp__card-logo">
              <img src={displayLogo} alt={displayName} />
              <span>{displayName}</span>
            </div>

            <h2 className="lp__card-title">
              Unlock your <em>reward</em>
            </h2>

            <p className="lp__card-sub">
              Enter your Truvish code to access your gift card.
            </p>

            {/* Mobile-only heading */}
            <div className="lp__mhead">
              <span className="lp__maccent" aria-hidden="true" />
              <h2>
                Your reward <span>is waiting</span>
              </h2>
              <p>
                Enter your reward code to securely access your reward.
              </p>
            </div>

            {isCompanyLink && companyBrandingLoading && (
                <p className="lp__card-sub" role="status">
                  Loading {companyBranding?.companyName || "company"} details...
                </p>
            )}

            {/* REWARD CODE INPUT */}
            <label className="lp__label" htmlFor="truvish-code">
              Reward code
            </label>

            <div className={`lp__field ${error ? "tv-invalid" : ""}`}>
              <FiGift className="lp__field-icon" aria-hidden="true" />
              <input
                  {...inputProps}
                  id="truvish-code"
                  aria-invalid={!!error}
                  aria-describedby={error ? "truvish-code-error" : undefined}
                  disabled={loading || (isCompanyLink && companyBrandingLoading)}
                  onKeyDown={handleKeyPress}
              />
            </div>

            <FieldError message={error || companyBrandingError} />

            {/* CONTINUE BUTTON */}
            <button
                type="button"
                className="lp__btn"
                onClick={handleRedeem}
                disabled={
                    loading ||
                    (isCompanyLink &&
                        (companyBrandingLoading ||
                            Boolean(companyBrandingError) ||
                            !companyBranding?.companyName))
                }
            >
              {loading ? (
                  <>
                    <span className="btn-spinner" />
                    Verifying...
                  </>
              ) : (
                  <>
                    Continue
                    <span className="lp__btn-arrow">→</span>
                  </>
              )}
            </button>

            {/* EXISTING USER LOGIN */}
            <button
                type="button"
                className="lp__secure lp__signin"
                onClick={handleLogin}
                disabled={loading}
            >
            <span className="lp__secure-icon lp__signin-icon">
              <FiSmartphone />
            </span>
              <span>
              Already a user? <b>Sign in with mobile</b>
            </span>
              <span className="lp__signin-arrow" aria-hidden="true">
              →
            </span>
            </button>

            <RedeemSteps current={1} />
          </section>

          {/* MOBILE STATS */}
          <div className="lp__mstats">
            <div>
              <span className="lp__mstat-icon"><FiShield /></span>
              <span><strong>100%</strong><small>Secure</small></span>
            </div>
            <div>
              <span className="lp__mstat-icon"><FiZap /></span>
              <span><strong>Instant</strong><small>Rewards</small></span>
            </div>
            <div>
              <span className="lp__mstat-icon"><FiStar /></span>
              <span><strong>Top</strong><small>Brands</small></span>
            </div>
          </div>

          {/* MOBILE POPULAR BRANDS */}
          <div className="lp__trusted lp__trusted--mobile">
            <span className="lp__divider">Popular brands</span>
            <div className="lp__logos">
              {BRANDS.map((brand) => (
                  <img key={brand.name} src={brand.src} alt={brand.name} />
              ))}
              <span className="lp__more" aria-hidden="true">•••</span>
            </div>
          </div>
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
};

export default TruvCod;

import React from "react";
import "./AppNavbar.css";

const formatINR = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

/**
 * Top navbar shared by the reward reveal page and the brand page, so the
 * transition between them feels like one screen.
 *
 * The "card" button on the right is where the reward coupon melts into;
 * tapping it opens the code history.
 */
const AppNavbar = ({
  logoSrc,
  fallbackLogo,
  title,
  subtitle,
  balance = null,
  onCardClick,
  cardRef,
  gulp = false,
  gulpText = "",
  dark = false,
  onAddCard, // shows "+ Add card" beside the wallet when given
}) => {
  const hasBalance = balance !== null && balance !== undefined;

  return (
    <header className={`app-nav ${dark ? "app-nav--dark" : ""}`}>
      <div className="app-nav__inner">
        <div className="app-nav__left">
          <img
            src={logoSrc || fallbackLogo}
            alt="Logo"
            className="app-nav__logo"
            onError={(e) => {
              if (fallbackLogo && e.currentTarget.src !== fallbackLogo) {
                e.currentTarget.src = fallbackLogo;
              }
            }}
          />

          {(title || subtitle) && (
            <div className="app-nav__titles">
              {title && <span className="app-nav__title">{title}</span>}
              {subtitle && (
                <span className="app-nav__subtitle">{subtitle}</span>
              )}
            </div>
          )}
        </div>

        <div className="app-nav__right">
        {/* only passed for users who signed in with OTP */}
        {onAddCard && (
          <button
            type="button"
            className="nav-add"
            onClick={onAddCard}
            aria-label="Add a reward card"
          >
            <span className="nav-add__icon" aria-hidden="true">+</span>
            <span className="nav-add__text">Add card</span>
          </button>
        )}

        <button
          type="button"
          ref={cardRef}
          className={`nav-card ${gulp ? "is-gulp" : ""} ${
            hasBalance ? "" : "is-empty"
          }`}
          onClick={onCardClick}
          aria-label="My card – view code history"
        >
          <span className="nav-card__visual" aria-hidden="true">
            <span className="nav-card__chip" />
            <span className="nav-card__lines" />
            <span className="nav-card__shine" />
          </span>

          <span className="nav-card__text">
            <strong key={hasBalance ? "bal" : "empty"}>
              {hasBalance ? formatINR(balance) : "My Card"}
            </strong>
            <small>{hasBalance ? "My Card · History" : "Tap for history"}</small>
          </span>

          <span className="nav-card__ring" aria-hidden="true" />
          {gulp && gulpText && (
            <span className="nav-card__plus" aria-hidden="true">
              {gulpText}
            </span>
          )}
        </button>
        </div>
      </div>
    </header>
  );
};

export default AppNavbar;

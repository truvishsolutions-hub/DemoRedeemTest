import React, { useMemo, useState } from "react";
import "./RedeemDetailsPopup.css";

import { FaRegCopy } from "react-icons/fa6";
import { CiShare2 } from "react-icons/ci";

import ShareVoucherDetails from "./ShareVoucherDetails";
import { toTermPoints } from "../utils/points";

const CopyRow = ({ field, label, value, copiedField, onCopy }) => (
  <div className="rdp-copy">
    <span className="rdp-copy__label">{label}</span>
    <div className="rdp-copy__row">
      <strong>{value}</strong>
      <button
        type="button"
        className={`rdp-copy__btn ${copiedField === field ? "is-copied" : ""}`}
        onClick={() => onCopy(field, value)}
        disabled={!value || value === "-"}
        aria-label={`Copy ${label}`}
      >
        {copiedField === field ? "Copied" : <FaRegCopy />}
      </button>
    </div>
  </div>
);

const RedeemDetailsPopup = ({ voucher, onClose }) => {
  const [copiedField, setCopiedField] = useState("");
  const [showShare, setShowShare] = useState(false);
  const [showShareSuccess, setShowShareSuccess] = useState(false);

  const steps = useMemo(() => {
    if (!voucher) return [];

    if (Array.isArray(voucher.redemptionProcess)) {
      return voucher.redemptionProcess.filter(Boolean);
    }

    return String(voucher.redemptionProcess || "")
      .split(/\r?\n|,/)
        .map((s) => s.trim().replace(/^and\s+/i, "").replace(/\.$/, ""))
        .filter(Boolean)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  }, [voucher]);

  const safeUrl = (url) => {
    if (!url) return "";
    return String(url).trim();
  };

  const handleCopy = async (field, value) => {
    if (!value || value === "-") return;

    try {
      await navigator.clipboard.writeText(String(value));

      setCopiedField(field);

      setTimeout(() => {
        setCopiedField("");
      }, 1200);
    } catch (error) {
      console.error("Copy failed:", error);
      alert("Copy failed");
    }
  };

  const handleShareSuccess = () => {
    setShowShareSuccess(true);

    setTimeout(() => {
      setShowShareSuccess(false);
    }, 3000);
  };

  if (!voucher) return null;

  const voucherNumber = voucher.voucher || "-";
  const voucherPin = voucher.pin || "-";

  const brandName = voucher.inventoryVoucherName || voucher.brandName || "Gift card";
  const amount = Number(voucher.selectedValue || voucher.redeemedValue || 0);

  return (
    <>
      {/* SUCCESS TOP */}
      <div className={`top-success ${showShareSuccess ? "show-success" : ""}`}>
        <div className="success-icon">✓</div>
        <div>
          <h4>Voucher Shared</h4>
          <p>Voucher details sent successfully</p>
        </div>
      </div>

      <div
        className="rdp-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="rdp-sheet" role="dialog" aria-modal="true" aria-label="Your voucher">
          <span className="rdp-handle" aria-hidden="true" />

          <button className="rdp-close" onClick={onClose} type="button" aria-label="Close">
            ✕
          </button>

          <div className="rdp-scroll">
            {/* success header */}
            <div className="rdp-hero">
              <span className="rdp-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="30" height="30">
                  <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h3>Your voucher is ready!</h3>
              <p>Use the details below to redeem your gift card.</p>
            </div>

            {/* ticket */}
            <div className="rdp-ticket">
              <div className="rdp-ticket__top">
                <div className="rdp-ticket__logo">
                  {voucher.inventoryVoucherLogoUrl ? (
                    <img
                      src={voucher.inventoryVoucherLogoUrl}
                      alt={brandName}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <span>{brandName.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="rdp-ticket__info">
                  <span>Gift card</span>
                  <h4>{brandName}</h4>
                </div>
                <div className="rdp-ticket__amount">
                  <small>Value</small>
                  <strong>₹{amount.toLocaleString("en-IN")}</strong>
                </div>
              </div>

              <div className="rdp-ticket__sep" aria-hidden="true">
                <i className="rdp-cut rdp-cut--l" />
                <i className="rdp-dash" />
                <i className="rdp-cut rdp-cut--r" />
              </div>

              <div className="rdp-ticket__codes">
                <CopyRow field="voucher" label="Voucher number" value={voucherNumber} copiedField={copiedField} onCopy={handleCopy} />
                <CopyRow field="pin" label="PIN" value={voucherPin} copiedField={copiedField} onCopy={handleCopy} />
              </div>

              <p className="rdp-expiry">
                Valid till <strong>{voucher.validityTill || "-"}</strong>
              </p>
            </div>

            {/* actions */}
            <div className="rdp-actions">
              {voucher.inventoryVoucherBrandUrl ? (
                <a
                  href={safeUrl(voucher.inventoryVoucherBrandUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rdp-btn rdp-btn--primary"
                >
                  Shop now <span aria-hidden="true">↗</span>
                </a>
              ) : null}

              <button type="button" className="rdp-btn rdp-btn--ghost" onClick={() => setShowShare(true)}>
                <CiShare2 size={20} />
                Share
              </button>
            </div>

            {steps.length > 0 && (
              <div className="rdp-steps">
                <h4>How to redeem</h4>
                <ol>
                  {steps.map((s, i) => (
                    <li key={i}>
                      <span>{i + 1}</span>
                      <p>{s}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {voucher.termCondition && (
              <details className="tnc tnc--details">
                <summary>Terms &amp; Conditions</summary>
                <ol className="tnc-points">
                  {toTermPoints(voucher.termCondition).map((t, i) => (
                    <li key={i}>
                      <span>{i + 1}</span>
                      <p>{t}</p>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        </div>
      </div>

      {/* SHARE MODAL */}
      <ShareVoucherDetails
        open={showShare}
        onClose={() => setShowShare(false)}
        onSuccess={handleShareSuccess}
        voucher={voucher}
      />
    </>
  );
};

export default RedeemDetailsPopup;

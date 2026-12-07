import React, { useEffect } from "react";
import { IoClose } from "react-icons/io5";
import { FiFileText, FiList } from "react-icons/fi";
import "./BrandInfoSheet.css";
import { toTermPoints } from "../utils/points";

/**
 * Brand details: terms & conditions + how to redeem.
 * Bottom sheet on phones, centred dialog on larger screens.
 */
const BrandInfoSheet = ({ brand, logoUrl, onClose }) => {
  const open = !!brand;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const name = brand.inventoryVoucherName || "Gift card";
  const terms = String(brand.termCondition || "").trim();
  const steps = toTermPoints(brand.redemptionProcess || brand.howToRedeem);

  return (
    <div
      className="bis-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bis-sheet" role="dialog" aria-modal="true" aria-labelledby="bis-title">
        <span className="bis-handle" aria-hidden="true" />

        <header className="bis-head">
          <div className="bis-logo">
            {logoUrl ? <img src={logoUrl} alt="" /> : <span>{name.charAt(0)}</span>}
          </div>
          <div className="bis-titles">
            <h3 id="bis-title">{name}</h3>
            {brand.inventoryVoucherCatogry && <span>{brand.inventoryVoucherCatogry}</span>}
          </div>
          <button type="button" className="bis-close" onClick={onClose} aria-label="Close">
            <IoClose />
          </button>
        </header>

        <div className="bis-body">
          <section className="bis-block">
            <h4>
              <FiFileText aria-hidden="true" />
              Terms &amp; Conditions
            </h4>
            {terms ? (
              <ul className="bis-steps">
                {toTermPoints(terms).map((t, i) => (
                  <li key={i}>
                    <span aria-hidden="true" />
                    <p>{t}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bis-empty">No terms available for this brand.</p>
            )}
          </section>

          {steps.length > 0 && (
            <section className="bis-block">
              <h4>
                <FiList aria-hidden="true" />
                How to redeem
              </h4>
              <ul className="bis-steps">
                {steps.map((s, i) => (
                  <li key={i}>
                    <span aria-hidden="true" />
                    <p>{s}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <footer className="bis-foot">
          <button type="button" className="bis-done" onClick={onClose}>
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
};

export default BrandInfoSheet;

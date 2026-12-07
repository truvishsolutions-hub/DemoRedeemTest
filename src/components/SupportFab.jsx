import React, { useEffect, useRef, useState } from "react";
import { FiHeadphones, FiMail, FiPhone, FiX } from "react-icons/fi";
import "./SupportFab.css";

/**
 * Floating "Need help?" button (bottom-left). Tapping it slides out a small
 * card beside it with the support email and phone number.
 */
const SupportFab = ({ email, phone }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`sf ${open ? "is-open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="sf__btn"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close support" : "Need help? Contact support"}
        aria-expanded={open}
      >
        <span className="sf__btn-icon sf__btn-icon--help">
          <FiHeadphones />
        </span>
        <span className="sf__btn-icon sf__btn-icon--close">
          <FiX />
        </span>
      </button>

      <div className="sf__panel" role="dialog" aria-label="Support" aria-hidden={!open}>
        <div className="sf__head">
          <strong>Need help?</strong>
          <span>We&apos;re here for you</span>
        </div>

        <div className="sf__row">
          <span className="sf__row-icon">
            <FiMail />
          </span>
          <span className="sf__row-text">
            <small>Email us</small>
            <b>{email}</b>
          </span>
        </div>

        <div className="sf__row">
          <span className="sf__row-icon">
            <FiPhone />
          </span>
          <span className="sf__row-text">
            <small>Call us</small>
            <b>{phone}</b>
          </span>
        </div>
      </div>
    </div>
  );
};

export default SupportFab;

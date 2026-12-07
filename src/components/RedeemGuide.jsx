import React, { useEffect, useRef, useState } from "react";
import { FiHelpCircle, FiX, FiCheck } from "react-icons/fi";
import { STEPS } from "./redeemStepsData";
import "./RedeemGuide.css";

/**
 * Phones only: a small "How to redeem" button in the top-right corner.
 * Tapping it slides a card out beside it with the 3 redeem steps.
 * `current` is the 1-based step the user is on.
 */
const RedeemGuide = ({ current = 1 }) => {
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
    <div className={`rg ${open ? "is-open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="rg__btn"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close how to redeem" : "How to redeem"}
        aria-expanded={open}
      >
        {open ? <FiX /> : <FiHelpCircle />}
      </button>

      <div className="rg__panel" role="dialog" aria-label="How to redeem" aria-hidden={!open}>
        <strong className="rg__title">How to redeem</strong>
        <ol className="rg__list">
          {STEPS.map(({ icon, title, sub }, i) => {
            const n = i + 1;
            const state = n < current ? "done" : n === current ? "active" : "";
            return (
              <li key={title} className={state ? `is-${state}` : ""}>
                <span className="rg__icon">
                  {React.createElement(state === "done" ? FiCheck : icon)}
                </span>
                <span className="rg__text">
                  <b>
                    {n}. {title}
                  </b>
                  <small>{sub}</small>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

export default RedeemGuide;

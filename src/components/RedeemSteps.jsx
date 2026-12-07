import React from "react";
import { FiCheck } from "react-icons/fi";
import { STEPS } from "./redeemStepsData";

/**
 * "How to redeem" strip shown at the bottom of the code / phone / OTP card.
 * `current` is the 1-based step the user is on; earlier steps show a tick.
 */
const RedeemSteps = ({ current = 1 }) => (
  <div className="lp__trusted lp__trusted--card">
    <span className="lp__divider">How to redeem</span>
    <ol className="lp__steps">
      {STEPS.map(({ icon, title, sub }, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "active" : "";
        return (
          <li key={title} className={`lp__step ${state ? `is-${state}` : ""}`}>
            <span className="lp__step-icon">
              {React.createElement(state === "done" ? FiCheck : icon)}
              <em>{n}</em>
            </span>
            <strong>{title}</strong>
            <small>{sub}</small>
          </li>
        );
      })}
    </ol>
  </div>
);

export default RedeemSteps;

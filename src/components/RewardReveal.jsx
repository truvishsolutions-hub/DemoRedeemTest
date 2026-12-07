import React, { useEffect, useRef, useState } from "react";
import "./RewardReveal.css";

import boxClosed from "../assets/reveal/box-closed.png";

const SHAKE_MS = 750; // jiggle before the box bursts open

/**
 * Gift-box reveal (same sequence as the Truvish "Reward Reveal" creative):
 * idle  → closed box floats, waiting for a tap
 * shake → box jiggles and grows
 * go    → flash + burst (light box), light rays spin and
 *         `children` (the reward card) rises into place.
 */
const RewardReveal = ({ open = false, onOpen, onCouponOut, onBurst, children }) => {
  const [burst, setBurst] = useState(false);
  const cbRef = useRef(onCouponOut);
  const burstRef = useRef(onBurst);
  const phase = !open ? "idle" : burst ? "go" : "shake";

  useEffect(() => {
    cbRef.current = onCouponOut;
    burstRef.current = onBurst;
  }, [onCouponOut, onBurst]);

  useEffect(() => {
    if (!open) return;
    const t1 = setTimeout(() => {
      setBurst(true);
      burstRef.current?.();
    }, SHAKE_MS);
    const t2 = setTimeout(() => cbRef.current?.(), SHAKE_MS + 350);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [open]);

  const tappable = phase === "idle" && typeof onOpen === "function";

  return (
    <div className={`rv rv--${phase}`}>
      <div className="rv__rays" aria-hidden="true" />


      <button
        type="button"
        className="rv__obj rv__closed"
        onClick={tappable ? onOpen : undefined}
        disabled={!tappable}
        aria-label="Open your gift"
      >
        <img src={boxClosed} alt="" />
      </button>

      <div className="rv__obj rv__card">{children}</div>

      <div className="rv__flash" aria-hidden="true" />
    </div>
  );
};

export default RewardReveal;

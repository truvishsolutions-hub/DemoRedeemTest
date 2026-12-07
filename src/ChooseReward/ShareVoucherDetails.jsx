import { API_BASE_URL as BASE_URL } from "../config/api";
// ShareVoucherDetails.jsx - FINAL UPDATED

import React, { useState } from "react";
import axios from "axios";

import "./ShareVoucherDetails.css";
import FieldError from "../components/FieldError";
import { getShortError } from "../utils/errors";

import { IoClose } from "react-icons/io5";
import { MdOutlineMail } from "react-icons/md";
import { FiUser } from "react-icons/fi";
import { IoPaperPlaneOutline, IoArrowBack } from "react-icons/io5";
import { FaWhatsapp } from "react-icons/fa";
import { FiChevronRight } from "react-icons/fi";

// Plain-text voucher message used for WhatsApp.
const buildShareText = (v = {}) => {
  const brand = v.inventoryVoucherName || v.brandName || "Gift card";
  const amount = v.selectedValue || v.redeemedValue || 0;
  const code = v.inventoryVoucherNumber || v.voucher || "-";
  const pin = v.inventoryVoucherPin || v.pin || "-";
  const validity = v.inventoryVoucherExpire || v.validityTill || "-";
  const url = v.inventoryVoucherBrandUrl || "";

  const lines = [
    "🎁 *TruVish Gift Voucher*",
    "",
    `*Brand:* ${brand}`,
    `*Amount:* ₹${Number(amount).toLocaleString("en-IN")}`,
    `*Voucher Code:* ${code}`,
    `*PIN:* ${pin}`,
    `*Valid till:* ${validity}`,
  ];
  if (url) lines.push(`*Redeem at:* ${url}`);
  return lines.join("\n");
};





export default function ShareVoucherDetails({
  open,
  onClose,
  onSuccess,
  voucher,
}) {

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("choose"); // "choose" | "email"

  const close = () => {
    setMode("choose");
    setError("");
    onClose();
  };

  const shareOnWhatsApp = () => {
    const text = encodeURIComponent(buildShareText(voucher));
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
    close();
  };

  // 🔥 SUCCESS TOP MESSAGE
  const [showSuccess, setShowSuccess] =
    useState(false);

  if (!open) return null;

  const handleSend = async () => {

    if (!email.trim()) {
      setError("Please enter email");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Invalid email");
      return;
    }

    setError("");

    try {

      setLoading(true);

      await axios.post(
        `${BASE_URL}/api/user-email/send`,
        {

          email: email.trim(),

          name: name.trim(),

          voucherCode:
            voucher.inventoryVoucherNumber ||
            voucher.voucher,

          pin:
            voucher.inventoryVoucherPin ||
            voucher.pin,

          validityTill:
            voucher.inventoryVoucherExpire ||
            voucher.validityTill,

          amount:
            voucher.selectedValue ||
            voucher.redeemedValue ||
            0,

          brandName:
            voucher.inventoryVoucherName ||
            voucher.brandName,

          brandLogo:
            voucher.inventoryVoucherLogoUrl || "",

          redemptionProcess:
            voucher.redemptionProcess || "",

          brandUrl:
            voucher.inventoryVoucherBrandUrl || "",

          companyName: "TruVish"
        }
      );

      // 🔥 SUCCESS MESSAGE SHOW
      setShowSuccess(true);

      // 🔥 CALLBACK
      if (onSuccess) {
        onSuccess();
      }

      // 🔥 CLEAR INPUTS
      setEmail("");
      setName("");

      // 🔥 AUTO HIDE + CLOSE
      setTimeout(() => {

        setShowSuccess(false);

        close();

      }, 2500);

    } catch (error) {

      console.log(error);

      setError(
        getShortError(
          error,
          "Failed to send email"
        )
      );

    } finally {

      setLoading(false);
    }
  };

  return (
    <div className="share-overlay">

      {/* 🔥 TOP SUCCESS MESSAGE */}
      <div
        className={`top-success ${
          showSuccess ? "show-success" : ""
        }`}
      >
        <div className="success-icon">
          ✓
        </div>

        <div>
          <h4>Email Sent Successfully</h4>

          <p>
            Voucher delivered to recipient inbox
          </p>
        </div>
      </div>

      <div
        className="share-backdrop"
        onClick={close}
      ></div>

      <div className="share-sheet">

        <div className="sheet-line"></div>

        <div className="share-header">

          {mode === "email" ? (
            <button
              type="button"
              className="close-btn share-back-btn"
              onClick={() => {
                setMode("choose");
                setError("");
              }}
              aria-label="Back"
            >
              <IoArrowBack />
            </button>
          ) : null}

          <h2>{mode === "email" ? "Share via Email" : "Share Voucher"}</h2>

          <button
            className="close-btn"
            onClick={close}
            aria-label="Close"
          >
            <IoClose />
          </button>

        </div>

        {mode === "choose" ? (
          <>
            <p className="share-choose-sub">Choose how you want to share</p>

            <div className="share-options">
              <button
                type="button"
                className="share-option share-option--email"
                onClick={() => setMode("email")}
              >
                <span className="share-option__icon">
                  <MdOutlineMail />
                </span>
                <span className="share-option__text">
                  <strong>Email</strong>
                  <small>Send voucher to an inbox</small>
                </span>
                <FiChevronRight className="share-option__arrow" />
              </button>

              <button
                type="button"
                className="share-option share-option--wa"
                onClick={shareOnWhatsApp}
              >
                <span className="share-option__icon">
                  <FaWhatsapp />
                </span>
                <span className="share-option__text">
                  <strong>WhatsApp</strong>
                  <small>Share voucher in a chat</small>
                </span>
                <FiChevronRight className="share-option__arrow" />
              </button>
            </div>

            <p className="share-info">
              Recipient will receive voucher details securely.
            </p>
          </>
        ) : (
        <>
        {/* EMAIL */}
        <div className="field-wrapper">

          <div className="label-row">
            <label>RECIPIENT EMAIL</label>
          </div>

          <div className={`input-box ${error ? "tv-invalid" : ""}`}>

            <MdOutlineMail />

            <input
              type="email"
              placeholder="email@example.com"
              value={email}
              aria-invalid={!!error}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
            />

          </div>

          <FieldError message={error} className="share-field-error" />

        </div>

        {/* NAME */}
        <div className="field-wrapper">

          <div className="label-row">
            <label>RECIPIENT NAME</label>
            <span>OPTIONAL</span>
          </div>

          <div className="input-box">

            <FiUser />

            <input
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={(e) =>
                setName(e.target.value)
              }
            />

          </div>

        </div>

        {/* SEND BUTTON */}
        <button
          className="send-btn"
          onClick={handleSend}
          disabled={loading}
        >

          <IoPaperPlaneOutline />

          {
            loading
              ? "Sending..."
              : "Send Now"
          }

        </button>

        <p className="share-info">
          Recipient will receive
          voucher details securely.
        </p>
        </>
        )}

      </div>

    </div>
  );
}

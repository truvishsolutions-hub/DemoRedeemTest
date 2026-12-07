
import React, { useEffect, useRef, useState } from "react";

import revealBoxClosed from "../assets/reveal/box-closed.png";
import revealCard from "../assets/reveal/reward-card.png";
import revealBgPhone from "../assets/reveal/bg-phone.jpg";
import revealBgDesktop from "../assets/reveal/bg-desktop.jpg";

import AuthShell from "../components/AuthShell";
import FieldError from "../components/FieldError";

import { sendOtp, verifyOtp } from "../utils/otpApi";

// =====================================================
// CONSTANTS
// =====================================================

const OTP_LENGTH = 4;
const RESEND_SECONDS = 30;

// =====================================================
// MASK MOBILE NUMBER
// =====================================================

const maskPhone = (num) => {
  const digits = String(num || "").replace(/\D/g, "");

  if (digits.length !== 10) {
    return digits || "XXXXXXXXXX";
  }

  return `${digits.slice(0, 2)}****${digits.slice(6)}`;
};

// =====================================================
// MAIN COMPONENT
// =====================================================

const VerifyOtp = ({
                     phone,
                     onChangeNumber,
                     onOtpVerified,
                   }) => {

  // =====================================================
  // STATES
  // =====================================================

  const [otp, setOtp] = useState(
      Array(OTP_LENGTH).fill("")
  );

  const [error, setError] = useState("");

  const [verifying, setVerifying] = useState(false);

  const [resending, setResending] = useState(false);

  const [resendIn, setResendIn] = useState(
      RESEND_SECONDS
  );

  const [notice, setNotice] = useState("");

  const inputsRef = useRef([]);


  // =====================================================
  // 1. RESEND COUNTDOWN
  // =====================================================

  useEffect(() => {

    if (resendIn <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {

      setResendIn((seconds) =>
          Math.max(0, seconds - 1)
      );

    }, 1000);

    return () => window.clearTimeout(timer);

  }, [resendIn]);


  // =====================================================
  // 2. PRELOAD REWARD REVEAL IMAGES
  // =====================================================

  useEffect(() => {

    const background =
        window.innerWidth >= 900
            ? revealBgDesktop
            : revealBgPhone;

    [
      revealBoxClosed,
      revealCard,
      background,
    ].forEach((src) => {

      const image = new Image();

      image.src = src;

    });

  }, []);


  // =====================================================
  // 3. RESET OTP WHEN PHONE CHANGES
  // =====================================================

  useEffect(() => {

    setOtp(Array(OTP_LENGTH).fill(""));

    setError("");

    setNotice("");

    setResendIn(RESEND_SECONDS);

    setVerifying(false);

    setResending(false);

  }, [phone]);


  // =====================================================
  // 4. HANDLE OTP INPUT
  // =====================================================

  const handleChange = (value, index) => {

    if (verifying || resending) {
      return;
    }

    if (!/^\d?$/.test(value)) {
      return;
    }

    const nextOtp = [...otp];

    nextOtp[index] = value;

    setOtp(nextOtp);

    if (error) {
      setError("");
    }

    if (notice) {
      setNotice("");
    }

    // Automatically focus next input.
    if (value && index < OTP_LENGTH - 1) {

      inputsRef.current[index + 1]?.focus();

    }

  };


  // =====================================================
  // 5. HANDLE OTP PASTE
  // =====================================================

  const handlePaste = (e) => {

    if (verifying || resending) {
      return;
    }

    const pasted = e.clipboardData
        .getData("text")
        .replace(/\D/g, "");

    if (!pasted) {
      return;
    }

    e.preventDefault();

    const digits = pasted
        .slice(0, OTP_LENGTH)
        .split("");

    const nextOtp = Array(OTP_LENGTH).fill("");

    digits.forEach((digit, index) => {

      nextOtp[index] = digit;

    });

    setOtp(nextOtp);

    setError("");

    setNotice("");

    const focusIndex = Math.min(
        digits.length,
        OTP_LENGTH - 1
    );

    inputsRef.current[focusIndex]?.focus();

  };


  // =====================================================
  // 6. VERIFY OTP
  //
  // Backend:
  // POST /api/redemption/otp/verify
  //
  // Backend calls:
  // verifyCustomerOtp()
  //
  // Expected response:
  // {
  //   success: true,
  //   verified: true,
  //   mobileNumber: "9876543210",
  //   accessToken: "CUSTOMER_JWT_TOKEN",
  //   tokenType: "Bearer"
  // }
  //
  // otpApi.js saves JWT into sessionStorage.
  // =====================================================

  const handleVerify = async () => {

    if (verifying || resending) {
      return;
    }

    // Validate mobile number.
    if (!phone || !/^[6-9]\d{9}$/.test(phone)) {

      setError("Invalid mobile number.");

      return;
    }

    const enteredOtp = otp.join("");


    // Validate empty OTP.
    if (!enteredOtp) {

      setError("Please enter OTP.");

      return;
    }


    // Validate OTP length.
    if (enteredOtp.length !== OTP_LENGTH) {

      setError("Please enter the complete 4-digit OTP.");

      return;
    }


    setError("");

    setNotice("");

    setVerifying(true);


    try {

      // -----------------------------------------------
      // CALL OTP VERIFICATION API
      // -----------------------------------------------

      const result = await verifyOtp(
          phone,
          enteredOtp
      );


      // -----------------------------------------------
      // OTP VERIFICATION FAILED
      // -----------------------------------------------

      if (!result?.ok) {

        setError(
            result?.message || "Invalid OTP. Please try again."
        );

        return;
      }


      // -----------------------------------------------
      // CHECK CUSTOMER JWT
      // -----------------------------------------------

      if (!result.accessToken) {

        setError(
            "Customer authentication token was not received. Please verify again."
        );

        return;
      }


      // -----------------------------------------------
      // CHECK CALLBACK
      // -----------------------------------------------

      if (typeof onOtpVerified !== "function") {

        setError(
            "Unable to continue after OTP verification."
        );

        return;
      }


      // -----------------------------------------------
      // OTP VERIFIED SUCCESSFULLY
      //
      // First-time user:
      // App.jsx maps the first Truvish code.
      //
      // Returning user:
      // App.jsx loads all mapped codes.
      //
      // -----------------------------------------------

      await onOtpVerified(result.data);

    } catch (err) {

      console.error(
          "OTP verification error:",
          err
      );

      setError(
          err?.message ||
          "Something went wrong while verifying OTP. Please try again."
      );

    } finally {

      setVerifying(false);

    }

  };


  // =====================================================
  // 7. RESEND OTP
  //
  // Backend:
  // POST /api/redemption/otp/send
  // =====================================================

  const handleResend = async () => {

    if (
        resendIn > 0 ||
        verifying ||
        resending
    ) {
      return;
    }

    setError("");

    setNotice("");

    setResending(true);

    try {

      const result = await sendOtp(phone);


      if (!result?.ok) {

        setError(
            result?.message || "Unable to resend OTP."
        );

        return;
      }


      // Clear previous OTP.
      setOtp(Array(OTP_LENGTH).fill(""));

      // Restart countdown.
      setResendIn(RESEND_SECONDS);

      // Show success message.
      setNotice("OTP sent again successfully.");

      // Focus first digit.
      inputsRef.current[0]?.focus();

    } catch (err) {

      console.error(
          "Resend OTP error:",
          err
      );

      setError(
          err?.message ||
          "Unable to resend OTP. Please try again."
      );

    } finally {

      setResending(false);

    }

  };


  // =====================================================
  // 8. KEYBOARD SUPPORT
  // =====================================================

  const handleKeyDown = (e, index) => {

    if (verifying || resending) {
      return;
    }

    if (e.key === "Enter") {

      e.preventDefault();

      handleVerify();

      return;
    }

    if (
        e.key === "Backspace" &&
        !otp[index] &&
        index > 0
    ) {

      inputsRef.current[index - 1]?.focus();

    }

    if (
        e.key === "ArrowLeft" &&
        index > 0
    ) {

      inputsRef.current[index - 1]?.focus();

    }

    if (
        e.key === "ArrowRight" &&
        index < OTP_LENGTH - 1
    ) {

      inputsRef.current[index + 1]?.focus();

    }

  };


  // =====================================================
  // 9. CHANGE PHONE NUMBER
  // =====================================================

  const handleChangeNumber = () => {

    if (verifying || resending) {
      return;
    }

    if (typeof onChangeNumber === "function") {

      onChangeNumber();

    }

  };


  // =====================================================
  // RENDER UI
  // =====================================================

  return (

      <AuthShell

          onBack={handleChangeNumber}

          backLabel="Change phone number"

          title={
            <>
              Verify your{" "}
              <br />
              <em>number</em>
            </>
          }

          sub={
            <>
              Enter the 4-digit code sent to{" "}
              <strong>
                +91 {maskPhone(phone)}
              </strong>
            </>
          }

      >

        {/* ==========================================
          OTP LABEL
      ========================================== */}

        <span className="ap__label">
        Enter OTP
      </span>


        {/* ==========================================
          OTP INPUTS
      ========================================== */}

        <div

            className={`ap-otp ${
                error ? "tv-invalid-group" : ""
            }`}

            onPaste={handlePaste}

        >

          {otp.map((digit, index) => (

              <input

                  key={index}

                  ref={(element) => {
                    inputsRef.current[index] = element;
                  }}

                  className={
                    digit ? "is-filled" : ""
                  }

                  type="text"

                  inputMode="numeric"

                  autoComplete={
                    index === 0
                        ? "one-time-code"
                        : "off"
                  }

                  maxLength={1}

                  value={digit}

                  aria-label={`OTP digit ${index + 1}`}

                  aria-invalid={!!error}

                  disabled={verifying || resending}

                  onChange={(e) => {

                    handleChange(
                        e.target.value,
                        index
                    );

                  }}

                  onKeyDown={(e) => {

                    handleKeyDown(e, index);

                  }}

              />

          ))}

        </div>


        {/* ==========================================
          ERROR MESSAGE
      ========================================== */}

        <FieldError message={error} />


        {/* ==========================================
          RESEND SUCCESS MESSAGE
      ========================================== */}

        {notice && !error && (

            <p className="ap-notice">
              {notice}
            </p>

        )}


        {/* ==========================================
          VERIFY BUTTON
      ========================================== */}

        <button

            type="button"

            className="ap-btn"

            onClick={handleVerify}

            disabled={
                verifying ||
                resending ||
                otp.some((digit) => !digit)
            }

        >

          {verifying ? (

              "Verifying..."

          ) : (

              <>
                Verify &amp; Continue

                <span aria-hidden="true">
              →
            </span>
              </>

          )}

        </button>


        {/* ==========================================
          CHANGE NUMBER / RESEND OTP
      ========================================== */}

        <div className="ap-links">


          <button

              type="button"

              className="ap-link"

              onClick={handleChangeNumber}

              disabled={verifying || resending}

          >

            Change number

          </button>


          <button

              type="button"

              className="ap-link ap-link--primary"

              onClick={handleResend}

              disabled={
                  resendIn > 0 ||
                  verifying ||
                  resending
              }

          >

            {resending

                ? "Resending..."

                : resendIn > 0

                    ? `Resend in ${resendIn}s`

                    : "Resend OTP"

            }

          </button>


        </div>

      </AuthShell>

  );

};

export default VerifyOtp;


import React, { useState } from "react";

import AuthShell from "../components/AuthShell";
import FieldError from "../components/FieldError";
import { sendOtp } from "../utils/otpApi";

// FONT
import "@fontsource/lato/300.css";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/lato/900.css";

// =====================================================
// MOBILE NUMBER HELPERS
// =====================================================

const normalizeMobile = (value) => {
  if (!value) return "";

  let mobile = String(value)
      .trim()
      .replace(/[\s()-]/g, "");

  if (mobile.startsWith("+91")) {
    mobile = mobile.substring(3);
  } else if (mobile.startsWith("91") && mobile.length === 12) {
    mobile = mobile.substring(2);
  }

  return /^[6-9]\d{9}$/.test(mobile) ? mobile : "";
};

const maskPhone = (value) => {
  const mobile = normalizeMobile(value);

  if (!mobile) return "Registered mobile number";

  return (
      mobile.slice(0, 3) +
      "****" +
      mobile.slice(7)
  );
};

// =====================================================
// MAIN COMPONENT
// =====================================================

const EnterMobile = ({
                       onBack,
                       onSendOtp,
                       existingPhone,
                       login = false,
                       checkNumber,
                     }) => {

  // =====================================================
  // STATES
  // =====================================================

  const mappedPhone = normalizeMobile(existingPhone);

  const hasExistingPhone = Boolean(existingPhone);

  const [phone, setPhone] = useState(
      () => mappedPhone || ""
  );

  const [error, setError] = useState("");

  const [sending, setSending] = useState(false);

  const [checking, setChecking] = useState(false);


  // =====================================================
  // HANDLE MOBILE INPUT
  // =====================================================

  const handlePhoneChange = (e) => {

    if (hasExistingPhone) return;

    const value = e.target.value
        .replace(/\D/g, "")
        .slice(0, 10);

    setPhone(value);

    if (error) {
      setError("");
    }
  };


  // =====================================================
  // 1. VALIDATE MOBILE NUMBER
  // =====================================================

  const validatePhone = () => {

    // Existing mapped number cannot be changed.
    if (hasExistingPhone && !mappedPhone) {

      setError(
          "Registered mobile number could not be verified. Please contact support."
      );

      return "";
    }

    const mobile = hasExistingPhone
        ? mappedPhone
        : normalizeMobile(phone);

    if (!mobile) {

      setError("Please enter your mobile number");

      return "";
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {

      setError("Please enter a valid 10-digit Indian mobile number");

      return "";
    }

    return mobile;
  };


  // =====================================================
  // 2. SEND OTP
  //
  // First-time user:
  // Mobile -> OTP
  //
  // Existing mapped code:
  // OTP goes to original mapped mobile only.
  //
  // Returning user:
  // Mobile -> Optional registered-number check -> OTP
  // =====================================================

  const handleSendOtp = async () => {

    if (sending || checking) return;

    setError("");

    const mobile = validatePhone();

    if (!mobile) return;


    try {

      // -----------------------------------------------
      // REGISTERED USER CHECK
      // -----------------------------------------------

      if (login && checkNumber) {

        setChecking(true);

        let check;

        try {

          check = await checkNumber(mobile);

        } finally {

          setChecking(false);
        }

        if (!check?.ok) {

          setError(
              check?.message ||
              "This mobile number is not registered with Truvish."
          );

          return;
        }
      }


      // -----------------------------------------------
      // SEND OTP
      // -----------------------------------------------

      setSending(true);

      const result = await sendOtp(mobile);


      if (!result?.ok) {

        setError(
            result?.message ||
            "Unable to send OTP. Please try again."
        );

        return;
      }


      // -----------------------------------------------
      // OTP SENT SUCCESSFULLY
      // -----------------------------------------------

      if (typeof onSendOtp !== "function") {

        setError(
            "Unable to continue. Please refresh and try again."
        );

        return;
      }

      // Send actual, unmasked mobile number to App.jsx.
      onSendOtp(mobile);

    } catch (err) {

      console.error("Mobile OTP error:", err);

      setError(
          err?.message ||
          "Something went wrong. Please try again."
      );

    } finally {

      setSending(false);

      setChecking(false);
    }
  };


  // =====================================================
  // 3. ENTER KEY SUPPORT
  // =====================================================

  const handleKeyDown = (e) => {

    if (e.key === "Enter") {

      e.preventDefault();

      handleSendOtp();
    }
  };


  // =====================================================
  // 4. PAGE CONTENT
  // =====================================================

  const pageTitle = login ? (
      <>
        Welcome
        <br />
        <em>back</em>
      </>
  ) : hasExistingPhone ? (
      <>
        This code is <em>already linked</em>
      </>
  ) : (
      <>
        Your reward
        <br />
        <em>is waiting</em>
      </>
  );


  const pageSubtitle = login
      ? "Sign in with your registered mobile number to access all your Truvish cards."
      : hasExistingPhone
          ? "This Truvish code is already associated with a mobile number. Verify that number to access your reward."
          : "Enter your mobile number to receive an OTP and link your Truvish code.";


  const secureMessage = login
      ? "We'll send a secure OTP to verify your identity."
      : hasExistingPhone
          ? mappedPhone
              ? `An OTP will be sent to +91 ${maskPhone(mappedPhone)}.`
              : "Please contact Truvish support to verify your registered number."
          : "Your mobile number will be permanently linked to your Truvish code after OTP verification.";


  // =====================================================
  // RENDER
  // =====================================================

  return (

      <AuthShell

          onBack={onBack}

          title={pageTitle}

          sub={pageSubtitle}

          secureText={secureMessage}

      >

        {/* ==========================================
          MOBILE NUMBER LABEL
      ========================================== */}

        <label
            className="ap__label"
            htmlFor="ap-phone"
        >
          Mobile number
        </label>


        {/* ==========================================
          PHONE INPUT
      ========================================== */}

        <div
            className={`ap-field ${
                error ? "tv-invalid" : ""
            }`}
        >

        <span className="ap-field__prefix">

          +91

        </span>


          <input

              id="ap-phone"

              type="tel"

              inputMode="numeric"

              autoComplete="tel-national"

              placeholder="Enter your mobile number"

              maxLength={10}

              aria-invalid={!!error}

              aria-describedby={
                error ? "mobile-error" : undefined
              }

              value={
                hasExistingPhone
                    ? maskPhone(existingPhone)
                    : phone
              }

              disabled={
                  sending ||
                  checking ||
                  hasExistingPhone
              }

              onChange={handlePhoneChange}

              onKeyDown={handleKeyDown}

          />

        </div>


        {/* ==========================================
          ERROR MESSAGE
      ========================================== */}

        <div id="mobile-error">

          <FieldError message={error} />

        </div>


        {/* ==========================================
          CONTINUE / SEND OTP BUTTON
      ========================================== */}

        <button

            type="button"

            className="ap-btn"

            onClick={handleSendOtp}

            disabled={
                sending ||
                checking ||
                (hasExistingPhone && !mappedPhone)
            }

        >

          {checking ? (

              "Checking number..."

          ) : sending ? (

              "Sending OTP..."

          ) : (

              <>
                Continue
                <span aria-hidden="true">→</span>
              </>

          )}

        </button>

      </AuthShell>
  );
};

export default EnterMobile;

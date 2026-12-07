import React, { useState } from "react";
import { FiMail, FiUser, FiPhone, FiArrowRight } from "react-icons/fi";
import AuthShell from "./AuthShell";
import FieldError from "./FieldError";
import "./CustomerProfile.css";

const normalizePhone = (value) => String(value || "").replace(/\D/g, "").slice(-10);

const CustomerProfile = ({ phone, onBack, onSubmit }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const cleanName = name.trim().replace(/\s+/g, " ");
    const cleanEmail = email.trim().toLowerCase();
    const mobile = normalizePhone(phone);

    if (cleanName.length < 2 || cleanName.length > 100) {
      setError("Please enter your name (2 to 100 characters).");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setError("Your verified mobile number is not valid. Please verify again.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      await onSubmit({ name: cleanName, email: cleanEmail });
    } catch (submitError) {
      setError(submitError?.message || "Unable to save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell
      title={<>Complete your <em>profile</em></>}
      sub="Just one last step before you access your Truvish rewards."
      secureText="Your profile is securely connected to your OTP-verified mobile number."
      onBack={onBack}
      backLabel="Go back"
      step={3}
    >
      <form className="customer-profile-form" onSubmit={handleSubmit} noValidate>
        <p className="customer-profile-note">
          Add your name and email once. We will use this profile for your wallet and redemption records.
        </p>

        <label className="customer-profile-label" htmlFor="customer-profile-name">Full name</label>
        <div className="customer-profile-field">
          <FiUser aria-hidden="true" />
          <input
            id="customer-profile-name"
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => { setName(event.target.value); setError(""); }}
            placeholder="Enter your full name"
            maxLength={100}
            required
            disabled={saving}
          />
        </div>

        <label className="customer-profile-label" htmlFor="customer-profile-email">Email address</label>
        <div className="customer-profile-field">
          <FiMail aria-hidden="true" />
          <input
            id="customer-profile-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => { setEmail(event.target.value); setError(""); }}
            placeholder="you@example.com"
            maxLength={254}
            required
            disabled={saving}
          />
        </div>

        <label className="customer-profile-label" htmlFor="customer-profile-phone">Verified mobile number</label>
        <div className="customer-profile-field customer-profile-field--readonly">
          <FiPhone aria-hidden="true" />
          <span className="customer-profile-country">+91</span>
          <input
            id="customer-profile-phone"
            type="tel"
            value={normalizePhone(phone)}
            readOnly
            aria-readonly="true"
          />
          <span className="customer-profile-verified">Verified</span>
        </div>

        <FieldError message={error} className="customer-profile-error" />

        <button className="customer-profile-submit" type="submit" disabled={saving}>
          <span>{saving ? "Saving profile…" : "Save and continue"}</span>
          {!saving && <FiArrowRight aria-hidden="true" />}
          {saving && <span className="customer-profile-spinner" aria-hidden="true" />}
        </button>

        <p className="customer-profile-footnote">Your mobile number is taken from your successful OTP verification and cannot be changed here.</p>
      </form>
    </AuthShell>
  );
};

export default CustomerProfile;

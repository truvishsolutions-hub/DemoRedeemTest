import React from "react";

// Colour is also set inline so the message is always red, even if a
// stale or overriding stylesheet is in play.
const ERROR_STYLE = { color: "#E02424" };

/** Short red inline error shown right under an input field. */
const FieldError = ({ message, className = "" }) => {
  if (!message) return null;

  return (
    <div
      className={`tv-field-error ${className}`}
      role="alert"
      key={message}
      style={ERROR_STYLE}
    >
      {message}
    </div>
  );
};

export default FieldError;

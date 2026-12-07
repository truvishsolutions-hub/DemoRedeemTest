import { API_BASE_URL as BASE_URL } from "../config/api";

import { getShortError } from "./errors";



export const CUSTOMER_TOKEN_KEY = "truvish_customer_token";

/**
 * Normalize Indian mobile number.
 */
const normalizeMobile = (mobileNumber) => {
  return String(mobileNumber || "")
      .replace(/\D/g, "")
      .slice(-10);
};

/**
 * Get saved customer JWT.
 */
export const getCustomerToken = () => {
  try {
    return sessionStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

/**
 * Save customer JWT.
 */
export const saveCustomerToken = (token) => {
  if (!token) return false;

  try {
    sessionStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    return true;
  } catch {
    return false;
  }
};

/**
 * Clear customer JWT.
 */
export const clearCustomerToken = () => {
  try {
    sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
};

/**
 * Read API response safely.
 * Preserves actual backend error message and HTTP status.
 */
const post = async (path, body) => {
  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: {},
      message: getShortError(
          error,
          "No internet connection. Please try again."
      ),
    };
  }

  const responseText = await response.text();

  let data = {};

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { message: responseText };
    }
  }

  const message =
      data?.message ||
      data?.error ||
      data?.detail ||
      "Request failed. Please try again.";

  return {
    ok: response.ok,
    status: response.status,
    data,
    message,
  };
};

/**
 * Send OTP.
 *
 * POST /api/redemption/otp/send
 *
 * Request:
 * {
 *   "mobileNumber": "9876543210"
 * }
 */
export const sendOtp = async (mobileNumber) => {
  const mobile = normalizeMobile(mobileNumber);

  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return {
      ok: false,
      message: "Enter a valid 10-digit Indian mobile number.",
    };
  }

  const result = await post(
      "/api/redemption/otp/send",
      { mobileNumber: mobile }
  );

  if (
      result.ok &&
      result.data?.success === true
  ) {
    return {
      ok: true,
      data: result.data,
      message:
          result.data.message || "OTP sent successfully.",
    };
  }

  console.error("OTP SEND ERROR:", {
    status: result.status,
    message: result.message,
  });

  return {
    ok: false,
    status: result.status,
    message: result.message,
  };
};

/**
 * Verify OTP and receive Customer JWT.
 *
 * POST /api/redemption/otp/verify
 *
 * Request:
 * {
 *   "mobileNumber": "9876543210",
 *   "otp": "1234"
 * }
 *
 * Expected response:
 * {
 *   "success": true,
 *   "verified": true,
 *   "message": "OTP verified successfully",
 *   "mobileNumber": "9876543210",
 *   "accessToken": "CUSTOMER_JWT",
 *   "tokenType": "Bearer"
 * }
 */
export const verifyOtp = async (mobileNumber, otp) => {
  const mobile = normalizeMobile(mobileNumber);
  const enteredOtp = String(otp || "").trim();

  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return {
      ok: false,
      message: "Enter a valid 10-digit Indian mobile number.",
    };
  }

  if (!/^\d{4}$/.test(enteredOtp)) {
    return {
      ok: false,
      message: "Enter a valid 4-digit OTP.",
    };
  }

  const result = await post(
      "/api/redemption/otp/verify",
      {
        mobileNumber: mobile,
        otp: enteredOtp,
      }
  );

  const data = result.data || {};

  // IMPORTANT:
  // A 400 response is an OTP/backend validation failure.
  // Show the actual backend message instead of a JWT error.
  if (!result.ok) {
    console.error("OTP VERIFY ERROR:", {
      status: result.status,
      message: result.message,
      response: data,
    });

    return {
      ok: false,
      status: result.status,
      message: result.message,
    };
  }

  if (
      data.success !== true ||
      data.verified !== true
  ) {
    return {
      ok: false,
      status: result.status,
      message:
          data.message ||
          "OTP verification failed. Please try again.",
    };
  }

  // Accept root-level or commonly wrapped token fields.
  const accessToken =
      data.accessToken ||
      data.token ||
      data.jwt ||
      data.data?.accessToken ||
      data.result?.accessToken ||
      "";

  if (!accessToken) {
    console.error(
        "OTP verified, but backend response has no accessToken:",
        data
    );

    return {
      ok: false,
      status: result.status,
      message:
          "OTP verified successfully, but backend did not return accessToken. Check the backend OTP response.",
    };
  }

  const saved = saveCustomerToken(accessToken);

  if (!saved) {
    return {
      ok: false,
      message:
          "Login token received, but browser session storage failed.",
    };
  }

  return {
    ok: true,
    status: result.status,
    accessToken,
    tokenType: data.tokenType || "Bearer",
    mobileNumber:
        data.mobileNumber ||
        data.phoneNumber ||
        mobile,
    data,
  };
};

/**
 * Check customer login.
 */
export const isCustomerLoggedIn = () => {
  return !!getCustomerToken();
};

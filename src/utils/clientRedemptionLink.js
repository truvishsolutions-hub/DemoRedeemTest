import { API_BASE_URL } from "../config/api";

const API_BASE = String(API_BASE_URL || "").trim().replace(/\/+$/, "");

const readResponse = async (response) => {
  const text = await response.text();
  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const getErrorMessage = (data, fallback) => {
  if (typeof data === "string" && data.trim()) return data;
  return data?.message || data?.detail || data?.error || fallback;
};

/**
 * Company redemption URLs are hosted as /:companySlug.
 * The first URL path segment is treated as a slug unless it is a reserved path.
 */
export const getRedemptionSlugFromPath = () => {
  if (typeof window === "undefined") return "";

  const firstSegment = String(window.location.pathname || "")
    .split("/")
    .filter(Boolean)[0];

  if (!firstSegment) return "";

  let slug;
  try {
    slug = decodeURIComponent(firstSegment).trim().toLowerCase();
  } catch {
    return "";
  }

  const reservedPaths = new Set([
    "index.html",
    "favicon.ico",
    "assets",
    "api",
    "health",
    "login",
  ]);

  if (reservedPaths.has(slug)) return "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "";

  return slug;
};

/**
 * Client logo paths in the database are commonly relative, for example
 * /uploads/company-logo.png. Resolve them against the backend origin.
 */
export const resolveCompanyLogoUrl = (logoUrl) => {
  const value = String(logoUrl || "").trim();
  if (!value) return "";

  if (/^(data:|blob:)/i.test(value)) return value;

  try {
    const base = API_BASE ? `${API_BASE}/` : window.location.origin;
    return new URL(value, base).toString();
  } catch {
    return value;
  }
};

export const fetchCompanyRedemptionBrand = async (slug, signal) => {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!cleanSlug) throw new Error("Company redemption link is missing.");
  if (!API_BASE) throw new Error("Backend API URL is not configured.");

  const response = await fetch(
    `${API_BASE}/api/public/client-redemption-links/${encodeURIComponent(cleanSlug)}`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    }
  );

  const data = await readResponse(response);
  if (!response.ok) {
    throw new Error(
      getErrorMessage(data, `Company redemption link could not be loaded (${response.status}).`)
    );
  }

  const companyName = String(data?.companyName || "").trim();
  if (!companyName) {
    throw new Error("Company details are missing for this redemption link.");
  }

  return {
    slug: String(data?.slug || cleanSlug).trim().toLowerCase(),
    companyName,
    logoUrl: resolveCompanyLogoUrl(data?.logoUrl),
  };
};

/**
 * Verifies the entered code against the company represented by the URL.
 * This endpoint checks code.clientId === link.clientId on the backend.
 * Never fall back to the generic verify endpoint when a company slug exists.
 */
export const verifyCodeForCompanyRedemptionLink = async (
  slug,
  code,
  companyBranding
) => {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  const cleanCode = String(code || "").trim().toUpperCase();

  if (!cleanSlug) throw new Error("Company redemption link is missing.");
  if (!cleanCode) throw new Error("Please enter your Truvish code.");
  if (!API_BASE) throw new Error("Backend API URL is not configured.");

  const response = await fetch(
    `${API_BASE}/api/public/client-redemption-links/${encodeURIComponent(cleanSlug)}/codes/${encodeURIComponent(cleanCode)}/verify`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
    }
  );

  const data = await readResponse(response);
  if (!response.ok) {
    throw new Error(
      getErrorMessage(data, `This code could not be verified for this company (${response.status}).`)
    );
  }

  const returnedCode = String(data?.code || cleanCode).trim().toUpperCase();
  const codeType = String(data?.codeType || "").trim().toUpperCase();

  if (returnedCode !== cleanCode) {
    throw new Error("The server returned details for a different code.");
  }

  if (codeType !== "DIGITAL" && codeType !== "PHYSICAL") {
    throw new Error(
      "The verification API did not return a valid DIGITAL or PHYSICAL code type."
    );
  }

  return {
    ok: true,
    card: {
      code: returnedCode,
      codeType,
      status: data?.status || "",
      value: Number(data?.value ?? 0),
      validity: data?.validity ?? null,
      clientThemeImg: data?.clientThemeImg || null,
      clientBrand: Array.isArray(data?.clientBrand) ? data.clientBrand : [],
      clientCategory: Array.isArray(data?.clientCategory) ? data.clientCategory : [],
      redemptionMode: data?.redemptionMode || "WITH_OTP",
      clientImg: companyBranding?.logoUrl || null,
      clientName: companyBranding?.companyName || null,
      redemptionSlug: cleanSlug,
    },
  };
};

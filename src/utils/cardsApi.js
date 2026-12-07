import { API_BASE_URL as BASE_URL } from "../config/api";
import { getShortError } from "./errors";

// ---------------------------------------------------------
// CONFIG
// ---------------------------------------------------------

const API_ROOT = String(BASE_URL || "").trim().replace(/\/+$/, "");
const CUSTOMER_TOKEN_KEY = "truvish_customer_token";

// ---------------------------------------------------------
// CUSTOMER JWT
// ---------------------------------------------------------

export const getCustomerToken = () => {
  try {
    return window.sessionStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

export const clearCustomerToken = () => {
  try {
    window.sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
};

// ---------------------------------------------------------
// COMMON HELPERS
// ---------------------------------------------------------

const firstValue = (...values) =>
  values.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
  );

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return 0;

  const number = Number(String(value).replace(/[₹,\s]/g, "").trim());
  return Number.isFinite(number) ? number : 0;
};

const normalizeCodeType = (type) => {
  const value = String(type || "").trim().toUpperCase();
  return value === "DIGITAL" || value === "PHYSICAL" ? value : null;
};

const readResponseBody = async (response) => {
  const text = await response.text();
  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const getApiError = (data, fallback) => {
  if (typeof data === "string" && data.trim()) return data;
  return data?.message || data?.detail || data?.error || fallback;
};

// ---------------------------------------------------------
// COMPANY REDEMPTION LINK / BRANDING
// These helpers are integrated here instead of a separate
// clientRedemptionLink.js file.
// ---------------------------------------------------------

/**
 * Company redemption URL format: https://redeem.truvish.com/<slug>
 * The first path segment is treated as the company slug, except for
 * known reserved application paths.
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
    "mobile",
    "otp",
    "history",
  ]);

  if (reservedPaths.has(slug)) return "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "";

  return slug;
};

/**
 * Backend FileStorageService stores only the generated filename in DB.
 * WebConfig serves uploaded files through /uploads/**, so a bare filename
 * must resolve to <backend-origin>/uploads/<filename>.
 *
 * Also fixes legacy values such as:
 *   cc7....jpg
 *   /cc7....jpg
 *   http://localhost:8080/cc7....jpg
 * while preserving already-correct /uploads paths and external URLs.
 */
export const resolveCompanyLogoUrl = (logoUrl) => {
  const value = String(logoUrl || "").trim();
  if (!value) return "";

  if (/^(data:|blob:)/i.test(value)) return value;

  if (!API_ROOT) return value;

  let backendUrl;
  try {
    backendUrl = new URL(`${API_ROOT}/`);
  } catch {
    return value;
  }

  // Absolute image URL.
  if (/^https?:\/\//i.test(value)) {
    try {
      const absoluteUrl = new URL(value);

      // A same-backend root-level filename is a legacy DB value.
      // Uploaded files are served by WebConfig under /uploads/**.
      const isSameBackend = absoluteUrl.origin === backendUrl.origin;
      const isBareImagePath = /^\/[^/]+\.(?:png|jpe?g|webp|gif|svg)$/i.test(
        absoluteUrl.pathname
      );

      if (isSameBackend && isBareImagePath) {
        absoluteUrl.pathname = `/uploads${absoluteUrl.pathname}`;
      }

      return absoluteUrl.toString();
    } catch {
      return value;
    }
  }

  const normalized = value.replace(/\\/g, "/");

  // Already stored as uploads/filename or /uploads/filename.
  if (/^\/?uploads\//i.test(normalized)) {
    return new URL(
      normalized.startsWith("/") ? normalized : `/${normalized}`,
      backendUrl
    ).toString();
  }

  // Root-level filename such as /cc7....jpg.
  if (/^\/[^/]+\.(?:png|jpe?g|webp|gif|svg)(?:\?.*)?$/i.test(normalized)) {
    const cleanPath = normalized.split("?")[0];
    const query = normalized.includes("?")
      ? `?${normalized.split("?").slice(1).join("?")}`
      : "";
    return new URL(`/uploads${cleanPath}${query}`, backendUrl).toString();
  }

  // Other absolute paths are preserved, e.g. /static/logo.png.
  if (normalized.startsWith("/")) {
    return new URL(normalized, backendUrl).toString();
  }

  // FileStorageService returns only the UUID filename.
  return new URL(`/uploads/${normalized.replace(/^\/+/, "")}`, backendUrl).toString();
};

export const fetchCompanyRedemptionBrand = async (slug, signal) => {
  const cleanSlug = String(slug || "").trim().toLowerCase();

  if (!cleanSlug) {
    throw new Error("Company redemption link is missing.");
  }

  if (!API_ROOT) {
    throw new Error("Backend API URL is not configured.");
  }

  const response = await fetch(
    `${API_ROOT}/api/public/client-redemption-links/${encodeURIComponent(cleanSlug)}`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    }
  );

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(
      getApiError(
        data,
        `Company redemption link could not be loaded (${response.status}).`
      )
    );
  }

  const details =
    data?.data && typeof data.data === "object" && !Array.isArray(data.data)
      ? data.data
      : data;

  const companyName = String(
    firstValue(details?.companyName, details?.clientName, details?.name) || ""
  ).trim();

  if (!companyName) {
    throw new Error("Company details are missing for this redemption link.");
  }

  // The backend DTO may return only a stored filename. Resolve it through
  // /uploads/, while preserving already-correct absolute or uploads URLs.
  const rawLogo = firstValue(
    details?.logoUrl,
    details?.clientImg,
    details?.clientImage,
    details?.clientLogo,
    details?.companyLogo,
    details?.logo
  );

  return {
    slug: String(details?.slug || cleanSlug).trim().toLowerCase(),
    companyName,
    logoUrl: resolveCompanyLogoUrl(rawLogo),
  };
};

/**
 * Verify a Digital or Physical code against the company in the URL.
 * This endpoint enforces code.clientId === redemptionLink.clientId.
 * Never fall back to generic code verification for a company URL.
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
  if (!API_ROOT) throw new Error("Backend API URL is not configured.");

  const response = await fetch(
    `${API_ROOT}/api/public/client-redemption-links/${encodeURIComponent(cleanSlug)}/codes/${encodeURIComponent(cleanCode)}/verify`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
    }
  );

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(
      getApiError(
        data,
        `This code could not be verified for this company (${response.status}).`
      )
    );
  }

  const details =
    data?.card && typeof data.card === "object"
      ? data.card
      : data?.data && typeof data.data === "object"
        ? data.data
        : data;

  const returnedCode = String(
    details?.code || details?.truvishCode || cleanCode
  )
    .trim()
    .toUpperCase();

  if (returnedCode !== cleanCode) {
    throw new Error("The server returned details for a different code.");
  }

  const codeType = normalizeCodeType(
    details?.codeType || details?.code_type || details?.type
  );

  if (!codeType) {
    throw new Error(
      "The verification API did not return a valid DIGITAL or PHYSICAL code type."
    );
  }

  const card = toCard(
    cleanCode,
    {
      ...details,
      code: cleanCode,
      codeType,
      clientName:
        details?.clientName || companyBranding?.companyName || null,
      clientImg:
        details?.clientImg || companyBranding?.logoUrl || null,
      redemptionSlug: cleanSlug,
    },
    {}
  );

  return {
    ok: true,
    card: {
      ...card,
      code: cleanCode,
      codeType,
      clientName: companyBranding?.companyName || card.clientName || null,
      clientImg: companyBranding?.logoUrl || card.clientImg || null,
      redemptionSlug: cleanSlug,
    },
  };
};

// ---------------------------------------------------------
// PHONE HELPERS
// ---------------------------------------------------------

export const phoneKey = (phone) =>
  String(phone || "").replace(/\D/g, "").slice(-10);

export const samePhone = (a, b) =>
  Boolean(phoneKey(a) && phoneKey(a) === phoneKey(b));

// ---------------------------------------------------------
// STRING LIST HELPER
// ---------------------------------------------------------

const toStringList = (value) => {
  if (value === null || value === undefined) return [];

  let items = [];
  if (Array.isArray(value)) {
    items = value;
  } else if (typeof value === "string" && value.trim()) {
    items = value.split(",");
  } else {
    items = [value];
  }

  return items
    .map((item) => {
      if (item === null || item === undefined) return "";

      if (typeof item === "object") {
        return String(
          firstValue(
            item.brandName,
            item.clientBrandName,
            item.clientName,
            item.name,
            item.inventoryVoucherName,
            item.categoryName,
            item.value
          ) || ""
        ).trim();
      }

      return String(item).trim();
    })
    .filter(Boolean);
};

// ---------------------------------------------------------
// BACKEND RESPONSE HELPERS
// ---------------------------------------------------------

const getDetails = (data = {}) => {
  let details = data;

  if (
    details?.data &&
    typeof details.data === "object" &&
    !Array.isArray(details.data)
  ) {
    details = details.data;
  }

  if (
    details?.card &&
    typeof details.card === "object" &&
    !Array.isArray(details.card)
  ) {
    details = details.card;
  }

  return details || {};
};

const readFields = (details, data, mapping, fieldNames) => {
  const values = [];

  fieldNames.forEach((field) => {
    values.push(details?.[field], data?.[field], mapping?.[field]);
  });

  return firstValue(...values);
};

// ---------------------------------------------------------
// EXPIRY DATE HELPER
// Numeric validity means months, not an expiry date.
// ---------------------------------------------------------

const validTill = (value) => {
  if (!value) return null;

  if (
    typeof value === "number" ||
    /^\d+$/.test(String(value).trim())
  ) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// ---------------------------------------------------------
// BLOCKED CODE STATUSES
// ---------------------------------------------------------

const BLOCKED_STATUS =
  /^(EXPIRED|BLOCKED|INACTIVE|DISABLED|CANCELLED|CANCELED|DEACTIVATED|SUSPENDED|REVOKED)$/i;

// ---------------------------------------------------------
// NORMALIZE BACKEND RESPONSE INTO APP CARD FORMAT
// ---------------------------------------------------------

export const toCard = (code, data = {}, mapping = {}) => {
  const details = getDetails(data);

  const mappedPhone =
    readFields(details, data, mapping, ["phoneNumber", "mobileNumber", "phone"]) ||
    null;

  const verifiedPhone =
    readFields(details, data, mapping, [
      "existingPhone",
      "registeredPhone",
      "customerPhone",
    ]) || null;

  const rawCode = firstValue(
    code,
    details.truvishCode,
    details.codeNumber,
    details.code,
    data?.truvishCode,
    mapping?.truvishCode,
    mapping?.codeNumber,
    mapping?.code
  );

  const codeType = normalizeCodeType(
    readFields(details, data, mapping, ["codeType", "code_type", "type"])
  );

  // Current remaining balance; do not confuse it with original face value.
  const balance = readFields(details, data, mapping, [
    "remainingBalance",
    "currentBalance",
    "availableBalance",
    "remainingAmount",
    "currentValue",
    "balance",
    "value",
    "truvishCodeValue",
    "denomination",
  ]);

  const originalValue = readFields(details, data, mapping, [
    "originalValue",
    "originalFaceValue",
    "faceValue",
    "originalCodeValue",
    "originalAmount",
    "initialValue",
    "issuedValue",
    "codeValue",
    "truvishCodeValue",
    "denomination",
  ]);

  const issuedAt =
    readFields(details, data, mapping, [
      "codeIssuedAt",
      "issuedAt",
      "issueDate",
      "issuedDate",
      "codeIssueDate",
      "truvishCodeTimestamp",
      "codeCreatedAt",
      "createdAt",
      "createdOn",
    ]) || null;

  const expiryDate =
    readFields(details, data, mapping, [
      "expiryDate",
      "validityTill",
      "validTill",
      "expiry",
      "expiresAt",
      "expirationDate",
    ]) || null;

  const validityMonths =
    readFields(details, data, mapping, [
      "validityMonths",
      "validity",
      "validityPeriod",
    ]) ?? null;

  const rawBrands = readFields(details, data, mapping, [
    "clientBrand",
    "clientBrands",
    "brandNames",
    "assignedBrands",
    "brands",
    "brandName",
  ]);
  const clientBrand = toStringList(rawBrands);

  const clientName =
    readFields(details, data, mapping, [
      "clientName",
      "client_name",
      "clientBrandName",
      "brandName",
      "companyName",
      "company_name",
      "merchantName",
    ]) ||
    clientBrand[0] ||
    null;

  const rawCategories = readFields(details, data, mapping, [
    "clientCategory",
    "clientCategories",
    "brandCategory",
    "brandCategories",
    "categories",
    "category",
  ]);
  const clientCategory = toStringList(rawCategories);

  const status =
    readFields(details, data, mapping, ["codeStatus", "status", "voucherStatus"]) ||
    "UNKNOWN";

  const mappingStatus =
    readFields(details, data, mapping, ["mappingStatus", "mapping_status"]) ||
    mapping?.status ||
    "ACTIVE";

  const mappedAt =
    firstValue(
      mapping?.mappedAt,
      mapping?.mappingCreatedAt,
      mapping?.createdAt,
      mapping?.createdOn,
      details?.mappedAt,
      details?.mappingCreatedAt
    ) || null;

  const redemptionMode =
    readFields(details, data, mapping, ["redemptionMode", "redemption_mode"]) ||
    "WITH_OTP";

  const rawClientImg = readFields(details, data, mapping, [
    "clientImg",
    "clientImage",
    "brandImg",
    "brandImage",
    "brandLogo",
    "clientLogo",
    "logoUrl",
  ]);

  // Normalize DB filename values such as "uuid.jpg" to /uploads/uuid.jpg.
  const clientImg = rawClientImg
    ? resolveCompanyLogoUrl(rawClientImg)
    : null;

  const rawThemeImg = readFields(details, data, mapping, [
    "clientThemeImg",
    "themeImg",
    "clientThemeImage",
  ]);

  const clientThemeImg = rawThemeImg
    ? resolveCompanyLogoUrl(rawThemeImg)
    : null;

  const occasion =
    readFields(details, data, mapping, [
      "occasion",
      "theme",
      "themeName",
      "clientTheme",
    ]) || null;

  return {
    code: rawCode ? String(rawCode).trim().toUpperCase() : "",
    codeType,
    status,
    mappingStatus,
    existingPhone: mappedPhone || verifiedPhone,
    value: toNumber(balance),
    originalValue:
      originalValue === undefined ? null : toNumber(originalValue),
    issuedAt,
    codeIssuedAt: issuedAt,
    mappedAt,
    mappingCreatedAt: mappedAt,
    redemptionMode,
    clientName,
    brandName: clientName,
    clientBrand,
    clientCategory,
    clientImg,
    clientThemeImg,
    occasion,
    validity: validityMonths,
    validityMonths,
    expiryDate,
    updatedAt:
      firstValue(mapping?.updatedAt, details?.updatedAt) || null,
    mappingId:
      firstValue(mapping?.mappingId, mapping?.id, details?.mappingId) || null,
    serialNumber:
      firstValue(details?.serialNumber, mapping?.serialNumber) || null,
    referenceNumber:
      firstValue(details?.referenceNumber, mapping?.referenceNumber) || null,
    partialRedeemAllowed:
      details?.partialRedeemAllowed ??
      mapping?.partialRedeemAllowed ??
      null,
    redemptionSlug:
      firstValue(details?.redemptionSlug, mapping?.redemptionSlug) || null,
  };
};

// ---------------------------------------------------------
// CHECK WHY A CARD CANNOT BE ADDED
// ---------------------------------------------------------

export const cardProblem = (card, phone) => {
  if (!phoneKey(phone)) {
    return "Sign in with your mobile number to add a card";
  }

  if (card?.existingPhone && !samePhone(card.existingPhone, phone)) {
    return "This code is linked to another mobile number";
  }

  const status = String(card?.status || "").trim();
  if (BLOCKED_STATUS.test(status)) {
    return /expired/i.test(status)
      ? "This code has expired"
      : "This code is not active";
  }

  const till = validTill(
    card?.expiryDate || card?.validityTill || card?.validity
  );

  if (till && till < new Date()) return "This code has expired";
  if (!(toNumber(card?.value) > 0)) return "No balance left on this code";

  return "";
};

// ---------------------------------------------------------
// VERIFY ONE TRUVISH CODE
//
// Normal root URL:
// GET /api/truvish/verify/{code}
//
// Company URL (for example /localt1):
// GET /api/public/client-redemption-links/{slug}/codes/{code}/verify
//
// A company URL NEVER falls back to generic verification. This prevents
// a code belonging to another company from being accepted through the
// wrong company's redemption link.
//
// Internal wallet refresh can pass skipCompanyLink: true because a
// customer's mapped wallet may contain codes from multiple companies.
// ---------------------------------------------------------

export const fetchCard = async (code, options = {}) => {
  const cleanCode = String(code || "").trim().toUpperCase();

  if (!cleanCode) {
    return { ok: false, message: "Please enter a Truvish code" };
  }

  if (!API_ROOT) {
    return { ok: false, message: "Backend API URL is not configured." };
  }

  try {
    // Resolve the company slug from the current URL unless this call is
    // an internal wallet refresh explicitly asking for generic details.
    const redemptionSlug = options.skipCompanyLink
      ? ""
      : String(options.redemptionSlug || getRedemptionSlugFromPath()).trim();

    if (redemptionSlug) {
      const companyBranding =
        options.companyBranding ||
        (await fetchCompanyRedemptionBrand(
          redemptionSlug,
          options.signal
        ));

      const scopedResult = await verifyCodeForCompanyRedemptionLink(
        redemptionSlug,
        cleanCode,
        companyBranding
      );

      if (!scopedResult?.ok || !scopedResult?.card) {
        return {
          ok: false,
          message: scopedResult?.message || "Invalid company redemption code.",
        };
      }

      return {
        ok: true,
        card: {
          ...scopedResult.card,
          existingPhone:
            options.phoneNumber ||
            options.existingPhone ||
            scopedResult.card.existingPhone ||
            null,
          redemptionSlug,
        },
      };
    }

    // Generic Truvish verification is used only on the normal root URL
    // or for trusted internal wallet detail refreshes.
    const response = await fetch(
      `${API_ROOT}/api/truvish/verify/${encodeURIComponent(cleanCode)}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: options.signal,
      }
    );

    const payload = await readResponseBody(response);

    if (!response.ok) {
      return {
        ok: false,
        message:
          payload?.message ||
          payload?.error ||
          payload?.detail ||
          "Invalid or expired code",
      };
    }

    if (payload?.success === false || payload?.ok === false) {
      return {
        ok: false,
        message: payload?.message || "Invalid code",
      };
    }

    const details = getDetails(payload);

    return {
      ok: true,
      card: toCard(
        cleanCode,
        {
          ...details,
          codeType:
            options.codeType || details.codeType || details.code_type,
        },
        {
          phoneNumber:
            options.phoneNumber || options.existingPhone || null,
          codeType: options.codeType || null,
        }
      ),
    };
  } catch (error) {
    return {
      ok: false,
      message: getShortError(
        error,
        "Unable to verify code for this redemption link"
      ),
    };
  }
};

// ---------------------------------------------------------
// EXTRACT FULL CARD DTOS
// ---------------------------------------------------------

const extractFullCards = (payload) => {
  if (Array.isArray(payload?.cards)) return payload.cards;
  if (Array.isArray(payload?.data?.cards)) return payload.data.cards;

  if (
    Array.isArray(payload?.digitalCards) ||
    Array.isArray(payload?.physicalCards)
  ) {
    return [
      ...(Array.isArray(payload.digitalCards) ? payload.digitalCards : []),
      ...(Array.isArray(payload.physicalCards) ? payload.physicalCards : []),
    ];
  }

  if (
    Array.isArray(payload?.data?.digitalCards) ||
    Array.isArray(payload?.data?.physicalCards)
  ) {
    return [
      ...(Array.isArray(payload.data.digitalCards)
        ? payload.data.digitalCards
        : []),
      ...(Array.isArray(payload.data.physicalCards)
        ? payload.data.physicalCards
        : []),
    ];
  }

  return null;
};

// ---------------------------------------------------------
// EXTRACT LEGACY MAPPING ROWS
// ---------------------------------------------------------

const extractMappings = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.codes)) return payload.codes;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.codes)) return payload.data.codes;

  if (Array.isArray(payload?.digitalCodes)) {
    return [
      ...payload.digitalCodes,
      ...(Array.isArray(payload?.physicalCodes) ? payload.physicalCodes : []),
    ];
  }

  if (Array.isArray(payload?.data?.digitalCodes)) {
    return [
      ...payload.data.digitalCodes,
      ...(Array.isArray(payload.data.physicalCodes)
        ? payload.data.physicalCodes
        : []),
    ];
  }

  return [];
};

// ---------------------------------------------------------
// REMOVE DUPLICATE CARDS
// Unique key = code type + code number.
// ---------------------------------------------------------

const uniqueByCode = (items = []) => {
  const unique = new Map();

  items.forEach((item) => {
    if (!item || typeof item !== "object") return;

    const code = String(
      item.truvishCode || item.codeNumber || item.code || ""
    )
      .trim()
      .toUpperCase();

    if (!code) return;

    const type = normalizeCodeType(item.codeType || item.code_type) || "UNKNOWN";
    const key = `${type}:${code}`;

    if (!unique.has(key)) unique.set(key, item);
  });

  return [...unique.values()];
};

// ---------------------------------------------------------
// LOAD ALL PERMANENTLY MAPPED CUSTOMER CODES
// GET /api/user-code-mapping/my-codes
// Authorization: Bearer CUSTOMER_JWT
// ---------------------------------------------------------

export const fetchCardsForPhone = async (
  phone,
  customerToken = getCustomerToken()
) => {
  if (!phoneKey(phone) || !customerToken) return [];

  if (!API_ROOT) return [];

  try {
    const response = await fetch(
      `${API_ROOT}/api/user-code-mapping/my-codes`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${customerToken}`,
        },
      }
    );

    const payload = await readResponseBody(response);

    if (!response.ok) {
      console.error(
        "Mapped wallet API failed:",
        response.status,
        payload?.message
      );
      return [];
    }

    // New backend flow: complete card DTOs.
    const fullCards = extractFullCards(payload);

    if (fullCards !== null) {
      const uniqueCards = uniqueByCode(fullCards);

      const cards = uniqueCards
        .filter((item) => {
          const cardPhone =
            item.phoneNumber || item.mobileNumber || item.phone || phone;
          return samePhone(cardPhone, phone);
        })
        .map((item) => {
          const code = String(
            item.truvishCode || item.codeNumber || item.code || ""
          )
            .trim()
            .toUpperCase();

          const normalized = toCard(code, item, item);

          return {
            ...normalized,
            code,
            codeType:
              normalizeCodeType(item.codeType || item.code_type) ||
              normalized.codeType,
            existingPhone:
              item.phoneNumber ||
              item.mobileNumber ||
              item.phone ||
              normalized.existingPhone ||
              phone,
            mappingId:
              item.mappingId ?? item.id ?? normalized.mappingId ?? null,
            mappingStatus:
              item.mappingStatus || normalized.mappingStatus || "ACTIVE",
            mappedAt:
              item.mappedAt || item.mappingCreatedAt || normalized.mappedAt || null,
            mappingCreatedAt:
              item.mappedAt ||
              item.mappingCreatedAt ||
              normalized.mappedAt ||
              null,
            issuedAt:
              normalized.issuedAt ||
              item.codeIssuedAt ||
              item.issueDate ||
              item.issuedDate ||
              item.issuedAt ||
              null,
            codeIssuedAt:
              normalized.issuedAt ||
              item.codeIssuedAt ||
              item.issueDate ||
              item.issuedDate ||
              item.issuedAt ||
              null,
            originalValue: normalized.originalValue,
            clientName:
              normalized.clientName || item.brandName || null,
            brandName:
              normalized.clientName || item.brandName || null,
            clientBrand: normalized.clientBrand,
            clientCategory: normalized.clientCategory,
          };
        })
        .filter((item) => Boolean(item.code));

      return cards.sort(
        (a, b) => Number(b.value || 0) - Number(a.value || 0)
      );
    }

    // Legacy backend flow: raw mapping rows only.
    const uniqueMappings = uniqueByCode(extractMappings(payload));

    const results = await Promise.all(
      uniqueMappings.map(async (mapping) => {
        const code = String(
          mapping.truvishCode || mapping.codeNumber || mapping.code || ""
        )
          .trim()
          .toUpperCase();

        if (!code) return null;

        const mappingPhone =
          mapping.phoneNumber || mapping.mobileNumber || mapping.phone || phone;

        if (!samePhone(mappingPhone, phone)) return null;

        const codeType = normalizeCodeType(
          mapping.codeType || mapping.code_type
        );

        const result = await fetchCard(code, {
          codeType,
          phoneNumber: mappingPhone,
          // A customer's wallet may contain codes from multiple companies.
          // This internal refresh is not the initial company-link verification.
          skipCompanyLink: true,
        });

        if (!result.ok) {
          const fallbackCard = toCard(code, mapping, mapping);

          return {
            ...fallbackCard,
            code,
            codeType,
            existingPhone: mappingPhone,
            value: 0,
            status: "UNAVAILABLE",
            redemptionMode: mapping.redemptionMode || "WITH_OTP",
            mappingStatus:
              mapping.mappingStatus || mapping.status || "ACTIVE",
            mappedAt: mapping.mappedAt || mapping.createdAt || null,
            mappingCreatedAt: mapping.mappedAt || mapping.createdAt || null,
          };
        }

        const mergedDetails = {
          ...mapping,
          ...(result.card || {}),
        };

        const normalized = toCard(code, mergedDetails, mapping);

        return {
          ...normalized,
          code,
          codeType: codeType || normalizeCodeType(result.card?.codeType),
          existingPhone: mappingPhone,
          mappingStatus:
            mapping.mappingStatus || mapping.status || "ACTIVE",
          mappedAt:
            mapping.mappedAt || mapping.createdAt || normalized.mappedAt || null,
          mappingCreatedAt:
            mapping.mappedAt ||
            mapping.createdAt ||
            mapping.createdOn ||
            mapping.linkedAt ||
            mapping.assignedAt ||
            null,
          issuedAt:
            normalized.issuedAt ||
            mapping.codeIssuedAt ||
            mapping.issueDate ||
            mapping.issuedDate ||
            null,
          codeIssuedAt:
            normalized.issuedAt ||
            mapping.codeIssuedAt ||
            mapping.issueDate ||
            mapping.issuedDate ||
            null,
          originalValue: normalized.originalValue,
          brandName: normalized.clientName || mapping.brandName || null,
          clientName: normalized.clientName || mapping.brandName || null,
          clientBrand: normalized.clientBrand,
          clientCategory: normalized.clientCategory,
        };
      })
    );

    return results
      .filter(Boolean)
      .sort((a, b) => Number(b.value || 0) - Number(a.value || 0));
  } catch (error) {
    console.error(
      "fetchCardsForPhone error:",
      getShortError(error, "Unable to load wallet")
    );
    return [];
  }
};

// ---------------------------------------------------------
// BACKWARD-COMPATIBLE EXPORT
// ---------------------------------------------------------

export const fetchMappedCards = fetchCardsForPhone;

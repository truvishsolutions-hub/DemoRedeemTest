import { API_BASE_URL } from "./config/api";
import React, { useCallback, useEffect, useState } from "react";
import EnterMobile from "./MobEnter/EnterMobile";
import VerifyOtp from "./VerifyOtp/VerifyOtp";
import TruvCod from "./CodeEnter/TruvCod";
import RedeemCard from "./RewardVal/RewardCard";
import ChooseReward from "./ChooseReward/ChooseReward";
import RedemptionHistory from "./ChooseReward/RedemptionHistory";
import CustomerProfile from "./components/CustomerProfile";
import {
  fetchCard,
  toCard,
  fetchCompanyRedemptionBrand,
  getRedemptionSlugFromPath,
  verifyCodeForCompanyRedemptionLink,
} from "./utils/cardsApi";

// API base URL is configured centrally in the root .env file.
const CUSTOMER_TOKEN_KEY = "truvish_customer_token";

// Convert a company logo filename/path from the branding API into a URL
// served by the backend. Complete http(s) URLs are preserved as-is.
const resolveBackendAssetUrl = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  const base = String(API_BASE_URL || "").replace(/\/+$/, "");
  if (!base) return null;

  const path = raw.replace(/^\/+/, "");
  const assetPath = path.startsWith("uploads/") ? path : `uploads/${path}`;

  return `${base}/${assetPath}`;
};

// ---------------------------------------------------------
// SAFE SESSION STORAGE HELPERS
// ---------------------------------------------------------

const readCustomerToken = () => {
  try {
    return window.sessionStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

const clearCustomerToken = () => {
  try {
    window.sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {
    // Ignore unavailable browser storage.
  }
};

// ---------------------------------------------------------
// API RESPONSE HELPERS
// ---------------------------------------------------------

const readApiResponse = async (response) => {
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
  return data?.message || data?.error || data?.detail || fallback;
};

// ---------------------------------------------------------
// CUSTOMER PROFILE API
// The verified mobile number is derived by the backend from
// the CUSTOMER JWT. It is never trusted from the browser.
// ---------------------------------------------------------

const fetchCustomerProfile = async (token) => {
  const response = await fetch(`${API_BASE_URL}/api/customer-profile/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  const data = await readApiResponse(response);
  if (!response.ok) {
    const error = new Error(
        getApiError(data, "Could not check your customer profile.")
    );
    error.status = response.status;
    throw error;
  }

  return {
    exists:
        data?.profileExists === true ||
        data?.exists === true ||
        Boolean(data?.profile?.id),
    profile: data?.profile || null,
    phoneNumber: data?.phoneNumber || data?.profile?.phoneNumber || "",
  };
};

const saveCustomerProfile = async (profile, token) => {
  const response = await fetch(`${API_BASE_URL}/api/customer-profile`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    // No phone number is sent. Backend reads it from the verified JWT.
    body: JSON.stringify({
      name: profile.name,
      email: profile.email,
    }),
  });

  const data = await readApiResponse(response);
  if (!response.ok) {
    throw new Error(
        getApiError(data, "Could not save your customer profile.")
    );
  }

  return data?.profile || data;
};

const normalizeCodeType = (value) => {
  const type = String(value || "").trim().toUpperCase();
  return type === "DIGITAL" || type === "PHYSICAL" ? type : "";
};

const normalizePhone = (value) =>
    String(value || "").replace(/\D/g, "").slice(-10);

const samePhone = (first, second) => {
  const a = normalizePhone(first);
  const b = normalizePhone(second);
  return Boolean(a && b && a === b);
};

const getMappingCode = (mapping) =>
    String(
        mapping?.truvishCode || mapping?.codeNumber || mapping?.code || ""
    )
        .trim()
        .toUpperCase();

const getMappingKey = (mapping) => {
  const code = getMappingCode(mapping);
  const type =
      normalizeCodeType(mapping?.codeType || mapping?.code_type) || "UNKNOWN";
  return code ? `${type}:${code}` : "";
};

const uniqueByCode = (items = []) => {
  const unique = new Map();

  items.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const key = getMappingKey(item);
    if (key && !unique.has(key)) unique.set(key, item);
  });

  return [...unique.values()];
};

const sortCardsByBalance = (items = []) =>
    [...items].sort(
        (a, b) => Number(b?.value || 0) - Number(a?.value || 0)
    );

// Find the same code in the customer's mapped wallet. Prefer matching the
// backend-provided code type to avoid Digital/Physical code collisions.
const findWalletCard = (walletCards = [], candidate = {}) => {
  const candidateCode = getMappingCode(candidate);
  if (!candidateCode) return null;

  const candidateType = normalizeCodeType(
      candidate.codeType || candidate.code_type || candidate.type
  );

  return (
      walletCards.find((item) => {
        if (getMappingCode(item) !== candidateCode) return false;

        const itemType = normalizeCodeType(item.codeType || item.code_type);
        return !candidateType || !itemType || candidateType === itemType;
      }) || null
  );
};

// ---------------------------------------------------------
// RESOLVE CODE TYPE FROM THE CORRECT VERIFY API
//
// Company URL: scoped verification checks that the code's clientId
// belongs to the company represented by the URL.
// Root URL: preserve the existing generic verify endpoint.
// ---------------------------------------------------------

const resolveVerifiedCardType = async (
    card,
    { redemptionSlug = "", companyBranding = null } = {}
) => {
  const code = getMappingCode(card);
  if (!code) {
    throw new Error("Truvish code is missing.");
  }

  const verification = redemptionSlug
      ? await verifyCodeForCompanyRedemptionLink(
          redemptionSlug,
          code,
          companyBranding
      )
      : await fetchCard(code);

  if (!verification?.ok || !verification?.card) {
    throw new Error(
        verification?.error ||
        verification?.message ||
        "Could not verify this Truvish code. Please try again."
    );
  }

  const verifiedCard = verification.card;
  const verifiedType = normalizeCodeType(
      verifiedCard.codeType ||
      verifiedCard.code_type ||
      verifiedCard.type
  );

  if (!verifiedType) {
    throw new Error(
        "Verify API did not return codeType. It must return DIGITAL or PHYSICAL."
    );
  }

  return {
    ...verifiedCard,
    ...card,
    code,
    codeType: verifiedType,
    clientImg:
        verifiedCard.clientImg || companyBranding?.logoUrl || card.clientImg || null,
    clientName:
        verifiedCard.clientName ||
        companyBranding?.companyName ||
        card.clientName ||
        null,
    redemptionSlug: redemptionSlug || card.redemptionSlug || null,
  };
};

// ---------------------------------------------------------
// SAVE ONE CODE TO THE VERIFIED CUSTOMER'S MAPPING
// The phone number is deliberately not sent in the request.
// ---------------------------------------------------------

const postCodeMapping = async (code, codeType, token) => {
  const normalizedCode = String(code || "").trim().toUpperCase();
  const normalizedType = normalizeCodeType(codeType);

  if (!normalizedCode) {
    throw new Error("Truvish code is missing.");
  }

  if (!normalizedType) {
    throw new Error(
        "Code type must be DIGITAL or PHYSICAL. Please verify the code again."
    );
  }

  const response = await fetch(
      `${API_BASE_URL}/api/user-code-mapping/add`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          truvishCode: normalizedCode,
          codeType: normalizedType,
        }),
      }
  );

  const data = await readApiResponse(response);
  if (!response.ok) {
    throw new Error(
        getApiError(data, `Could not map ${normalizedType.toLowerCase()} code.`)
    );
  }

  return data;
};

const mapCardToCustomer = async (
    card,
    token,
    alreadyVerified = false,
    linkContext = {}
) => {
  if (!card) {
    throw new Error("Truvish code details are missing.");
  }

  const sourceCard = alreadyVerified
      ? card
      : await resolveVerifiedCardType(card, linkContext);

  const code = getMappingCode(sourceCard);
  const codeType = normalizeCodeType(sourceCard.codeType);

  if (!code || !codeType) {
    throw new Error(
        "Verified Truvish code or codeType is missing. Please verify the code again."
    );
  }

  const mappingResponse = await postCodeMapping(code, codeType, token);

  return {
    ...sourceCard,
    code,
    codeType,
    existingPhone:
        mappingResponse.phoneNumber || sourceCard.existingPhone || null,
    mappingId: mappingResponse.mappingId || sourceCard.mappingId || null,
    mappingStatus:
        mappingResponse.mappingStatus || sourceCard.mappingStatus || "ACTIVE",
    mappedAt: mappingResponse.mappedAt || sourceCard.mappedAt || null,
  };
};

// ---------------------------------------------------------
// EXTRACT COMPLETE CARD DTOs OR LEGACY MAPPING ROWS
// ---------------------------------------------------------

const extractDetailedCards = (data) => {
  if (Array.isArray(data?.cards)) return data.cards;
  if (Array.isArray(data?.data?.cards)) return data.data.cards;
  return null;
};

const extractMappingRows = (data) => {
  if (Array.isArray(data?.codes)) return data.codes;
  if (Array.isArray(data?.data?.codes)) return data.data.codes;

  const digital = Array.isArray(data?.digitalCodes)
      ? data.digitalCodes
      : Array.isArray(data?.data?.digitalCodes)
          ? data.data.digitalCodes
          : [];

  const physical = Array.isArray(data?.physicalCodes)
      ? data.physicalCodes
      : Array.isArray(data?.data?.physicalCodes)
          ? data.data.physicalCodes
          : [];

  return [...digital, ...physical];
};

// ---------------------------------------------------------
// FETCH ALL CODES FROM THE CUSTOMER'S PERMANENT MAPPINGS
// ---------------------------------------------------------

const fetchMappedCards = async (mobileNumber, token) => {
  if (!token) {
    throw new Error("Your session has expired. Please verify OTP again.");
  }

  const response = await fetch(
      `${API_BASE_URL}/api/user-code-mapping/my-codes`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      }
  );

  const data = await readApiResponse(response);
  if (!response.ok) {
    throw new Error(
        getApiError(data, "Could not load your mapped Truvish codes.")
    );
  }

  const detailedCards = extractDetailedCards(data);

  if (detailedCards !== null) {
    const cards = uniqueByCode(detailedCards)
        .map((item) => {
          const code = getMappingCode(item);
          if (!code) return null;

          const codeType = normalizeCodeType(item.codeType || item.code_type);
          const mappingPhone =
              item.phoneNumber || item.mobileNumber || mobileNumber;

          if (mappingPhone && !samePhone(mappingPhone, mobileNumber)) {
            return null;
          }

          const normalized = toCard(code, item, item);
          const brands = Array.isArray(normalized.clientBrand)
              ? normalized.clientBrand
              : [];
          const brandName =
              item.brandName || normalized.clientName || brands[0] || null;

          return {
            ...normalized,
            code,
            codeType,
            existingPhone: mappingPhone,
            mappingId: item.mappingId ?? normalized.mappingId ?? null,
            mappingStatus:
                item.mappingStatus || normalized.mappingStatus || "ACTIVE",
            mappedAt: item.mappedAt || normalized.mappedAt || null,
            mappingCreatedAt:
                item.mappedAt ||
                item.createdAt ||
                normalized.mappedAt ||
                null,
            issuedAt:
                item.codeIssuedAt || item.issuedAt || normalized.issuedAt || null,
            codeIssuedAt:
                item.codeIssuedAt || item.issuedAt || normalized.issuedAt || null,
            originalValue:
                normalized.originalValue !== null &&
                normalized.originalValue !== undefined
                    ? normalized.originalValue
                    : null,
            clientName: normalized.clientName || brandName,
            brandName,
            clientBrand: brands,
          };
        })
        .filter(Boolean);

    return sortCardsByBalance(cards);
  }

  // Legacy backend: only raw mapping rows are returned.
  const mappings = uniqueByCode(extractMappingRows(data));
  if (!mappings.length) return [];

  const cardResults = await Promise.all(
      mappings.map(async (mapping) => {
        const code = getMappingCode(mapping);
        if (!code) return null;

        const codeType = normalizeCodeType(
            mapping.codeType || mapping.code_type
        );
        const mappingPhone =
            mapping.phoneNumber || mapping.mobileNumber || mobileNumber;

        if (mappingPhone && !samePhone(mappingPhone, mobileNumber)) {
          return null;
        }

        const result = await fetchCard(code, {
          codeType,
          phoneNumber: mappingPhone,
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
            mappingStatus: mapping.mappingStatus || "ACTIVE",
            mappedAt: mapping.mappedAt || mapping.createdAt || null,
            mappingCreatedAt:
                mapping.mappedAt || mapping.createdAt || null,
            originalValue: fallbackCard.originalValue ?? null,
            issuedAt: fallbackCard.issuedAt || null,
            codeIssuedAt: fallbackCard.issuedAt || null,
            clientBrand: fallbackCard.clientBrand || [],
            clientCategory: fallbackCard.clientCategory || [],
            brandName: fallbackCard.clientName || null,
          };
        }

        const mergedDetails = {
          ...mapping,
          ...(result.card || {}),
        };
        const normalized = toCard(code, mergedDetails, mapping);
        const brands = Array.isArray(normalized.clientBrand)
            ? normalized.clientBrand
            : [];
        const brandName =
            normalized.clientName || mapping.brandName || brands[0] || null;

        return {
          ...normalized,
          code,
          codeType: codeType || normalizeCodeType(result.card?.codeType),
          existingPhone: mappingPhone,
          mappingStatus: mapping.mappingStatus || "ACTIVE",
          mappedAt: mapping.mappedAt || mapping.createdAt || null,
          mappingCreatedAt:
              mapping.mappedAt ||
              mapping.createdAt ||
              mapping.createdOn ||
              mapping.linkedAt ||
              mapping.assignedAt ||
              null,
          brandName,
          clientName: normalized.clientName || brandName,
          clientBrand: brands,
        };
      })
  );

  return sortCardsByBalance(cardResults.filter(Boolean));
};

const App = () => {
  const [page, setPage] = useState("code");
  const [historyReturnPage, setHistoryReturnPage] = useState("redeem");
  const [phone, setPhone] = useState("");
  const [existingPhone, setExistingPhone] = useState(null);
  const [truvishCode, setTruvishCode] = useState(null);
  const [clientThemeImg, setClientThemeImg] = useState(null);
  const [occasion, setOccasion] = useState(null);
  const [clientName, setClientName] = useState(null);
  const [rewardValue, setRewardValue] = useState(null);
  const [brandLogo, setBrandLogo] = useState(null);
  const [validity, setValidity] = useState(null);
  const [clientCategories, setClientCategories] = useState([]);
  const [clientBrands, setClientBrands] = useState([]);
  const [redemptionMode, setRedemptionMode] = useState("WITH_OTP");

  const [customerToken, setCustomerToken] = useState(readCustomerToken);
  const [cards, setCards] = useState([]);
  const [profileIntent, setProfileIntent] = useState(null);

  const [localVoucherHistory, setLocalVoucherHistory] = useState([]);
  const [historyRefreshVersion, setHistoryRefreshVersion] = useState(0);

  const [pendingCard, setPendingCard] = useState(null);

  // A /:companySlug route loads public company branding before code entry.
  const [redemptionSlug] = useState(() => getRedemptionSlugFromPath());
  const [companyBranding, setCompanyBranding] = useState(null);
  const [companyBrandingLoading, setCompanyBrandingLoading] = useState(
      () => Boolean(getRedemptionSlugFromPath())
  );
  const [companyBrandingError, setCompanyBrandingError] = useState("");

  useEffect(() => {
    if (!redemptionSlug) {
      setCompanyBrandingLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    setCompanyBrandingLoading(true);
    setCompanyBrandingError("");

    fetchCompanyRedemptionBrand(redemptionSlug, controller.signal)
        .then((brand) => {
          if (!active) return;

          setCompanyBranding({
            ...brand,
            logoUrl: resolveBackendAssetUrl(brand?.logoUrl),
          });
        })
        .catch((error) => {
          if (!active || error?.name === "AbortError") return;
          console.error("Company redemption branding error:", error);
          setCompanyBranding(null);
          setCompanyBrandingError(
              error?.message || "This company redemption link is unavailable."
          );
        })
        .finally(() => {
          if (active) setCompanyBrandingLoading(false);
        });

    return () => {
      active = false;
      controller.abort();
    };
  }, [redemptionSlug]);

  // Use the company-scoped verify API whenever the customer opened /:slug.
  // Do not fall back to generic verification on a company URL.
  const verifyEntryCode = useCallback(
      async (code) => {
        if (redemptionSlug) {
          if (companyBrandingLoading) {
            throw new Error("Company details are still loading. Please try again.");
          }
          if (companyBrandingError || !companyBranding) {
            throw new Error(
                companyBrandingError || "Company redemption link is unavailable."
            );
          }
          return verifyCodeForCompanyRedemptionLink(
              redemptionSlug,
              code,
              companyBranding
          );
        }

        return fetchCard(code);
      },
      [redemptionSlug, companyBranding, companyBrandingLoading, companyBrandingError]
  );

  const openHistory = (fromPage) => {
    setHistoryReturnPage(
        fromPage === "chooseReward" ? "chooseReward" : "redeem"
    );
    setPage("history");
  };

  const resetFlowData = useCallback(() => {
    setPhone("");
    setExistingPhone(null);
    setTruvishCode(null);
    setClientThemeImg(null);
    setOccasion(null);
    setClientName(null);
    setRewardValue(null);
    setBrandLogo(null);
    setValidity(null);
    setClientCategories([]);
    setClientBrands([]);
    setRedemptionMode("WITH_OTP");
    setCards([]);
    setPendingCard(null);
    setProfileIntent(null);
    setLocalVoucherHistory([]);
    setHistoryRefreshVersion(0);
  }, []);

  // -------------------------------------------------------
  // ACTIVATE ONE CARD AS THE CURRENT REDEMPTION SOURCE
  // -------------------------------------------------------

  const activateCard = useCallback(
      (card) => {
        if (!card) return;

        setExistingPhone(card.existingPhone || null);
        setRewardValue(Number(card.value || 0));
        setBrandLogo(
            card.clientImg || companyBranding?.logoUrl || null
        );
        setValidity(card.validity || card.validityMonths || null);
        setClientThemeImg(card.clientThemeImg || null);
        setOccasion(card.occasion || card.clientTheme || null);
        setClientName(
            card.clientName ||
            card.brandName ||
            companyBranding?.companyName ||
            null
        );
        setClientCategories(card.clientCategory || []);
        setClientBrands(card.clientBrand || []);
        setTruvishCode(card.code || null);
        setRedemptionMode(card.redemptionMode || "WITH_OTP");
      },
      [companyBranding]
  );

  // -------------------------------------------------------
  // ADD A CODE TO THE VERIFIED USER'S PERMANENT MAPPING
  // -------------------------------------------------------

  const addCard = useCallback(
      async (card) => {
        try {
          const token = customerToken || readCustomerToken();

          if (!token) {
            throw new Error(
                "Please verify your mobile number before adding a code."
            );
          }

          const mappedCard = await mapCardToCustomer(
              card,
              token,
              false,
              { redemptionSlug, companyBranding }
          );
          setCustomerToken(token);

          let refreshedCards = [];
          if (normalizePhone(phone)) {
            refreshedCards = await fetchMappedCards(phone, token);
          }

          const mappedCode = String(mappedCard.code || "")
              .trim()
              .toUpperCase();
          const mappedType = normalizeCodeType(mappedCard.codeType);
          const alreadyLoaded = refreshedCards.some(
              (item) =>
                  String(item.code || "").trim().toUpperCase() === mappedCode &&
                  normalizeCodeType(item.codeType) === mappedType
          );

          const nextCards = refreshedCards.length
              ? alreadyLoaded
                  ? refreshedCards
                  : [mappedCard, ...refreshedCards]
              : [
                mappedCard,
                ...cards.filter(
                    (item) =>
                        !(
                            String(item.code || "").trim().toUpperCase() ===
                            mappedCode &&
                            normalizeCodeType(item.codeType) === mappedType
                        )
                ),
              ];

          setCards(nextCards);
          setHistoryRefreshVersion((version) => version + 1);

          const selectedCard =
              nextCards.find(
                  (item) =>
                      String(item.code || "").trim().toUpperCase() === mappedCode &&
                      normalizeCodeType(item.codeType) === mappedType
              ) || mappedCard;

          activateCard(selectedCard);
          return selectedCard;
        } catch (error) {
          window.alert(error?.message || "Unable to add this Truvish code.");
          return null;
        }
      },
      [
        customerToken,
        phone,
        cards,
        activateCard,
        redemptionSlug,
        companyBranding,
      ]
  );

  // -------------------------------------------------------
  // FINISH FIRST-CODE FLOW AFTER CUSTOMER PROFILE IS READY
  // -------------------------------------------------------

  const continueFirstCodeAfterProfile = async (
      token,
      cardToContinue = pendingCard,
      mobileNumber = phone
  ) => {
    if (!cardToContinue) {
      throw new Error("The Truvish code is missing. Please enter it again.");
    }

    const verifiedPendingCard = await resolveVerifiedCardType(
        cardToContinue,
        { redemptionSlug, companyBranding }
    );
    const walletBeforeAdd = await fetchMappedCards(mobileNumber, token);
    const existingWalletCard = findWalletCard(
        walletBeforeAdd,
        verifiedPendingCard
    );

    if (existingWalletCard) {
      const selected = {
        ...existingWalletCard,
        redemptionSlug: redemptionSlug || null,
        clientImg:
            existingWalletCard.clientImg || companyBranding?.logoUrl || null,
        clientName:
            existingWalletCard.clientName || companyBranding?.companyName || null,
      };
      setCards(walletBeforeAdd);
      setHistoryRefreshVersion((version) => version + 1);
      activateCard(selected);
      setPendingCard(null);
      setProfileIntent(null);
      setPage("chooseReward");
      return;
    }

    const mappedCard = await mapCardToCustomer(
        verifiedPendingCard,
        token,
        true,
        { redemptionSlug, companyBranding }
    );
    const refreshedCards = await fetchMappedCards(mobileNumber, token);
    const mappedWalletCard = findWalletCard(refreshedCards, mappedCard);
    const nextCards = mappedWalletCard
        ? refreshedCards
        : [mappedCard, ...refreshedCards];

    if (!nextCards.length) {
      throw new Error(
          "The code was linked, but its details could not be loaded. Please try again."
      );
    }

    const selectedCard = {
      ...(findWalletCard(nextCards, mappedCard) || mappedCard),
      redemptionSlug: redemptionSlug || null,
      clientImg:
          mappedCard.clientImg || companyBranding?.logoUrl || null,
      clientName:
          mappedCard.clientName || companyBranding?.companyName || null,
    };

    setCards(nextCards);
    setHistoryRefreshVersion((version) => version + 1);
    activateCard(selectedCard);
    setPendingCard(null);
    setProfileIntent(null);
    setPage("redeem");
  };

  // -------------------------------------------------------
  // FIRST CODE ENTRY
  // -------------------------------------------------------

  const handleCodeSuccess = async (card) => {
    const cardWithCompany = {
      ...card,
      redemptionSlug: redemptionSlug || null,
      clientImg: card.clientImg || companyBranding?.logoUrl || null,
      clientName:
          card.clientName || companyBranding?.companyName || null,
    };

    setPendingCard(cardWithCompany);
    activateCard(cardWithCompany);

    if (cardWithCompany.redemptionMode === "WITHOUT_OTP") {
      setCards([cardWithCompany]);
      setPage("redeem");
      return;
    }

    const token = customerToken || readCustomerToken();
    if (token) {
      try {
        const profileResult = await fetchCustomerProfile(token);
        if (profileResult.exists) {
          setCustomerToken(token);
          const verifiedPhone =
              profileResult.profile?.phoneNumber || phone;
          if (verifiedPhone) setPhone(verifiedPhone);
          await continueFirstCodeAfterProfile(
              token,
              cardWithCompany,
              verifiedPhone
          );
          return;
        }
        if (profileResult.phoneNumber) setPhone(profileResult.phoneNumber);
        setProfileIntent("first-code");
        setPage("profile");
        return;
      } catch {
        clearCustomerToken();
        setCustomerToken("");
      }
    }

    setExistingPhone(cardWithCompany.existingPhone || null);
    setPage("mobile");
  };

  // -------------------------------------------------------
  // FIRST-TIME CODE: OTP -> CHECK PROFILE -> PROFILE FORM OR REWARD
  // -------------------------------------------------------

  const handleFirstCodeOtpVerified = async () => {
    const token = readCustomerToken();

    if (!token) {
      window.alert(
          "Customer login token was not received. Please verify OTP again."
      );
      setPage("mobile");
      return;
    }

    if (!pendingCard) {
      window.alert("The Truvish code is missing. Please enter your code again.");
      setPage("code");
      return;
    }

    setCustomerToken(token);

    let profileResult;
    try {
      profileResult = await fetchCustomerProfile(token);
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        window.alert(
            error?.message ||
            "Your verified session is not authorized. Please verify OTP again."
        );
        setPage("mobile");
        return;
      }

      setProfileIntent("first-code");
      setPage("profile");
      return;
    }

    if (!profileResult.exists) {
      setProfileIntent("first-code");
      setPage("profile");
      return;
    }

    try {
      await continueFirstCodeAfterProfile(token);
    } catch (error) {
      window.alert(
          error?.message || "Could not continue after OTP verification."
      );
      setPage("mobile");
    }
  };

  // -------------------------------------------------------
  // RETURNING USER: MOBILE + OTP -> PROFILE CHECK -> WALLET
  // -------------------------------------------------------

  const continueLoginAfterProfile = async (token) => {
    const found = await fetchMappedCards(phone, token);

    if (!found.length) {
      setCards([]);
      setProfileIntent(null);
      window.alert(
          "Your profile is saved. Now enter your Truvish code to add it to your wallet."
      );
      setPage("code");
      return;
    }

    setCards(found);
    activateCard(found[0]);
    setProfileIntent(null);
    setPage("chooseReward");
  };

  const handleLoginVerified = async () => {
    const token = readCustomerToken();

    if (!token) {
      window.alert(
          "Customer login token was not received. Please verify OTP again."
      );
      setPage("loginMobile");
      return;
    }

    setCustomerToken(token);

    let profileResult;
    try {
      profileResult = await fetchCustomerProfile(token);
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        window.alert(
            error?.message ||
            "Your verified session is not authorized. Please verify OTP again."
        );
        setPage("loginMobile");
        return;
      }

      setProfileIntent("login");
      setPage("profile");
      return;
    }

    if (!profileResult.exists) {
      setProfileIntent("login");
      setPage("profile");
      return;
    }

    try {
      await continueLoginAfterProfile(token);
    } catch (error) {
      window.alert(
          error?.message || "Unable to load your mapped Truvish codes."
      );
      setPage("loginMobile");
    }
  };

  // -------------------------------------------------------
  // SAVE FIRST-TIME PROFILE AND RESUME THE PENDING FLOW
  // -------------------------------------------------------

  const handleCustomerProfileSubmit = async (profile) => {
    const token = customerToken || readCustomerToken();
    if (!token) {
      throw new Error(
          "Your verified session has expired. Please verify OTP again."
      );
    }

    await saveCustomerProfile(profile, token);
    setCustomerToken(token);

    if (profileIntent === "first-code") {
      await continueFirstCodeAfterProfile(token);
      return;
    }

    if (profileIntent === "login") {
      await continueLoginAfterProfile(token);
      return;
    }

    throw new Error(
        "Could not determine the next step. Please restart verification."
    );
  };

  // -------------------------------------------------------
  // UPDATE ACTIVE CARD BALANCE
  // -------------------------------------------------------

  const handleBalanceUpdate = (newBalance) => {
    const value = Number(newBalance || 0);
    setRewardValue(value);

    setCards((previous) =>
        previous.map((card) =>
            card.code === truvishCode ? { ...card, value } : card
        )
    );
  };

  // -------------------------------------------------------
  // UPDATE ONE CARD AFTER REDEMPTION
  // -------------------------------------------------------

  const updateCard = (card) => {
    setCards((previous) =>
        previous.map((item) =>
            item.code === card.code
                ? { ...item, ...card, value: Number(card.value || 0) }
                : item
        )
    );

    if (card.code === truvishCode) {
      setRewardValue(Number(card.value || 0));
    }
  };

  // -------------------------------------------------------
  // SAVE SUCCESSFUL VOUCHER REDEMPTION FOR IMMEDIATE HISTORY
  // -------------------------------------------------------

  const handleVoucherRedeemed = useCallback((record) => {
    if (!record || typeof record !== "object") return;

    setLocalVoucherHistory((previous) => {
      const recordCode = String(
          record.voucherCode || record.voucher || record.voucherNumber || ""
      ).trim();
      const recordPin = String(record.voucherPin || record.pin || "").trim();
      const recordTruvishCode = String(
          record.truvishCode || record.code || ""
      )
          .trim()
          .toUpperCase();
      const recordKey = [recordTruvishCode, recordCode || recordPin].join("|");

      return [
        record,
        ...previous.filter((item) => {
          const itemVoucherCode = String(
              item.voucherCode || item.voucher || item.voucherNumber || ""
          ).trim();
          const itemVoucherPin = String(
              item.voucherPin || item.pin || ""
          ).trim();
          const itemKey = [
            String(item.truvishCode || item.code || "")
                .trim()
                .toUpperCase(),
            itemVoucherCode || itemVoucherPin,
          ].join("|");
          return itemKey !== recordKey;
        }),
      ];
    });

    setHistoryRefreshVersion((version) => version + 1);
  }, []);

  // -------------------------------------------------------
  // SELECT ONE MAPPED CARD
  // -------------------------------------------------------

  const handleSelectCard = (code) => {
    const normalizedCode = String(code || "").trim().toUpperCase();
    const card = cards.find(
        (item) =>
            String(item.code || "").trim().toUpperCase() === normalizedCode
    );
    if (card) {
      activateCard({
        ...card,
        redemptionSlug: redemptionSlug || null,
        clientImg: card.clientImg || companyBranding?.logoUrl || null,
        clientName:
            card.clientName || companyBranding?.companyName || null,
      });
    }
  };

  // -------------------------------------------------------
  // RETURN TO CODE PAGE / CLEAR CUSTOMER SESSION
  // -------------------------------------------------------

  const handleBackToCode = () => {
    clearCustomerToken();
    setCustomerToken("");
    resetFlowData();
    setPage("code");
  };

  return (
      <>
        {page === "code" && (
            <TruvCod
                onSuccess={handleCodeSuccess}
                onLogin={() => {
                  clearCustomerToken();
                  setCustomerToken("");
                  resetFlowData();
                  setPage("loginMobile");
                }}
                onVerifyCode={verifyEntryCode}
                redemptionSlug={redemptionSlug}
                companyBranding={companyBranding}
                companyBrandingLoading={companyBrandingLoading}
                companyBrandingError={companyBrandingError}
            />
        )}

        {page === "mobile" && (
            <EnterMobile
                existingPhone={existingPhone}
                onBack={handleBackToCode}
                onSendOtp={(mobile) => {
                  setPhone(mobile);
                  setPage("otp");
                }}
            />
        )}

        {page === "otp" && (
            <VerifyOtp
                phone={phone}
                onOtpVerified={handleFirstCodeOtpVerified}
                onChangeNumber={() => setPage("mobile")}
            />
        )}

        {page === "loginMobile" && (
            <EnterMobile
                login
                onBack={() => setPage("code")}
                onSendOtp={(mobile) => {
                  setPhone(mobile);
                  setPage("loginOtp");
                }}
            />
        )}

        {page === "loginOtp" && (
            <VerifyOtp
                phone={phone}
                onOtpVerified={handleLoginVerified}
                onChangeNumber={() => setPage("loginMobile")}
            />
        )}

        {page === "profile" && (
            <CustomerProfile
                phone={phone}
                onBack={() => {
                  setProfileIntent(null);
                  setPage(profileIntent === "login" ? "loginMobile" : "mobile");
                }}
                onSubmit={handleCustomerProfileSubmit}
            />
        )}

        {page === "redeem" && (
            <RedeemCard
                phone={phone}
                rewardValue={rewardValue}
                brandLogo={brandLogo}
                clientThemeImg={clientThemeImg}
                occasion={occasion}
                clientName={clientName}
                validity={validity}
                redemptionSlug={redemptionSlug}
                companyBranding={companyBranding}
                onChooseReward={() => setPage("chooseReward")}
                onCodeHistory={() => openHistory("redeem")}
            />
        )}

        {page === "chooseReward" && (
            <ChooseReward
                rewardValue={rewardValue}
                brandLogo={brandLogo}
                truvishCode={truvishCode}
                phone={phone}
                redemptionMode={redemptionMode}
                clientCategories={clientCategories}
                clientBrands={clientBrands}
                cards={cards}
                customerToken={customerToken}
                redemptionSlug={redemptionSlug}
                companyBranding={companyBranding}
                onSelectCard={handleSelectCard}
                onAddCard={addCard}
                onBalanceUpdate={handleBalanceUpdate}
                onCardUpdate={updateCard}
                onVoucherRedeemed={handleVoucherRedeemed}
                onBack={() => setPage("redeem")}
                onCodeHistory={() => openHistory("chooseReward")}
            />
        )}

        {page === "history" && (
            <RedemptionHistory
                phone={phone}
                truvishCode={truvishCode}
                cards={cards}
                customerToken={customerToken}
                localVoucherHistory={localVoucherHistory}
                historyRefreshVersion={historyRefreshVersion}
                redemptionSlug={redemptionSlug}
                onBack={() => setPage(historyReturnPage)}
            />
        )}
      </>
  );
};

export default App;

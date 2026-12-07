import { API_BASE_URL as BASE_URL } from "../config/api";

import React, { useState } from "react";
import { FaCopy } from "react-icons/fa";
import { CiShare2 } from "react-icons/ci";

import "./RedemptionHistoryDetailsPopup.css";
import ShareVoucherDetails from "./ShareVoucherDetails";



const RedemptionHistoryDetailsPopup = ({ item, onClose }) => {
  const [copiedField, setCopiedField] = useState("");
  const [showShare, setShowShare] = useState(false);
  const [showShareSuccess, setShowShareSuccess] = useState(false);

  if (!item) return null;

  const data = item || {};

  // =====================================================
  // HELPERS
  // =====================================================

  const firstValue = (...values) =>
      values.find(
          (value) =>
              value !== undefined &&
              value !== null &&
              String(value).trim() !== ""
      );

  const normalizeBrandNames = (value) => {
    let brands = [];

    if (Array.isArray(value)) {
      brands = value.map((brand) => {
        if (typeof brand === "string") {
          return brand.trim();
        }

        if (brand && typeof brand === "object") {
          return String(
              firstValue(
                  brand.brandName,
                  brand.name,
                  brand.clientBrandName
              ) || ""
          ).trim();
        }

        return "";
      });
    } else if (typeof value === "string" && value.trim()) {
      brands = [value.trim()];
    }

    return [...new Set(brands.filter(Boolean))];
  };

  const getFullUrl = (url, isUpload = false) => {
    if (!url) return "";

    let clean = String(url)
        .trim()
        .replace(/['"]/g, "")
        .replace(/\\/g, "/")
        .replace(/ /g, "%20");

    if (/^[A-Za-z]:\//.test(clean)) {
      const parts = clean.split("/");
      clean = parts[parts.length - 1];
    }

    if (/^https?:\/\//i.test(clean)) {
      return clean;
    }

    if (clean.startsWith("/")) {
      return `${BASE_URL}${clean}`;
    }

    return isUpload
        ? `${BASE_URL}/uploads/${clean}`
        : `${BASE_URL}/${clean}`;
  };

  const formatValue = (value) => {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
      return "-";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      return String(value);
    }

    return `INR ${number.toLocaleString("en-IN", {
      maximumFractionDigits: 2
    })}`;
  };

  const formatDate = (value) => {
    if (!value) return "-";

    const text = String(value).trim();

    const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? new Date(`${text}T00:00:00`)
        : new Date(text);

    if (Number.isNaN(date.getTime())) {
      return text;
    }

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  const humanizeStatus = (value) => {
    if (!value) return "Not available";

    const status = String(value).trim().toUpperCase();

    const labels = {
      ACTIVE: "Active",
      CODE_ASSIGNED: "Issued",
      CODE_CREATED: "Issued",
      ISSUED: "Issued",

      REDEEMED: "Redeemed",
      FULL_REDEEM: "Redeemed",
      FULL_REDEEMED: "Redeemed",
      FULLY_REDEEMED: "Redeemed",

      PARTIAL: "Partial",
      PARTIAL_REDEEM: "Partial",
      PARTIAL_REDEEMED: "Partial",
      PARTIALLY_REDEEMED: "Partial",

      EXPIRED: "Expired",
      CANCELLED: "Cancelled",
      CANCELED: "Cancelled",
      DEACTIVATED: "Deactivated",
      INACTIVE: "Inactive",
      BLOCKED: "Blocked",
      SUSPENDED: "Suspended",
      REVERSED: "Reversed",
      USED: "Used",
      UNAVAILABLE: "Unavailable"
    };

    return (
        labels[status] ||
        status
            .replace(/_/g, " ")
            .toLowerCase()
            .replace(/\b\w/g, (letter) => letter.toUpperCase())
    );
  };

  // =====================================================
  // COPY
  // =====================================================

  const handleCopy = async (label, value) => {
    if (!value || value === "-") return;

    try {
      await navigator.clipboard.writeText(String(value));

      setCopiedField(label);

      setTimeout(() => {
        setCopiedField("");
      }, 1500);
    } catch (error) {
      console.error("Copy failed:", error);
      window.alert("Copy failed");
    }
  };

  // =====================================================
  // DETERMINE POPUP TYPE
  // =====================================================

  const isVoucherPopup = data.__defaultTab === "VOUCHER";

  // =====================================================
  // CODE DETAILS
  // =====================================================

  const codeNumber = firstValue(
      data.truvishCode,
      data.code,
      data.codeNumber,
      data.userTruvishCode,
      data.truvishIdCodeNumber
  );

  const codeIssueDate = firstValue(
      data.codeIssuedAt,
      data.issuedAt,
      data.codeCreatedAt,
      data.truvishCodeTimestamp,
      data.truvishCodeTimeStamp,
      data.mappingCreatedAt,
      data.createdAt,
      data.eventTime
  );

  const codeValue = firstValue(
      data.originalValue,
      data.originalCodeValue,
      data.originalAmount,
      data.initialValue,
      data.codeValue,
      data.denomination
  );

  const currentCodeBalance = firstValue(
      data.currentBalance,
      data.remainingBalance,
      data.balance,
      data.value
  );

  const codeStatus = firstValue(
      data.truvishCodeStatus,
      data.codeStatus,
      data.currentCodeStatus,
      data.status,
      data.historyStatus,
      data.redeemStatus,
      data.historyEventType
  );

  const codeType = firstValue(
      data.codeType,
      data.code_type,
      data.type
  );

  const codeBrandNames = normalizeBrandNames(
      firstValue(
          data.clientBrand,
          data.clientBrands,
          data.assignedBrands
      )
  );

  const codeExpiryDate = firstValue(
      data.codeExpiryDate,
      data.expiryDate
  );

  // =====================================================
  // VOUCHER DETAILS
  // =====================================================

  const getVoucherDetails = (voucher) => {
    const brandName = firstValue(
        voucher?.brandName,
        voucher?.userBrandName,
        voucher?.inventoryVoucherName,
        voucher?.voucherBrandName,
        voucher?.brand?.name
    ) || "Brand";

    const voucherValue = firstValue(
        voucher?.redeemedValue,
        voucher?.userBrandValue,
        voucher?.selectedValue,
        voucher?.value,
        voucher?.amount
    );

    const voucherCode = firstValue(
        voucher?.voucherCode,
        voucher?.userBrandVoucher,
        voucher?.inventoryVoucherNumber,
        voucher?.voucher,
        voucher?.code
    ) || "-";

    const voucherPin = firstValue(
        voucher?.voucherPin,
        voucher?.userBrandPin,
        voucher?.inventoryVoucherPin,
        voucher?.pin
    ) || "-";

    const validityTill = firstValue(
        voucher?.validityTill,
        voucher?.userBrandValidity,
        voucher?.inventoryVoucherExpire,
        voucher?.expiryDate
    );

    const redeemedDate = firstValue(
        voucher?.redeemedAt,
        voucher?.redemptionDate,
        voucher?.redeemedDate,
        voucher?.createdAt,
        voucher?.eventTime,
        voucher?.date
    );

    const logoUrl = getFullUrl(
        firstValue(
            voucher?.brandLogo,
            voucher?.inventoryVoucherLogoUrl,
            voucher?.logoUrl
        ),
        true
    );

    const redemptionProcess =
        voucher?.redemptionProcess ||
        voucher?.inventoryVoucherProcess ||
        "";

    const brandUrl = voucher?.brandUrl || "";

    return {
      brandName,
      voucherValue,
      voucherCode,
      voucherPin,
      validityTill,
      redeemedDate,
      logoUrl,
      redemptionProcess,
      brandUrl
    };
  };

  const voucherDetails = getVoucherDetails(data);

  const {
    brandName,
    voucherValue,
    voucherCode,
    voucherPin,
    validityTill,
    logoUrl,
    redemptionProcess,
    brandUrl
  } = voucherDetails;

  const hasVoucherData = Boolean(
      data.brandName ||
      data.userBrandName ||
      data.inventoryVoucherName ||
      data.voucherCode ||
      data.userBrandVoucher ||
      data.inventoryVoucherNumber ||
      data.voucherPin ||
      data.userBrandPin
  );

  // =====================================================
  // REDEMPTION PROCESS
  // =====================================================

  const getSavedProcessFromLocal = (voucher) => {
    try {
      const store = JSON.parse(
          localStorage.getItem(
              "truvish_redemption_process_map"
          ) || "{}"
      );

      const details = getVoucherDetails(voucher);

      const normalizedBrandName = String(
          details.brandName || ""
      )
          .trim()
          .toLowerCase();

      const normalizedVoucherCode = String(
          details.voucherCode || ""
      ).trim();

      const normalizedVoucherPin = String(
          details.voucherPin || ""
      ).trim();

      const normalizedValidity = String(
          details.validityTill || ""
      ).trim();

      const normalizedValue = String(
          details.voucherValue || ""
      ).trim();

      const lookupKeys = [
        `brand_voucher_pin:${normalizedBrandName}__${normalizedVoucherCode}__${normalizedVoucherPin}`,
        `brand_voucher:${normalizedBrandName}__${normalizedVoucherCode}`,
        `brand_value:${normalizedBrandName}__${normalizedValue}`,
        `brand_validity:${normalizedBrandName}__${normalizedValidity}`,
        `brand:${normalizedBrandName}`
      ];

      for (const key of lookupKeys) {
        const found = store[key];

        if (found?.redemptionProcess) {
          return found.redemptionProcess;
        }
      }

      return "";
    } catch (error) {
      console.error(
          "Failed to read redemption process:",
          error
      );

      return "";
    }
  };

  const getSteps = (voucher) => {
    const details = getVoucherDetails(voucher);

    const processSource =
        details.redemptionProcess ||
        getSavedProcessFromLocal(voucher) ||
        "";

    if (!processSource) return [];

    if (Array.isArray(processSource)) {
      return processSource
          .map((step) => String(step).trim())
          .filter(Boolean);
    }

    return String(processSource)
        .split(/\r?\n|,/)
        .map((step) =>
            step.replace(/^\d+\.\s*/, "").trim()
        )
        .filter(Boolean);
  };

  const steps = getSteps(data);

  // =====================================================
  // CODE STATUS STYLE
  // =====================================================

  const getStatusStyle = (status) => {
    const value = String(status || "").trim().toUpperCase();

    if (
        [
          "ACTIVE",
          "ISSUED",
          "CODE_ASSIGNED",
          "CODE_CREATED"
        ].includes(value)
    ) {
      return {
        background: "#198754",
        color: "#ffffff"
      };
    }

    if (
        [
          "EXPIRED",
          "CANCELLED",
          "CANCELED",
          "DEACTIVATED",
          "BLOCKED"
        ].includes(value)
    ) {
      return {
        background: "#6c757d",
        color: "#ffffff"
      };
    }

    if (
        [
          "REDEEMED",
          "FULL_REDEEM",
          "FULL_REDEEMED",
          "FULLY_REDEEMED"
        ].includes(value)
    ) {
      return {
        background: "#dc3545",
        color: "#ffffff"
      };
    }

    if (
        [
          "PARTIAL",
          "PARTIAL_REDEEM",
          "PARTIAL_REDEEMED",
          "PARTIALLY_REDEEMED"
        ].includes(value)
    ) {
      return {
        background: "#f28c28",
        color: "#ffffff"
      };
    }

    return {
      background: "#e2ecee",
      color: "#0e4a63"
    };
  };

  // =====================================================
  // VOUCHER CARD
  // =====================================================

  const renderVoucherCard = () => (
      <div className="voucher-box history-voucher-box">

        {logoUrl ? (
            <img
                src={logoUrl}
                alt={brandName}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
            />
        ) : (
            <div className="history-voucher-fallback">
              {String(brandName).charAt(0).toUpperCase()}
            </div>
        )}

        <h4>{brandName}</h4>

        <div className="voucher-separator">
          <span className="cut left"></span>
          <span className="dashed-line"></span>
          <span className="cut right"></span>
        </div>

        <div className="amount">
          {formatValue(voucherValue)}
        </div>

        <div className="history-copy-panel">

          <div className="history-copy-field">
          <span className="history-field-label">
            Gift Card / Voucher Number
          </span>

            <div className="history-field-value-row">
              <strong>{voucherCode}</strong>

              <button
                  type="button"
                  className={`history-icon-copy-btn ${
                      copiedField === "voucher" ? "copied" : ""
                  }`}
                  onClick={() =>
                      handleCopy("voucher", voucherCode)
                  }
                  disabled={voucherCode === "-"}
                  aria-label="Copy voucher code"
                  data-tooltip={
                    copiedField === "voucher" ? "Copied" : "Copy"
                  }
              >
                <FaCopy />
              </button>
            </div>
          </div>

          <div className="history-copy-field">
          <span className="history-field-label">
            Code / PIN
          </span>

            <div className="history-field-value-row">
              <strong>{voucherPin}</strong>

              <button
                  type="button"
                  className={`history-icon-copy-btn ${
                      copiedField === "pin" ? "copied" : ""
                  }`}
                  onClick={() =>
                      handleCopy("pin", voucherPin)
                  }
                  disabled={voucherPin === "-"}
                  aria-label="Copy voucher pin"
                  data-tooltip={
                    copiedField === "pin" ? "Copied" : "Copy"
                  }
              >
                <FaCopy />
              </button>
            </div>
          </div>

        </div>

        <div className="history-bottom-row">

          <div className="history-bottom-left">

            <div className="history-validity">
              Valid till{" "}
              <strong>{formatDate(validityTill)}</strong>
            </div>

            {voucherDetails.redeemedDate && (
                <div className="history-validity">
                  Redeemed on{" "}
                  <strong>
                    {formatDate(voucherDetails.redeemedDate)}
                  </strong>
                </div>
            )}

            <div className="history-redeemed-success">
              Redeemed Successfully
            </div>

          </div>

          <button
              type="button"
              className="history-share-btn"
              onClick={() => setShowShare(true)}
          >
            <CiShare2 />
            Share
          </button>

        </div>

      </div>
  );

  // =====================================================
  // CODE DETAILS CONTENT
  // No CODE/VOUCHER tabs inside this section.
  // No redeemed voucher list.
  // =====================================================

  const renderCodeDetails = () => (
      <div className="history-code-section">

        <div className="history-code-header">
          <span>TRUVISH REWARD CODE</span>

          <h2>{codeNumber || "-"}</h2>

          {codeType && (
              <small>
                {String(codeType).toUpperCase()} CODE
              </small>
          )}
        </div>

        <div className="history-code-grid">

          <div className="history-code-field">
            <span>Reward Code</span>

            <strong>{codeNumber || "-"}</strong>

            {codeNumber && (
                <button
                    type="button"
                    className="history-code-copy"
                    onClick={() =>
                        handleCopy("code", codeNumber)
                    }
                >
                  <FaCopy />
                  {copiedField === "code" ? "Copied" : "Copy"}
                </button>
            )}
          </div>

          <div className="history-code-field history-code-brands-field">
            <span>Brand Names</span>

            {codeBrandNames.length > 0 ? (
                <div className="history-code-brand-list">
                  {codeBrandNames.map((brand, index) => (
                      <span
                          className="history-code-brand-chip"
                          key={`${brand}-${index}`}
                      >
                  {brand}
                </span>
                  ))}
                </div>
            ) : (
                <strong>Brand not available</strong>
            )}
          </div>

          <div className="history-code-field">
            <span>Issue Date</span>
            <strong>{formatDate(codeIssueDate)}</strong>
          </div>

          <div className="history-code-field">
            <span>Original Code Value</span>
            <strong>{formatValue(codeValue)}</strong>
          </div>

          <div className="history-code-field">
            <span>Status</span>

            <strong>
            <span
                className="history-code-status"
                style={getStatusStyle(codeStatus)}
            >
              {humanizeStatus(codeStatus)}
            </span>
            </strong>
          </div>

          <div className="history-code-field">
            <span>Remaining Balance</span>
            <strong>{formatValue(currentCodeBalance)}</strong>
          </div>

        </div>

        {codeExpiryDate && (
            <div className="history-code-expiry">
              <span>Code Valid Till</span>

              <strong>{formatDate(codeExpiryDate)}</strong>
            </div>
        )}

      </div>
  );

  // =====================================================
  // RENDER
  // =====================================================

  return (
      <>
        {/* EMAIL SUCCESS MESSAGE - VOUCHER ONLY */}

        {isVoucherPopup && (
            <div
                className={`history-top-success ${
                    showShareSuccess ? "show-history-success" : ""
                }`}
            >
              <div className="history-success-icon">✓</div>

              <div>
                <h4>Email Sent Successfully</h4>
                <p>Voucher delivered to recipient inbox</p>
              </div>
            </div>
        )}

        <div
            className="history-detail-overlay"
            onClick={onClose}
        >
          <div
              className="history-detail-card history-popup-card"
              onClick={(event) => event.stopPropagation()}
          >
            <button
                className="history-detail-close"
                type="button"
                onClick={onClose}
                aria-label="Close details"
            >
              ✕
            </button>

            <h3>
              {isVoucherPopup
                  ? "Voucher Details"
                  : "Truvish Code Details"}
            </h3>

            {/* CODE POPUP: ONLY CODE DETAILS */}

            {!isVoucherPopup && renderCodeDetails()}

            {/* VOUCHER POPUP: ONLY VOUCHER DETAILS */}

            {isVoucherPopup && (
                <div className="history-voucher-section">

                  {!hasVoucherData ? (
                      <div className="history-no-voucher">
                        <h4>No voucher redemption found</h4>

                        <p>
                          Voucher details will appear here after
                          redeeming a gift card.
                        </p>
                      </div>
                  ) : (
                      <>
                        {renderVoucherCard()}

                        {steps.length > 0 && (
                            <div className="process history-process">
                              <h4>Redemption Process</h4>

                              <ol>
                                {steps.map((step, index) => (
                                    <li key={index}>{step}</li>
                                ))}
                              </ol>
                            </div>
                        )}
                      </>
                  )}

                </div>
            )}

          </div>
        </div>

        {/* SHARE VOUCHER MODAL */}

        {isVoucherPopup && hasVoucherData && (
            <ShareVoucherDetails
                open={showShare}
                onClose={() => setShowShare(false)}
                onSuccess={() => {
                  setShowShareSuccess(true);

                  setTimeout(() => {
                    setShowShareSuccess(false);
                  }, 3000);
                }}
                voucher={{
                  inventoryVoucherNumber: voucherCode,
                  voucher: voucherCode,

                  inventoryVoucherPin: voucherPin,
                  pin: voucherPin,

                  inventoryVoucherExpire: validityTill,
                  validityTill,

                  selectedValue: voucherValue,
                  redeemedValue: voucherValue,

                  inventoryVoucherName: brandName,
                  brandName,

                  inventoryVoucherLogoUrl: logoUrl,
                  brandLogo: logoUrl,

                  redemptionProcess:
                      Array.isArray(redemptionProcess)
                          ? redemptionProcess.join("\n")
                          : redemptionProcess || "",

                  inventoryVoucherBrandUrl: brandUrl
                }}
            />
        )}
      </>
  );
};

export default RedemptionHistoryDetailsPopup;

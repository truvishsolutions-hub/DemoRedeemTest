import { API_BASE_URL as BASE_URL } from "../config/api";

import React, { useEffect, useMemo, useState } from "react";
import "./RedemptionHistory.css";
import RedemptionHistoryDetailsPopup from "./RedemptionHistoryDetailsPopup";
import { fetchCardsForPhone } from "../utils/cardsApi";
import { FaChevronLeft } from "react-icons/fa6";

const EMPTY_CARDS = [];



const firstValue = (...values) =>
    values.find(
        (value) =>
            value !== undefined &&
            value !== null &&
            String(value).trim() !== ""
    );

const normalizePhone = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
};

const normalizeCode = (code) =>
    String(code || "").trim().toUpperCase();

const normalizeBrandNames = (value) => {
  if (Array.isArray(value)) {
    return [
      ...new Set(
          value
              .map((brand) => {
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
              })
              .filter(Boolean)
      )
    ];
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
};

const extractRecords = (payload) => {
  const candidates = [
    payload,
    payload?.data,
    payload?.history,
    payload?.records,
    payload?.content,
    payload?.redemptions,
    payload?.voucherHistory,
    payload?.redemptionHistory,
    payload?.data?.history,
    payload?.data?.records,
    payload?.data?.content,
    payload?.data?.redemptions,
    payload?.data?.voucherHistory,
    payload?.data?.redemptionHistory,
    payload?.data?.data
  ];

  return candidates.find(Array.isArray) || [];
};

const getCodeFromCard = (card) =>
    firstValue(
        card?.code,
        card?.truvishCode,
        card?.codeNumber,
        card?.truvishIdCodeNumber
    );

const getCodeFromHistory = (item) =>
    firstValue(
        item?.truvishCode,
        item?.code,
        item?.userTruvishCode,
        item?.truvishIdCodeNumber
    );

const normalizeCodeCard = (card) => {
  const code = getCodeFromCard(card);

  if (!code) return null;

  const clientBrand = normalizeBrandNames(
      firstValue(
          card.clientBrand,
          card.clientBrands,
          card.assignedBrands
      )
  );

  return {
    ...card,

    id: card.id || `CODE-${normalizeCode(code)}`,

    code: normalizeCode(code),
    truvishCode: normalizeCode(code),

    codeType: firstValue(
        card.codeType,
        card.code_type,
        card.type
    ),

    originalValue: firstValue(
        card.originalValue,
        card.originalCodeValue,
        card.originalAmount,
        card.initialValue,
        card.denomination,
        card.codeValue
    ),

    currentBalance: firstValue(
        card.currentBalance,
        card.remainingBalance,
        card.balance,
        card.value
    ),

    issuedAt: firstValue(
        card.issuedAt,
        card.codeIssuedAt,
        card.truvishCodeTimestamp,
        card.truvishCodeTimeStamp,
        card.codeCreatedAt,
        card.issueDate
    ),

    clientBrand,

    status: firstValue(
        card.status,
        card.codeStatus,
        card.truvishCodeStatus,
        card.mappingStatus
    ) || "UNKNOWN"
  };
};

const isVoucherHistory = (item) => {
  const voucherCode = firstValue(
      item?.voucherCode,
      item?.userBrandVoucher,
      item?.inventoryVoucherNumber,
      item?.giftCardNumber
  );

  const voucherPin = firstValue(
      item?.voucherPin,
      item?.userBrandPin,
      item?.inventoryVoucherPin,
      item?.giftCardPin
  );

  const brandName = String(
      firstValue(
          item?.brandName,
          item?.userBrandName,
          item?.inventoryVoucherName
      ) || ""
  ).trim();

  const brandLogo = firstValue(
      item?.brandLogo,
      item?.inventoryVoucherLogoUrl
  );

  return Boolean(
      voucherCode ||
      voucherPin ||
      brandLogo ||
      (
          brandName &&
          brandName !== "-" &&
          brandName.toLowerCase() !== "brand"
      )
  );
};

const makeRecordKey = (item, index) => {
  const id = firstValue(item?.id, item?.historyId, item?.redemptionId);

  if (id !== undefined) return String(id);

  const code = normalizeCode(getCodeFromHistory(item));
  const voucherCode = String(firstValue(
      item?.voucherCode,
      item?.voucher,
      item?.voucherNumber,
      item?.userBrandVoucher,
      item?.inventoryVoucherNumber
  ) || "").trim();
  const voucherPin = String(firstValue(
      item?.voucherPin,
      item?.pin,
      item?.userBrandPin,
      item?.inventoryVoucherPin
  ) || "").trim();

  // Voucher number + Truvish code are stable across the local success
  // response and the later server-history response.
  if (voucherCode || voucherPin) {
    return [code, voucherCode || voucherPin].join("|");
  }

  const eventDate = String(firstValue(
      item?.redeemedAt,
      item?.redeemed_at,
      item?.eventTime,
      item?.createdAt
  ) || "").trim();

  return code || eventDate
      ? [code, eventDate].join("|")
      : `history-${index}`;
};

// ---------------------------------------------------------
// STATUS HELPERS
// ---------------------------------------------------------

const getStatusLabel = (status) => {
  if (!status) return "Not available";

  const normalized = String(status).trim().toUpperCase();

  const labels = {
    CODE_ASSIGNED: "Issued",
    CODE_CREATED: "Issued",
    ISSUED: "Issued",
    ACTIVE: "Active",

    FULL_REDEEM: "Redeemed",
    FULLY_REDEEMED: "Redeemed",
    FULL_REDEEMED: "Redeemed",
    REDEEMED: "Redeemed",

    PARTIAL: "Partial",
    PARTIAL_REDEEM: "Partial",
    PARTIAL_REDEEMED: "Partial",
    PARTIALLY_REDEEMED: "Partial",

    EXPIRED: "Expired",
    CANCELLED: "Cancelled",
    CANCELED: "Cancelled",
    BLOCKED: "Blocked",
    DEACTIVATED: "Deactivated",
    INACTIVE: "Inactive",
    UNAVAILABLE: "Unavailable",
    SUSPENDED: "Suspended"
  };

  return labels[normalized] || normalized.replace(/_/g, " ");
};

const getStatusClass = (status) => {
  const normalized = String(status || "").trim().toUpperCase();

  if (
      [
        "FULL_REDEEM",
        "FULLY_REDEEMED",
        "FULL_REDEEMED",
        "REDEEMED"
      ].includes(normalized)
  ) {
    return "redeemed";
  }

  if (
      [
        "PARTIAL",
        "PARTIAL_REDEEM",
        "PARTIAL_REDEEMED",
        "PARTIALLY_REDEEMED"
      ].includes(normalized)
  ) {
    return "partial";
  }

  if (
      [
        "ACTIVE",
        "ISSUED",
        "CODE_ASSIGNED",
        "CODE_CREATED"
      ].includes(normalized)
  ) {
    return "active";
  }

  if (normalized === "EXPIRED") {
    return "expired";
  }

  return "default";
};

const RedemptionHistory = ({
                             onBack,
                             truvishCode,
                             phone,
                             cards = EMPTY_CARDS,
                             customerToken,
                             localVoucherHistory = EMPTY_CARDS,
                             historyRefreshVersion = 0
                           }) => {
  const [loading, setLoading] = useState(true);
  const [voucherHistory, setVoucherHistory] = useState([]);
  const [freshCards, setFreshCards] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [activeTab, setActiveTab] = useState("CODE");
  const [error, setError] = useState("");

  // ---------------------------------------------------------
  // CODE HISTORY
  // ---------------------------------------------------------

  const codeHistory = useMemo(() => {
    const merged = new Map();

    // Use the server refresh as a base, then overlay App's current card state
    // so a code just added or redeemed is never replaced by a stale response.
    [...freshCards, ...(Array.isArray(cards) ? cards : [])].forEach((card) => {
      const normalized = normalizeCodeCard(card);
      if (!normalized) return;

      const key = `${normalized.codeType || "UNKNOWN"}:${normalized.code}`;
      merged.set(key, {
        ...(merged.get(key) || {}),
        ...normalized
      });
    });

    if (truvishCode) {
      const normalizedCode = normalizeCode(truvishCode);
      const exists = Array.from(merged.values()).some(
          (card) => normalizeCode(card.code) === normalizedCode
      );

      if (!exists) {
        merged.set(`UNKNOWN:${normalizedCode}`, {
          code: normalizedCode,
          truvishCode: normalizedCode,
          status: "UNKNOWN"
        });
      }
    }

    return Array.from(merged.values()).sort((a, b) => {
      const dateA = firstValue(
          a.issuedAt,
          a.mappedAt,
          a.mappingCreatedAt
      );

      const dateB = firstValue(
          b.issuedAt,
          b.mappedAt,
          b.mappingCreatedAt
      );

      const timeA = dateA ? new Date(dateA).getTime() : 0;
      const timeB = dateB ? new Date(dateB).getTime() : 0;

      return timeB - timeA;
    });
  }, [cards, freshCards, truvishCode]);

  // Refresh the mapped codes as soon as History opens. This makes a newly
  // entered code and the latest balance/status appear without re-login.
  useEffect(() => {
    let active = true;

    if (!phone || !customerToken) {
      setFreshCards([]);
      return () => {
        active = false;
      };
    }

    fetchCardsForPhone(phone, customerToken)
        .then((latestCards) => {
          if (active && Array.isArray(latestCards)) {
            setFreshCards(latestCards);
          }
        })
        .catch((fetchError) => {
          console.error("Could not refresh mapped codes for history:", fetchError);
        });

    return () => {
      active = false;
    };
  }, [phone, customerToken, historyRefreshVersion]);

  // ---------------------------------------------------------
  // FETCH VOUCHER HISTORY
  // ---------------------------------------------------------

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    const fetchRecords = async (endpoint) => {
      const headers = {
        Accept: "application/json",
        "Cache-Control": "no-cache",
        Pragma: "no-cache"
      };

      if (customerToken) {
        headers.Authorization = `Bearer ${customerToken}`;
      }

      const response = await fetch(endpoint, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        headers
      });

      if (!response.ok) {
        throw new Error(
            `History request failed (${response.status})`
        );
      }

      return extractRecords(await response.json());
    };

    const fetchHistory = async () => {
      setLoading(true);
      setError("");

      try {
        const normalizedPhone = normalizePhone(phone);

        let phoneRecords = [];
        let phoneRequestFailed = false;

        if (normalizedPhone) {
          try {
            phoneRecords = await fetchRecords(
                `${BASE_URL}/api/redemption-history/phone/${encodeURIComponent(
                    normalizedPhone
                )}`
            );
          } catch (requestError) {
            if (requestError.name === "AbortError") return;

            phoneRequestFailed = true;
            console.error(
                "Voucher history by phone failed:",
                requestError
            );
          }
        }

        // Always query each mapped code as well. The phone endpoint can be
        // temporarily behind or may return only a subset of the records.
        const codes = Array.from(
            new Set(
                [
                  ...codeHistory.map((card) => card.code),
                  truvishCode ? normalizeCode(truvishCode) : ""
                ].filter(Boolean)
            )
        );

        const perCodeResults = codes.length
            ? await Promise.all(
                codes.map(async (code) => {
                  try {
                    return await fetchRecords(
                        `${BASE_URL}/api/redemption-history/code/${encodeURIComponent(
                            code
                        )}`
                    );
                  } catch (requestError) {
                    if (requestError.name === "AbortError") throw requestError;
                    console.error(
                        `Voucher history for code ${code} failed:`,
                        requestError
                    );
                    return [];
                  }
                })
            )
            : [];

        const localRecords = Array.isArray(localVoucherHistory)
            ? localVoucherHistory
            : [];
        const records = [
          ...localRecords,
          ...phoneRecords,
          ...perCodeResults.flat()
        ];

        // Remove duplicate voucher records from local, phone and code APIs.
        const unique = new Map();

        records
            .filter(isVoucherHistory)
            .forEach((record, index) => {
              unique.set(
                  makeRecordKey(record, index),
                  record
              );
            });

        const sortedRecords = Array.from(unique.values()).sort(
            (a, b) => {
              const dateA = firstValue(
                  a.redeemedAt,
                  a.eventTime,
                  a.userBrandTimeTemp,
                  a.createdAt
              );

              const dateB = firstValue(
                  b.redeemedAt,
                  b.eventTime,
                  b.userBrandTimeTemp,
                  b.createdAt
              );

              const timeA = dateA
                  ? new Date(dateA).getTime()
                  : 0;

              const timeB = dateB
                  ? new Date(dateB).getTime()
                  : 0;

              return timeB - timeA;
            }
        );

        if (isMounted) {
          setVoucherHistory(sortedRecords);

          if (
              phoneRequestFailed &&
              !sortedRecords.length &&
              !codeHistory.length &&
              !truvishCode &&
              !localRecords.length
          ) {
            setError(
                "Unable to load voucher redemption history."
            );
          }
        }
      } catch (fetchError) {
        if (fetchError.name === "AbortError") return;

        console.error("History fetch error:", fetchError);

        if (isMounted) {
          setError("Unable to load redemption history.");
          setVoucherHistory([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [
    phone,
    truvishCode,
    codeHistory,
    customerToken,
    localVoucherHistory,
    historyRefreshVersion
  ]);

  // ---------------------------------------------------------
  // FORMAT HELPERS
  // ---------------------------------------------------------

  const formatDate = (value) => {
    if (!value) return "-";

    const text = String(value).trim();

    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? new Date(`${text}T00:00:00`)
        : new Date(text);

    if (Number.isNaN(parsed.getTime())) return text;

    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  const formatValue = (value) => {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
      return "-";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      return String(value);
    }

    return `₹${number.toLocaleString("en-IN", {
      maximumFractionDigits: 2
    })}`;
  };

  const getCodeIssueDate = (item) =>
      firstValue(
          item.issuedAt,
          item.codeIssuedAt,
          item.truvishCodeTimestamp,
          item.truvishCodeTimeStamp,
          item.issueDate
      );

  const getCodeAddedDate = (item) =>
      firstValue(
          item.mappingCreatedAt,
          item.mappedAt,
          item.createdAt,
          item.createdOn,
          item.linkedAt
      );

  const getCodeBrandNames = (item) =>
      normalizeBrandNames(
          firstValue(
              item.clientBrand,
              item.clientBrands,
              item.assignedBrands
          )
      );

  // ---------------------------------------------------------
  // CODE CARD
  // ---------------------------------------------------------

  const renderCodeCard = (item) => {
    const codeNumber = getCodeFromCard(item) || "-";

    const statusClass = getStatusClass(item.status);
    const statusLabel = getStatusLabel(item.status);

    const codeType = String(
        item.codeType || "DIGITAL"
    ).trim().toUpperCase();

    const brandNames = getCodeBrandNames(item);

    return (
        <article
            key={item.id || `${item.codeType}-${codeNumber}`}
            className="history-code-record"
        >
          {/* Top: Heading and code number */}
          <div className="history-code-record-heading">
          <span className="history-record-eyebrow">
            TRUVISH REWARD CODE
          </span>

            <h3 className="history-code-number">
              {codeNumber}
            </h3>

            <span className="history-code-type">
            {codeType} CODE
          </span>
          </div>

          {/* Center: Status */}
          <div className="history-code-status-center">
          <span
              className={`history-code-status-badge ${statusClass}`}
          >
            {statusLabel}
          </span>
          </div>

          {/* Bottom: View Details */}
          <div className="history-code-record-footer">
            <button
                type="button"
                className="view-details-btn"
                onClick={() => {
                  setSelectedItem({
                    ...item,

                    // Keep assigned brand information for code details.
                    clientBrand: brandNames,

                    // Popup opens on CODE details.
                    __defaultTab: "CODE"
                  });
                }}
            >
              View Details <span aria-hidden="true">›</span>
            </button>
          </div>
        </article>
    );
  };

  // ---------------------------------------------------------
  // VOUCHER CARD
  // ---------------------------------------------------------

  const renderVoucherCard = (item, index) => {
    const brandName = firstValue(
        item.brandName,
        item.userBrandName,
        item.inventoryVoucherName
    ) || "Brand";

    const logoUrl = firstValue(
        item.brandLogo,
        item.inventoryVoucherLogoUrl
    );

    const eventDate = firstValue(
        item.redeemedAt,
        item.eventTime,
        item.userBrandTimeTemp,
        item.createdAt
    );

    const voucherValue = firstValue(
        item.redeemedValue,
        item.userBrandValue,
        item.selectedValue
    );

    return (
        <article
            key={
                item.id ||
                `${getCodeFromHistory(item)}-${eventDate || index}`
            }
            className="history-card"
        >
          <div className="history-card-top">
            <div className="history-left">
              <div className="history-brand-logo-wrap">
                {logoUrl ? (
                    <img
                        src={
                          /^https?:\/\//i.test(logoUrl)
                              ? logoUrl
                              : `${BASE_URL}${
                                  String(logoUrl).startsWith("/")
                                      ? ""
                                      : "/"
                              }${logoUrl}`
                        }
                        alt={brandName}
                        className="history-brand-logo"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                    />
                ) : (
                    <div className="history-brand-fallback">
                      {String(brandName).charAt(0).toUpperCase()}
                    </div>
                )}
              </div>

              <div className="history-info">
                <h3>{brandName}</h3>

                <p>
                  {item.historyMessage || "Gift Card Redeemed"}
                </p>

                <p>
                  Value: <span>{formatValue(voucherValue)}</span>
                </p>
              </div>
            </div>

            <button
                type="button"
                className="view-details-btn"
                onClick={() =>
                    setSelectedItem({
                      ...item,
                      __defaultTab: "VOUCHER"
                    })
                }
            >
              View Details ›
            </button>
          </div>

          <div className="history-code-row">
          <span className="history-code">
            Truvish Code: {getCodeFromHistory(item) || "-"}
          </span>

            <span className="history-status">
            {getStatusLabel(
                item.redeemStatus || item.status
            )}
          </span>
          </div>
        </article>
    );
  };

  // ---------------------------------------------------------
  // GROUP HISTORY BY DATE
  // ---------------------------------------------------------

  const visibleHistory =
      activeTab === "CODE" ? codeHistory : voucherHistory;

  const groupedHistory = useMemo(() => {
    const groups = new Map();

    visibleHistory.forEach((item, index) => {
      const rawDate =
          activeTab === "CODE"
              ? firstValue(
                  getCodeIssueDate(item),
                  getCodeAddedDate(item)
              )
              : firstValue(
                  item.redeemedAt,
                  item.eventTime,
                  item.userBrandTimeTemp,
                  item.createdAt
              );

      const parsed = rawDate ? new Date(rawDate) : null;

      const valid =
          parsed && !Number.isNaN(parsed.getTime());

      const label = valid
          ? parsed.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "long",
            year: "numeric"
          })
          : "Date not available";

      if (!groups.has(label)) {
        groups.set(label, []);
      }

      groups.get(label).push({ item, index });
    });

    return Array.from(groups.entries());
  }, [visibleHistory, activeTab]);

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------

  return (
      <div className="history-page">
        <div className="history-header">
          <button
              type="button"
              className="history-back-btn"
              onClick={onBack}
              aria-label="Go back"
          >
            <FaChevronLeft size={22} />
          </button>

          <h1>Redemption History</h1>
        </div>

        {/* CODE | VOUCHER TABS */}
        <div
            className="history-page-tabs"
            role="tablist"
            aria-label="History type"
        >
          <button
              type="button"
              role="tab"
              aria-selected={activeTab === "CODE"}
              className={`history-page-tab ${
                  activeTab === "CODE" ? "active" : ""
              }`}
              onClick={() => setActiveTab("CODE")}
          >
            CODE <span>{codeHistory.length}</span>
          </button>

          <button
              type="button"
              role="tab"
              aria-selected={activeTab === "VOUCHER"}
              className={`history-page-tab ${
                  activeTab === "VOUCHER" ? "active" : ""
              }`}
              onClick={() => setActiveTab("VOUCHER")}
          >
            VOUCHER <span>{voucherHistory.length}</span>
          </button>
        </div>

        <div className="history-content">
          {activeTab === "VOUCHER" && loading ? (
              <div className="history-empty-card">
                Loading voucher history...
              </div>
          ) : error && activeTab === "VOUCHER" ? (
              <div className="history-empty-card">
                {error}
              </div>
          ) : visibleHistory.length === 0 ? (
              <div className="history-empty-card">
                {activeTab === "CODE"
                    ? "No Truvish codes are linked to this mobile number."
                    : "No voucher redemption history found."}
              </div>
          ) : (
              groupedHistory.map(([date, rows]) => (
                  <div key={date} className="history-group">
                    <p className="history-date">{date}</p>

                    {rows.map(({ item, index }) =>
                        activeTab === "CODE"
                            ? renderCodeCard(item)
                            : renderVoucherCard(item, index)
                    )}
                  </div>
              ))
          )}
        </div>

        <RedemptionHistoryDetailsPopup
            key={
              selectedItem
                  ? `${
                      selectedItem.id ||
                      getCodeFromCard(selectedItem) ||
                      "history"
                  }-${
                      selectedItem.redeemedAt ||
                      selectedItem.issuedAt ||
                      selectedItem.eventTime ||
                      selectedItem.__defaultTab ||
                      ""
                  }`
                  : "closed"
            }
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
        />
      </div>
  );
};

export default RedemptionHistory;

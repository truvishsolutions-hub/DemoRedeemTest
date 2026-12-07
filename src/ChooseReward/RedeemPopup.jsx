import { API_BASE_URL as BASE_URL } from "../config/api";

import React, { useEffect, useMemo, useRef, useState } from "react";

import "./RedeemPopup.css";

import RedeemDetailsPopup from "./RedeemDetailsPopup";
import loaderBox from "../assets/reveal/box-closed.png";

import FieldError from "../components/FieldError";

import { getShortError } from "../utils/errors";
import { toTermPoints } from "../utils/points";

import { FaRegCopy } from "react-icons/fa6";
import {
  IoCheckmarkCircle,
  IoClose,
} from "react-icons/io5";

// =====================================================
// API CONFIGURATION
// =====================================================



// Updated Spring Boot RedemptionController endpoint.
const REDEEM_API = `${BASE_URL}/api/redeem`;

const STORAGE_KEY = "truvish_redemption_process_map";

const CUSTOMER_TOKEN_KEY = "truvish_customer_token";


// =====================================================
// SAFE LOCAL STORAGE
// =====================================================

const safeGetLocalStorage = (key) => {

  try {

    if (typeof window === "undefined") {
      return null;
    }

    return window.localStorage.getItem(key);

  } catch {

    return null;
  }
};


const safeSetLocalStorage = (key, value) => {

  try {

    if (typeof window === "undefined") {
      return false;
    }

    window.localStorage.setItem(key, value);

    return true;

  } catch {

    return false;
  }
};


// =====================================================
// CUSTOMER JWT
// =====================================================

const getCustomerToken = () => {

  try {

    if (typeof window === "undefined") {
      return "";
    }

    return (
        window.sessionStorage.getItem(CUSTOMER_TOKEN_KEY) || ""
    );

  } catch {

    return "";
  }
};


// =====================================================
// RESPONSE HELPERS
// =====================================================

const getResponseMessage = (data, fallback) => {

  if (typeof data === "string" && data.trim()) {
    return data;
  }

  return (
      data?.message ||
      data?.error ||
      data?.details ||
      fallback
  );
};


const parseResponse = async (response) => {

  const responseText = await response.text();

  let data = {};

  if (responseText) {

    try {

      data = JSON.parse(responseText);

    } catch {

      data = responseText;
    }
  }

  if (!response.ok) {

    throw new Error(
        getResponseMessage(
            data,
            "Voucher redemption failed."
        )
    );
  }

  if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
  ) {

    throw new Error(
        "Invalid response received from server."
    );
  }

  return data;
};


// =====================================================
// REDEMPTION POPUP
// =====================================================

const RedeemPopup = ({
                       brand,
                       onClose,
                       truvishCode,
                       phone,
                       redemptionMode = "WITH_OTP",
                       onRedeemSuccess,
                     }) => {

  // =====================================================
  // STATES
  // =====================================================

  const [voucherDetails, setVoucherDetails] = useState(null);

  const [loading, setLoading] = useState(false);

  const [showRedeemLoader, setShowRedeemLoader] = useState(false);

  const [hideMainPopup, setHideMainPopup] = useState(false);

  const [showSuccessMessage, setShowSuccessMessage] = useState(false);

  const [logoBroken, setLogoBroken] = useState(false);

  const [redeemError, setRedeemError] = useState("");


  // =====================================================
  // TIMER REFERENCES
  // =====================================================

  const successTimerRef = useRef(null);

  const detailsTimerRef = useRef(null);


  // =====================================================
  // POPUP VISIBILITY
  // =====================================================

  const isSheetOpen = Boolean(brand) && !hideMainPopup;


  // =====================================================
  // CLEAR PENDING TIMERS
  // =====================================================

  const clearPendingTimers = () => {

    if (successTimerRef.current) {

      window.clearTimeout(successTimerRef.current);

      successTimerRef.current = null;
    }

    if (detailsTimerRef.current) {

      window.clearTimeout(detailsTimerRef.current);

      detailsTimerRef.current = null;
    }
  };


  // =====================================================
  // 1. RESET WHEN NEW BRAND IS SELECTED
  // =====================================================

  useEffect(() => {

    if (!brand?.inventoryId) return;

    setLogoBroken(false);

    setRedeemError("");

    setShowSuccessMessage(false);

    setHideMainPopup(false);

    setShowRedeemLoader(false);

  }, [brand?.inventoryId]);


  // =====================================================
  // 2. LOCK SCROLL AND SUPPORT ESCAPE
  // =====================================================

  useEffect(() => {

    if (!isSheetOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";


    const handleKeyDown = (event) => {

      if (event.key === "Escape" && !loading) {

        onClose?.();
      }

    };


    document.addEventListener(
        "keydown",
        handleKeyDown
    );


    return () => {

      document.body.style.overflow = previousOverflow;

      document.removeEventListener(
          "keydown",
          handleKeyDown
      );

    };

  }, [isSheetOpen, loading, onClose]);


  // =====================================================
  // 3. CLEAN UP TIMERS ON UNMOUNT
  // =====================================================

  useEffect(() => {

    return () => {
      clearPendingTimers();
    };

  }, []);


  // =====================================================
  // 4. REDEMPTION INSTRUCTIONS
  // =====================================================

  const steps = useMemo(() => {

    const processSource = brand?.redemptionProcess;

    if (Array.isArray(processSource)) {

      return processSource
          .map((step) => String(step ?? "").trim())
          .filter(Boolean);
    }

    return String(processSource || "")
        .split(/\r?\n|,/)
        .map((step) =>
            step
                .trim()
                .replace(/^\d+\s*[.)-]\s*/, "")
                .replace(/\\+$/, "")
        )
        .filter(Boolean)
        .map(
            (step) =>
                step.charAt(0).toUpperCase() + step.slice(1)
        );

  }, [brand?.redemptionProcess]);


  // =====================================================
  // 5. CLEAN IMAGE URL
  // =====================================================

  const cleanUrl = (url) => {

    if (!url) return "";

    let value = String(url)
        .trim()
        .replace(/['"]/g, "")
        .replace(/\\/g, "/")
        .replace(/ /g, "%20");


    if (/^[A-Za-z]:\//.test(value) || value.startsWith("//")) {

      const parts = value.split("/");

      value = parts[parts.length - 1];
    }


    if (/^https?:\/\//i.test(value)) {
      return value;
    }


    if (value.startsWith("/")) {
      return `${BASE_URL}${value}`;
    }


    if (value.startsWith("uploads/")) {
      return `${BASE_URL}/${value}`;
    }


    return `${BASE_URL}/uploads/${value}`;
  };


  // =====================================================
  // 6. SAVE REDEMPTION PROCESS
  // =====================================================

  const saveRedemptionProcessToLocal = ({
                                          brandName,
                                          voucherCode,
                                          voucherPin,
                                          validityTill,
                                          redeemedValue,
                                          redemptionProcess,
                                        }) => {

    const rawExisting = safeGetLocalStorage(STORAGE_KEY);

    let existing = {};

    try {

      const parsed = rawExisting
          ? JSON.parse(rawExisting)
          : {};

      if (
          parsed &&
          typeof parsed === "object" &&
          !Array.isArray(parsed)
      ) {

        existing = parsed;
      }

    } catch {

      existing = {};
    }


    const normalizedBrand = String(brandName || "")
        .trim()
        .toLowerCase();

    const normalizedVoucher = String(voucherCode || "").trim();

    const normalizedPin = String(voucherPin || "").trim();

    const normalizedValidity = String(validityTill || "").trim();

    const normalizedValue = String(
        redeemedValue ?? ""
    ).trim();


    const payload = {

      brandName: brandName || "",

      voucherCode: voucherCode || "",

      voucherPin: voucherPin || "",

      validityTill: validityTill || "",

      redeemedValue: redeemedValue ?? "",

      redemptionProcess: redemptionProcess || "",

      savedAt: Date.now(),

    };


    const keys = [

      normalizedBrand
          ? `brand:${normalizedBrand}`
          : null,

      normalizedBrand && normalizedVoucher
          ? `brand_voucher:${normalizedBrand}__${normalizedVoucher}`
          : null,

      normalizedBrand && normalizedVoucher && normalizedPin
          ? `brand_voucher_pin:${normalizedBrand}__${normalizedVoucher}__${normalizedPin}`
          : null,

      normalizedBrand && normalizedValue
          ? `brand_value:${normalizedBrand}__${normalizedValue}`
          : null,

      normalizedBrand && normalizedValidity
          ? `brand_validity:${normalizedBrand}__${normalizedValidity}`
          : null,

    ];


    keys
        .filter(Boolean)
        .forEach((key) => {

          existing[key] = payload;

        });


    return safeSetLocalStorage(
        STORAGE_KEY,
        JSON.stringify(existing)
    );
  };


  // =====================================================
  // 7. REDEEM VOUCHER
  //
  // POST /api/redeem
  //
  // Request parameters:
  // code
  // phone
  // brandName
  // selectedValue
  // brandLogo
  //
  // WITH_OTP:
  // Customer JWT compulsory.
  //
  // WITHOUT_OTP:
  // Existing flow preserved.
  // =====================================================

  const handleRedeem = async () => {

    if (loading) return;

    let detailsTimerScheduled = false;

    try {

      setLoading(true);

      setRedeemError("");


      // -----------------------------------------------
      // STEP 1: VALIDATE REDEMPTION INFORMATION
      // -----------------------------------------------

      const brandName = String(
          brand?.inventoryVoucherName || ""
      ).trim();

      const denomination = Number(
          brand?.selectedValue ?? 0
      );

      const normalizedCode = String(
          truvishCode || ""
      ).trim().toUpperCase();

      const mode = String(
          redemptionMode || "WITH_OTP"
      ).trim().toUpperCase();

      const requiresCustomerAuth = mode !== "WITHOUT_OTP";


      if (!normalizedCode) {

        throw new Error(
            "Truvish code is missing."
        );
      }


      if (!brandName) {

        throw new Error(
            "Please select a valid brand."
        );
      }


      if (
          !Number.isFinite(denomination) ||
          denomination <= 0
      ) {

        throw new Error(
            "Please select a valid voucher amount."
        );
      }


      // -----------------------------------------------
      // STEP 2: CUSTOMER JWT
      // -----------------------------------------------

      const customerToken = getCustomerToken();

      if (requiresCustomerAuth && !customerToken) {

        throw new Error(
            "Your login session has expired. Please verify your mobile number again."
        );
      }


      if (requiresCustomerAuth && !phone) {

        throw new Error(
            "Verified mobile number is required."
        );
      }


      // -----------------------------------------------
      // STEP 3: BUILD REQUEST PARAMETERS
      // -----------------------------------------------

      const params = new URLSearchParams();

      params.set("code", normalizedCode);

      params.set("brandName", brandName);

      params.set("selectedValue", String(denomination));


      if (phone) {

        params.set("phone", String(phone).trim());
      }


      if (brand?.inventoryVoucherLogoUrl) {

        params.set(
            "brandLogo",
            String(brand.inventoryVoucherLogoUrl)
        );
      }


      // -----------------------------------------------
      // STEP 4: REQUEST HEADERS
      // -----------------------------------------------

      const headers = {
        Accept: "application/json",
      };


      if (customerToken) {

        headers.Authorization =
            `Bearer ${customerToken}`;

      }


      // -----------------------------------------------
      // STEP 5: CALL UPDATED REDEMPTION API
      //
      // Old endpoint:
      // /api/voucher-inventory/redeem
      //
      // New endpoint:
      // /api/redeem
      // -----------------------------------------------

      const requestUrl =
          `${REDEEM_API}?${params.toString()}`;


      const response = await fetch(requestUrl, {

        method: "POST",

        headers,

      });


      const data = await parseResponse(response);


      // -----------------------------------------------
      // STEP 6: NORMALIZE BACKEND RESPONSE
      // -----------------------------------------------

      const voucherCode =
          data?.voucherCode ||
          data?.voucher ||
          data?.voucherNumber ||
          "";

      const voucherPin =
          data?.voucherPin ||
          data?.pin ||
          "";


      if (!voucherCode) {

        throw new Error(
            "Voucher was allocated, but its voucher code was not returned by the server. Check the redemption record before retrying."
        );
      }


      const mergedVoucherDetails = {

        ...data,

        brandName:
            data?.brandName ||
            brandName,


        denomination:
            data?.denomination ??
            denomination,


        selectedValue:
            data?.selectedValue ??
            data?.denomination ??
            denomination,


        redeemedValue:
            data?.redeemedValue ??
            data?.selectedValue ??
            data?.denomination ??
            denomination,


        voucher: voucherCode,

        voucherCode: voucherCode,

        pin: voucherPin,

        voucherPin: voucherPin,


        validityTill:
            data?.validityTill ||
            data?.validity_till ||
            "",


        redeemedAt:
            data?.redeemedAt ||
            data?.redeemed_at ||
            "",


        beforeBalance:
            data?.beforeBalance ??
            null,


        afterBalance:
            data?.afterBalance ??
            null,


        redeemStatus:
            data?.redeemStatus ||
            "",


        historyMessage:
            data?.historyMessage ||
            "",


        inventoryId:
            data?.inventoryId ??
            null,


        inventoryVoucherLogoUrl:
            cleanUrl(brand?.inventoryVoucherLogoUrl),


        inventoryVoucherName:
        brandName,


        inventoryVoucherBrandUrl:
            data?.inventoryVoucherBrandUrl ||
            brand?.inventoryVoucherBrandUrl ||
            "",


        redemptionProcess:
            brand?.redemptionProcess || "",


        truvishCode:
        normalizedCode,


        termCondition:
            brand?.termCondition || "",


        clientName:
            data?.clientName ||
            data?.client_name ||
            brand?.clientName ||
            brand?.client_name ||
            "",


        companyName:
            data?.companyName ||
            data?.company_name ||
            brand?.companyName ||
            brand?.company_name ||
            "",

      };


      // -----------------------------------------------
      // STEP 7: SHOW VOUCHER PREPARATION ANIMATION
      // -----------------------------------------------

      setShowRedeemLoader(true);

      setHideMainPopup(true);


      if (detailsTimerRef.current) {

        window.clearTimeout(detailsTimerRef.current);

        detailsTimerRef.current = null;
      }


      detailsTimerScheduled = true;


      detailsTimerRef.current = window.setTimeout(() => {


        setVoucherDetails(mergedVoucherDetails);


        // Preserve existing redemption instructions.
        saveRedemptionProcessToLocal({

          brandName:
              mergedVoucherDetails.brandName ||
              mergedVoucherDetails.inventoryVoucherName,

          voucherCode:
          mergedVoucherDetails.voucherCode,

          voucherPin:
          mergedVoucherDetails.voucherPin,

          validityTill:
          mergedVoucherDetails.validityTill,

          redeemedValue:
          mergedVoucherDetails.redeemedValue,

          redemptionProcess:
          mergedVoucherDetails.redemptionProcess,

        });


        setShowRedeemLoader(false);

        setShowSuccessMessage(true);


        if (successTimerRef.current) {

          window.clearTimeout(
              successTimerRef.current
          );
        }


        // Hide success message after 3 seconds.
        // Voucher details remain visible.
        successTimerRef.current = window.setTimeout(() => {

          setShowSuccessMessage(false);

          successTimerRef.current = null;

        }, 3000);


        // ---------------------------------------------
        // NOTIFY PARENT
        // Update reward card balance and inventory.
        // ---------------------------------------------

        if (typeof onRedeemSuccess === "function") {

          try {

            onRedeemSuccess(mergedVoucherDetails);

          } catch (callbackError) {

            console.error(
                "Redemption success callback failed:",
                callbackError
            );

          }
        }


        detailsTimerRef.current = null;


      }, 1600);

    } catch (error) {

      console.error(
          "Voucher redemption error:",
          error
      );


      setRedeemError(
          getShortError(
              error,
              "Voucher redemption failed."
          )
      );


      setShowRedeemLoader(false);

      setHideMainPopup(false);

    } finally {

      // Keep UI in loading state only while request is processing.
      // Loader animation continues independently after successful API response.
      if (!detailsTimerScheduled) {

        setLoading(false);

      } else {

        setLoading(false);

      }

    }
  };


  // =====================================================
  // 8. CLOSE VOUCHER DETAILS
  // =====================================================

  const handleDetailsClose = () => {

    clearPendingTimers();

    setVoucherDetails(null);

    setShowSuccessMessage(false);

    setShowRedeemLoader(false);

    setHideMainPopup(false);

    onClose?.();

  };


  // =====================================================
  // 9. UI
  // =====================================================

  if (!brand && !voucherDetails) {
    return null;
  }


  return (

      <>

        {/* ======================================
          SUCCESS MESSAGE
      ====================================== */}

        <div

            className={`redeem-top-success ${
                showSuccessMessage
                    ? "redeem-show-success"
                    : ""
            }`}

            role="status"

            aria-live="polite"

        >

          <IoCheckmarkCircle />


          <div>

            <h4>
              Voucher Redeemed Successfully
            </h4>

            <p>
              Your reward voucher is ready to use
            </p>

          </div>

        </div>


        {/* ======================================
          CONFIRM REDEMPTION SHEET
      ====================================== */}

        {brand && !hideMainPopup && (

            <div

                className="rp-overlay"

                onClick={(event) => {

                  if (
                      event.target === event.currentTarget &&
                      !loading
                  ) {

                    onClose?.();
                  }

                }}

            >

              <div

                  className="rp-sheet"

                  role="dialog"

                  aria-modal="true"

                  aria-labelledby="rp-title"

              >

                <div className="rp-handle" />


                <div className="rp-head">

                  <h3 id="rp-title">
                    Confirm redemption
                  </h3>


                  <button

                      className="rp-close"

                      onClick={onClose}

                      type="button"

                      aria-label="Close"

                      disabled={loading}

                  >

                    <IoClose />

                  </button>

                </div>


                <div className="rp-scroll">


                  {/* ==================================
                  SELECTED BRAND
              ================================== */}

                  <div className="rp-ticket">

                    <div className="rp-ticket__top">

                      <div className="rp-ticket__logo">

                        {brand?.inventoryVoucherLogoUrl &&
                        !logoBroken ? (

                            <img

                                src={cleanUrl(
                                    brand.inventoryVoucherLogoUrl
                                )}

                                alt={
                                    brand?.inventoryVoucherName ||
                                    "Brand"
                                }

                                onError={() => {
                                  setLogoBroken(true);
                                }}

                            />

                        ) : (

                            <span>

                        {String(
                            brand?.inventoryVoucherName || "?"
                        )
                            .charAt(0)
                            .toUpperCase()}

                      </span>

                        )}

                      </div>


                      <div className="rp-ticket__info">

                        <h4>
                          {brand?.inventoryVoucherName}
                        </h4>


                        {brand?.inventoryVoucherCatogry && (

                            <span>
                        {brand.inventoryVoucherCatogry}
                      </span>

                        )}

                      </div>

                    </div>


                    <div className="rp-ticket__sep">

                      <span className="rp-cut rp-cut--l" />

                      <span className="rp-dash" />

                      <span className="rp-cut rp-cut--r" />

                    </div>


                    <div className="rp-ticket__bottom">

                  <span>
                    Gift card value
                  </span>

                      <strong>

                        ₹
                        {Number(
                            brand?.selectedValue ?? 0
                        ).toLocaleString("en-IN")}

                      </strong>

                    </div>

                  </div>


                  {/* ==================================
                  TERMS AND CONDITIONS
              ================================== */}

                  {brand?.termCondition && (

                      <details className="tnc">

                        <summary>
                          Terms &amp; Conditions
                        </summary>


                        <ol className="tnc-points">

                          {toTermPoints(
                              brand.termCondition
                          ).map((term, index) => (

                              <li key={`${index}-${term}`}>

                        <span>
                          {index + 1}
                        </span>

                                <p>
                                  {term}
                                </p>

                              </li>

                          ))}

                        </ol>

                      </details>

                  )}


                  {/* ==================================
                  REDEMPTION INSTRUCTIONS
              ================================== */}

                  {steps.length > 0 && (

                      <div className="rp-process">

                        <h4>
                          How to redeem
                        </h4>


                        <ol>

                          {steps.map((step, index) => (

                              <li key={`${index}-${step}`}>

                        <span className="rp-step-no">
                          {index + 1}
                        </span>

                                <span>
                          {step}
                        </span>

                              </li>

                          ))}

                        </ol>

                      </div>

                  )}

                </div>


                {/* ==================================
                FOOTER
            ================================== */}

                <div className="rp-footer">

                  <FieldError
                      message={redeemError}
                      className="rp-error"
                  />


                  <p className="rp-note">

                    ₹
                    {Number(
                        brand?.selectedValue ?? 0
                    ).toLocaleString("en-IN")}{" "}

                    will be deducted from your balance.

                  </p>


                  <button

                      className="rp-cta"

                      onClick={handleRedeem}

                      disabled={loading}

                      type="button"

                  >

                    {loading ? (

                        <>

                          <span className="rp-spinner" />

                          Processing...

                        </>

                    ) : (

                        `Redeem ₹${Number(
                            brand?.selectedValue ?? 0
                        ).toLocaleString("en-IN")}`

                    )}

                  </button>

                </div>

              </div>

            </div>

        )}


        {/* ======================================
          VOUCHER PREPARATION LOADER
      ====================================== */}

        {showRedeemLoader && (

            <div className="redeem-loader-overlay">

              <div className="redeem-loader-box">

                <div className="rl-stage">

              <span
                  className="rl-rays"
                  aria-hidden="true"
              />

                  <span
                      className="rl-ring"
                      aria-hidden="true"
                  />


                  <span

                      className="rl-ring rl-ring--2"

                      aria-hidden="true"

                  />


                  <img

                      className="rl-box"

                      src={loaderBox}

                      alt=""

                  />


                  <span
                      className="rl-shadow"
                      aria-hidden="true"
                  />


                  {[0, 1, 2, 3, 4, 5].map((index) => (

                      <span

                          key={index}

                          className={`rl-spark rl-spark--${index}`}

                          aria-hidden="true"

                      />

                  ))}

                </div>


                <p>
                  Preparing your voucher
                </p>


                <span
                    className="rl-dots"
                    aria-hidden="true"
                >

              <i />

              <i />

              <i />

            </span>

              </div>

            </div>

        )}


        {/* ======================================
          VOUCHER DETAILS
          Remains visible until user closes it.
      ====================================== */}

        <RedeemDetailsPopup

            voucher={voucherDetails}

            onClose={handleDetailsClose}

            CopyIcon={FaRegCopy}

        />

      </>

  );

};

export default RedeemPopup;

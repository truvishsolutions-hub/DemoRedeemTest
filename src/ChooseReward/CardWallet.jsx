
import React, { useEffect, useRef, useState } from "react";

import {
  FiPlus,
  FiCheck,
  FiCreditCard,
  FiX,
  FiGift,
} from "react-icons/fi";

import FieldError from "../components/FieldError";
import Confetti from "../components/Confetti";

import {
  cleanCode,
  maskCode,
  toApiCode,
  useCodeInput,
} from "../utils/codeFormat";

import {
  cardProblem,
  fetchCard,
} from "../utils/cardsApi";

import "./CardWallet.css";

// =====================================================
// HELPERS
// =====================================================

const formatINR = (value) =>
    `₹${Number(value || 0).toLocaleString("en-IN")}`;

const normalizeCode = (value) =>
    cleanCode(value || "").toUpperCase();

const initials = (name = "") =>
    String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("") || "?";


// =====================================================
// 1. ADD CODE SHEET
//
// Responsibilities:
// - Validate entered code.
// - Check duplicate card.
// - Verify Digital / Physical code.
// - Check existing card problem.
// - Call parent onAdded callback.
// - Wait for permanent backend mapping.
// - Show success only after mapping succeeds.
//
// IMPORTANT:
// onAdded must return the saved card or true.
// Return false/null when backend mapping fails.
// =====================================================

export const AddCodeSheet = ({
                               cards = [],
                               phone,
                               onClose,
                               onAdded,
                             }) => {

  const [error, setError] = useState("");

  const [adding, setAdding] = useState(false);

  const { code, inputProps } = useCodeInput(
      () => setError("")
  );

  const mountedRef = useRef(false);


  // =====================================================
  // MOUNT / UNMOUNT
  // =====================================================

  useEffect(() => {

    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };

  }, []);


  // =====================================================
  // BODY SCROLL LOCK + ESCAPE
  // =====================================================

  useEffect(() => {

    const previousOverflow =
        document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {

      if (event.key === "Escape" && !adding) {
        onClose?.();
      }

    };

    document.addEventListener(
        "keydown",
        handleKeyDown
    );

    return () => {

      document.body.style.overflow =
          previousOverflow;

      document.removeEventListener(
          "keydown",
          handleKeyDown
      );

    };

  }, [onClose, adding]);


  // =====================================================
  // HANDLE ADD CODE
  // =====================================================

  const handleAdd = async () => {

    if (adding) return;


    // -----------------------------------------------
    // VALIDATE EMPTY CODE
    // -----------------------------------------------

    if (!cleanCode(code)) {

      setError("Please enter your code");

      return;
    }


    // -----------------------------------------------
    // NORMALIZE CODE
    // -----------------------------------------------

    const apiCode = toApiCode(code);

    if (!apiCode) {

      setError("Invalid code");

      return;
    }


    // -----------------------------------------------
    // DUPLICATE CHECK
    // -----------------------------------------------

    const alreadyExists = cards.some(
        (card) =>
            normalizeCode(card.code) ===
            normalizeCode(apiCode)
    );

    if (alreadyExists) {

      setError("This code is already added");

      return;
    }


    setError("");

    setAdding(true);


    try {

      // ---------------------------------------------
      // STEP 1: VERIFY DIGITAL / PHYSICAL CODE
      // ---------------------------------------------

      const result = await fetchCard(apiCode);

      if (!mountedRef.current) return;


      if (!result?.ok || !result.card) {

        setError(
            result?.message ||
            "Invalid Truvish code. Please check your code."
        );

        return;
      }


      // ---------------------------------------------
      // STEP 2: PREPARE CARD INFORMATION
      // ---------------------------------------------

      const card = {
        ...result.card,

        code: result.card.code || apiCode,

        value: Number(result.card.value || 0),

        redemptionMode:
            result.card.redemptionMode || "WITH_OTP",

        clientBrand:
            result.card.clientBrand || [],

        clientCategory:
            result.card.clientCategory || [],
      };


      // ---------------------------------------------
      // STEP 3: VALIDATE EXISTING CARD PROBLEMS
      // ---------------------------------------------

      const problem = cardProblem(card, phone);

      if (problem) {

        setError(problem);

        return;
      }


      // ---------------------------------------------
      // STEP 4: PERMANENT BACKEND MAPPING
      //
      // Parent callback must:
      // 1. Get customer JWT.
      // 2. Identify DIGITAL / PHYSICAL code.
      // 3. Call POST /api/user-code-mapping/add.
      // 4. Return mapped card after success.
      //
      // ---------------------------------------------

      if (typeof onAdded !== "function") {

        setError(
            "Code mapping service is unavailable. Please try again."
        );

        return;
      }


      const savedCard = await onAdded(card);


      if (!mountedRef.current) return;


      // Mapping API must succeed before showing success.
      if (!savedCard) {

        setError(
            "Code could not be linked to your mobile number. Please try again."
        );

        return;
      }


      // ---------------------------------------------
      // STEP 5: SUCCESS
      // Parent handles closing and success popup.
      // ---------------------------------------------

    } catch (err) {

      console.error(
          "Add Truvish code error:",
          err
      );

      if (mountedRef.current) {

        setError(
            err?.message ||
            "Something went wrong while adding your code."
        );
      }

    } finally {

      if (mountedRef.current) {
        setAdding(false);
      }

    }
  };


  // =====================================================
  // RENDER
  // =====================================================

  return (

      <div

          className="cw-overlay"

          onClick={(event) => {

            if (
                event.target === event.currentTarget &&
                !adding
            ) {
              onClose?.();
            }

          }}

      >

        <div

            className="cw-sheet"

            role="dialog"

            aria-modal="true"

            aria-labelledby="cw-title"

        >

        <span
            className="cw-sheet__handle"
            aria-hidden="true"
        />


          {/* ======================================
            HEADER
        ====================================== */}

          <header className="cw-sheet__head">

          <span className="cw-sheet__icon">

            <FiGift />

          </span>


            <div>

              <h3 id="cw-title">
                Add a reward code
              </h3>

              <p>
                Enter the code from your gift message
                to add its balance.
              </p>

            </div>


            <button

                type="button"

                className="cw-sheet__close"

                onClick={() => {
                  if (!adding) onClose?.();
                }}

                disabled={adding}

                aria-label="Close"

            >

              <FiX />

            </button>

          </header>


          {/* ======================================
            CODE INPUT
        ====================================== */}

          <label
              className="cw-sheet__label"
              htmlFor="cw-code"
          >

            Reward code

          </label>


          <div
              className={`cw-sheet__field ${
                  error ? "tv-invalid" : ""
              }`}
          >

            <FiGift aria-hidden="true" />


            <input

                {...inputProps}

                id="cw-code"

                autoFocus

                aria-invalid={!!error}

                disabled={adding}

                onKeyDown={(event) => {

                  if (event.key === "Enter") {

                    event.preventDefault();

                    handleAdd();
                  }

                }}

            />

          </div>


          {/* ======================================
            ERROR
        ====================================== */}

          <FieldError message={error} />


          {/* ======================================
            ADD BUTTON
        ====================================== */}

          <button

              type="button"

              className="cw-sheet__btn"

              onClick={handleAdd}

              disabled={adding}

          >

            {adding ? (

                "Verifying and linking code..."

            ) : (

                <>

                  <FiPlus aria-hidden="true" />

                  Add card

                </>

            )}

          </button>

        </div>

      </div>

  );
};


// =====================================================
// 2. CARD ADDED SUCCESS POPUP
//
// Shows only after permanent backend mapping succeeds.
// =====================================================

export const CardAddedPopup = ({
                                 card,
                                 brands = [],
                                 onClose,
                               }) => {

  const [brokenLogos, setBrokenLogos] =
      useState({});


  // =====================================================
  // BODY SCROLL LOCK
  // =====================================================

  useEffect(() => {

    const previousOverflow =
        document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {

      if (event.key === "Escape") {
        onClose?.();
      }

    };

    document.addEventListener(
        "keydown",
        handleKeyDown
    );

    return () => {

      document.body.style.overflow =
          previousOverflow;

      document.removeEventListener(
          "keydown",
          handleKeyDown
      );

    };

  }, [onClose]);


  const shown = brands.slice(0, 8);

  const more = Math.max(
      0,
      brands.length - shown.length
  );


  // =====================================================
  // RENDER
  // =====================================================

  return (

      <div

          className="cw-overlay cw-done-overlay"

          onClick={(event) => {

            if (event.target === event.currentTarget) {
              onClose?.();
            }

          }}

      >

        <Confetti active />


        <div

            className="cw-done"

            role="dialog"

            aria-modal="true"

            aria-labelledby="cw-done-title"

        >

          {/* CLOSE */}

          <button

              type="button"

              className="cw-sheet__close cw-done__close"

              onClick={onClose}

              aria-label="Close"

          >

            <FiX />

          </button>


          {/* SUCCESS ICON */}

          <span
              className="cw-done__badge"
              aria-hidden="true"
          >

          <FiGift />

        </span>


          <p className="cw-done__kicker">

            Congratulations!

          </p>


          {/* AMOUNT */}

          <h3
              id="cw-done-title"
              className="cw-done__amount"
          >

            {formatINR(card?.value)}

          </h3>


          <p className="cw-done__sub">

            Added to your wallet · card{" "}

            <b>
              {maskCode(card?.code)}
            </b>

          </p>


          {/* ======================================
            AVAILABLE BRANDS
        ====================================== */}

          {shown.length > 0 && (

              <div className="cw-done__brands">

            <span className="cw-done__label">

              You can use it on

            </span>


                <ul>

                  {shown.map((brand) => (

                      <li key={brand.name}>

                  <span className="cw-done__logo">

                    {brand.logo &&
                    !brokenLogos[brand.name] ? (

                        <img

                            src={brand.logo}

                            alt=""

                            onError={() => {

                              setBrokenLogos((previous) => ({
                                ...previous,
                                [brand.name]: true,
                              }));

                            }}

                        />

                    ) : (

                        initials(brand.name)

                    )}

                  </span>


                        <span className="cw-done__name">

                    {brand.name}

                  </span>

                      </li>

                  ))}


                  {more > 0 && (

                      <li className="cw-done__more">

                  <span className="cw-done__logo">

                    +{more}

                  </span>

                        <span className="cw-done__name">

                    more

                  </span>

                      </li>

                  )}

                </ul>

              </div>

          )}


          {/* ======================================
            CONTINUE SHOPPING
        ====================================== */}

          <button

              type="button"

              className="cw-sheet__btn cw-done__btn"

              onClick={onClose}

          >

            Start shopping

            <span aria-hidden="true">
            →
          </span>

          </button>

        </div>

      </div>

  );
};


// =====================================================
// 3. CARD WALLET
//
// This component can be used whenever the wallet strip
// is enabled in ChooseReward.jsx.
//
// All card additions go through the parent onAdd
// callback, which handles permanent backend mapping.
// =====================================================

const CardWallet = ({
                      cards = [],
                      activeCode,
                      phone,
                      onSelect,
                      onAdd,
                    }) => {

  const [adding, setAdding] = useState(false);

  const [toast, setToast] = useState("");


  // =====================================================
  // TOAST TIMER
  // =====================================================

  useEffect(() => {

    if (!toast) return;

    const timer = window.setTimeout(
        () => setToast(""),
        2600
    );

    return () => window.clearTimeout(timer);

  }, [toast]);


  // =====================================================
  // CLOSE ADD SHEET
  // =====================================================

  const closeSheet = () => {
    setAdding(false);
  };


  // =====================================================
  // ADD AND SAVE CARD
  //
  // Do not close the sheet until the parent confirms
  // permanent mapping has succeeded.
  // =====================================================

  const handleAdded = async (card) => {

    try {

      if (typeof onAdd !== "function") {

        setToast("Card mapping service unavailable.");

        return false;
      }


      const savedCard = await onAdd(card);


      if (!savedCard) {

        return false;
      }


      setToast(
          `Card added · ${formatINR(savedCard.value)}`
      );

      closeSheet();

      return savedCard;

    } catch (error) {

      console.error(
          "Wallet card mapping failed:",
          error
      );

      return false;

    }

  };


  // =====================================================
  // TOTAL BALANCE
  // =====================================================

  const totalBalance = cards.reduce(
      (sum, card) =>
          sum + Number(card.value || 0),
      0
  );


  // =====================================================
  // RENDER
  // =====================================================

  return (

      <section
          className="cw"
          aria-label="Your cards"
      >


        {/* ======================================
          TOTAL WALLET BALANCE
      ====================================== */}

        {cards.length > 0 && (

            <div className="cw__total">

          <span
              className="cw__total-icon"
              aria-hidden="true"
          >

            <FiCreditCard />

          </span>


              <span className="cw__total-text">

            <small>
              Wallet balance
            </small>

            <strong>
              {formatINR(totalBalance)}
            </strong>

          </span>


              <span className="cw__total-count">

            {cards.length}{" "}

                {cards.length === 1 ? "card" : "cards"}

          </span>

            </div>

        )}


        {/* ======================================
          WALLET HEADER
      ====================================== */}

        <div className="cw__head">

          <h2>

            Your cards

            {cards.length > 0 && (

                <span>
              {cards.length}
            </span>

            )}

          </h2>


          {cards.length > 0 && (

              <button

                  type="button"

                  className="cw__head-add"

                  onClick={() => setAdding(true)}

                  disabled={adding}

              >

                <FiPlus aria-hidden="true" />

                Add code

              </button>

          )}

        </div>


        {/* HINT */}

        {cards.length > 1 && (

            <p className="cw__hint">

              Tap a card to redeem from it

            </p>

        )}


        {/* ======================================
          EMPTY WALLET
      ====================================== */}

        {cards.length === 0 ? (

            <button

                type="button"

                className="cw__empty"

                onClick={() => setAdding(true)}

            >

          <span className="cw__empty-icon">

            <FiCreditCard />

          </span>


              <span className="cw__empty-text">

            <strong>
              No cards yet
            </strong>

            <small>
              Add your reward code to see gift cards
            </small>

          </span>


              <span className="cw__empty-cta">

            <FiPlus aria-hidden="true" />

            Add code

          </span>

            </button>

        ) : (


            // ======================================
            // WALLET CARDS
            // ======================================

            <div className="cw__row">

              {cards.map((card) => {

                const active =
                    card.code === activeCode;

                return (

                    <button

                        type="button"

                        key={card.code}

                        className={`cw__card ${
                            active ? "is-active" : ""
                        }`}

                        onClick={() => {

                          if (!active) {
                            onSelect?.(card.code);
                          }

                        }}

                        aria-pressed={active}

                    >

                <span className="cw__card-top">

                  <span
                      className="cw__chip"
                      aria-hidden="true"
                  />


                  {active && (

                      <span className="cw__inuse">

                      <FiCheck aria-hidden="true" />

                      In use

                    </span>

                  )}

                </span>


                      <strong>
                        {formatINR(card.value)}
                      </strong>


                      <small>
                        {maskCode(card.code)}
                      </small>

                    </button>

                );

              })}


              {/* ADD CARD BUTTON */}

              <button

                  type="button"

                  className="cw__add"

                  onClick={() => setAdding(true)}

                  disabled={adding}

              >

            <span className="cw__add-icon">

              <FiPlus />

            </span>

                Add code

              </button>

            </div>

        )}


        {/* ======================================
          TOAST
      ====================================== */}

        {toast && (

            <p
                className="cw__toast"
                role="status"
            >

              <FiCheck aria-hidden="true" />

              {toast}

            </p>

        )}


        {/* ======================================
          ADD CODE SHEET
      ====================================== */}

        {adding && (

            <AddCodeSheet

                cards={cards}

                phone={phone}

                onClose={closeSheet}

                onAdded={handleAdded}

            />

        )}

      </section>

  );

};

export default CardWallet;

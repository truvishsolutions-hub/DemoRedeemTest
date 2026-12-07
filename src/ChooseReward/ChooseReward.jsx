import { API_BASE_URL as BASE_URL } from "../config/api";
import React, { useEffect, useMemo, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import {
  FiSearch,
  FiX,
  FiChevronDown,
  FiCheck,
  FiGift,
  FiInfo,
} from "react-icons/fi";
import AppNavbar from "../components/AppNavbar";
import RedeemPopup from "./RedeemPopup";
import BrandInfoSheet from "../components/BrandInfoSheet";
import SupportFab from "../components/SupportFab";
import CardWallet from "./CardWallet"; // hidden for now, see "YOUR CARDS"
import { AddCodeSheet, CardAddedPopup } from "./CardWallet";
import { fetchCard, phoneKey } from "../utils/cardsApi";
import truvishLogo from "../assets/logo/TV-BG.png";
import "./ChooseReward.css";

// API base URL is configured centrally in the root .env file.


// Same support contact as the code / phone / OTP pages
const SUPPORT_EMAIL = "hello@truvish.com";
const SUPPORT_PHONE = "+91 99009 45241";

// Reward-store banners are uploaded from the admin panel
// (POST /api/admin/banner/upload → banner1..banner4) and read back from
// /api/admin/config. Shown uncropped (object-fit contain + blurred fill).
const BANNER_SLOTS = ["banner1", "banner2", "banner3", "banner4"];

// Average colour of the outer columns of a banner → a left-to-right gradient
// for the space beside it. Resolves "" when it can't be read (the blurred
// fallback is used then).
const sampleEdgeFill = (src) =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onerror = () => resolve("");
      img.onload = () => {
        try {
          const W = 48;
          const H = 27;
          const canvas = document.createElement("canvas");
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, W, H);
          const avg = (x0) => {
            const { data } = ctx.getImageData(x0, 0, 2, H);
            const sum = [0, 0, 0];
            for (let i = 0; i < data.length; i += 4) {
              sum[0] += data[i];
              sum[1] += data[i + 1];
              sum[2] += data[i + 2];
            }
            const n = data.length / 4;
            return `rgb(${sum.map((v) => Math.round(v / n)).join(", ")})`;
          };
          resolve(`linear-gradient(90deg, ${avg(0)}, ${avg(W - 2)})`);
        } catch {
          resolve("");
        }
      };
      img.src = src;
    });

const toBanners = (config, toUrl) =>
    BANNER_SLOTS.filter((slot) => config?.[slot]).map((slot, i) => ({
      key: `${slot}-${config[slot]}`,
      src: toUrl(config[slot]),
      alt: `Banner ${i + 1}`,
    }));



const normList = (list) =>
    (list || []).filter(Boolean).map((item) => String(item).trim().toLowerCase());

// A card can be spent on a brand when its client allowed that brand (or the
// brand's category). A card with no list can be spent on every brand.
const cardAllowsBrand = (card, brand) => {
  const allowedBrands = normList(card.clientBrand);
  if (allowedBrands.length) {
    return allowedBrands.includes(String(brand.inventoryVoucherName || "").trim().toLowerCase());
  }
  const allowedCategories = normList(card.clientCategory);
  if (allowedCategories.length) {
    return allowedCategories.includes(String(brand.inventoryVoucherCatogry || "").trim().toLowerCase());
  }
  return true;
};

const formatINR = (value) =>
    `₹${Number(value || 0).toLocaleString("en-IN")}`;

const getInitials = (name = "") =>
    String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("") || "?";

const ChooseReward = ({
                        rewardValue = 0,
                        brandLogo,
                        truvishCode,
                        phone,
                        redemptionMode = "WITH_OTP",
                        clientCategories = [],
                        clientBrands = [],
                        cards = [],
                        customerToken = "",
                        // onSelectCard, // card wallet strip hidden for now
                        onAddCard,
                        onCardUpdate, // (card) => refresh one card's balance in the wallet
                        onCodeHistory,
                        onVoucherRedeemed,
                        onBalanceUpdate,
                      }) => {
  const [allBrands, setAllBrands] = useState([]);
  const [brandDenominations, setBrandDenominations] = useState({});
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [denominationsLoading, setDenominationsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const activeTab = "All"; // category filters removed – always show all brands

  const [activeIndex, setActiveIndex] = useState(0);

  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedBrandName, setSelectedBrandName] = useState("");
  const [selectedAmount, setSelectedAmount] = useState(null);

  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [dropdownUp, setDropdownUp] = useState(false);
  const [redeemPopupOpen, setRedeemPopupOpen] = useState(false);
  const [infoBrand, setInfoBrand] = useState(null);
  const [brokenLogos, setBrokenLogos] = useState({});

  const dropdownRefs = useRef({});

  const autoplay = useMemo(
      () =>
          Autoplay({
            delay: 3500,
            stopOnInteraction: false,
            stopOnMouseEnter: true,
            stopOnFocusIn: false,
          }),
      []
  );

  const [emblaRef, emblaApi] = useEmblaCarousel(
      {
        loop: true,
        align: "start",
        dragFree: false,
        containScroll: "keepSnaps",
      },
      [autoplay]
  );

  const getFullUrl = (url, isUpload = false) => {
    if (!url) return "";

    let clean = String(url).trim().replace(/['"]/g, "");
    clean = clean.replace(/\\/g, "/").replace(/ /g, "%20");

    const looksLikeWindowsPath = /^[A-Za-z]:\//.test(clean);

    if (looksLikeWindowsPath) {
      const parts = clean.split("/");
      clean = parts[parts.length - 1];
    }

    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      return clean;
    }

    if (clean.startsWith("/uploads/")) {
      return `${BASE_URL}${clean}`;
    }

    if (clean.startsWith("/")) {
      return `${BASE_URL}${clean}`;
    }

    if (isUpload) {
      return `${BASE_URL}/uploads/${clean}`;
    }

    return `${BASE_URL}/${clean}`;
  };

  const fullLogo = getFullUrl(brandLogo, true);

  const [banners, setBanners] = useState([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  // images whose file is missing on the server (skipped, never a blank slide)
  const [brokenBanners, setBrokenBanners] = useState({});
  const visibleBanners = useMemo(
      () => banners.filter((b) => !brokenBanners[b.src]),
      [banners, brokenBanners]
  );
  const bannerIds = visibleBanners.map((b) => b.key).join("|");

  // Only the banners set in the admin panel are shown (e.g. 1 and 3 when 2
  // and 4 are empty). Re-checked every 30s and when the tab regains focus, so
  // an upload or delete shows up without reloading the page.
  useEffect(() => {
    let alive = true;
    const load = () =>
        fetch(`${BASE_URL}/api/admin/config`, { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
            .then((data) => {
              if (!alive) return;
              const next = toBanners(data, (u) => getFullUrl(u, true));
              // keep the same array when nothing changed (no carousel reset)
              setBanners((prev) =>
                  prev.map((b) => b.key).join("|") === next.map((b) => b.key).join("|")
                      ? prev
                      : next
              );
            })
            .catch((err) => console.error("Banner API error:", err))
            .finally(() => alive && setBannersLoading(false));

    load();
    const timer = setInterval(load, 30000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  // The empty space beside a banner is painted with the banner's own left /
  // right edge colours, so the banner blends in instead of looking cut off.
  const [bannerFills, setBannerFills] = useState({});
  useEffect(() => {
    visibleBanners.forEach((b) => {
      if (bannerFills[b.src] !== undefined) return;
      sampleEdgeFill(b.src).then((fill) =>
          setBannerFills((m) => (m[b.src] !== undefined ? m : { ...m, [b.src]: fill }))
      );
    });
  }, [visibleBanners, bannerFills]);

  // Slides change after the carousel mounted, so let Embla re-measure them
  useEffect(() => {
    emblaApi?.reInit();
  }, [emblaApi, bannerIds]);

  const fetchInventory = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/inventory`);
      const data = await res.json();
      // API now sends howToRedeem / termCondition; keep the old field name too
      setAllBrands(
          (Array.isArray(data) ? data : []).map((b) => ({
            ...b,
            redemptionProcess: b.redemptionProcess || b.howToRedeem || "",
            termCondition: b.termCondition || "",
          }))
      );
    } catch (err) {
      console.error("Inventory API error:", err);
      setAllBrands([]);
    } finally {
      setInventoryLoading(false);
    }
  };

  const fetchLatestBalance = async () => {
    if (!truvishCode) return;

    try {
      const res = await fetch(
          `${BASE_URL}/api/truvish/verify/${encodeURIComponent(truvishCode)}`
      );

      if (!res.ok) return;

      const data = await res.json();

      if (data?.value != null) {
        onBalanceUpdate?.(Number(data.value || 0));
      }
    } catch (error) {
      console.error("Live balance update failed:", error);
    }
  };


  useEffect(() => {
    if (!emblaApi) return;

    const onSelect = () => {
      setActiveIndex(emblaApi.selectedScrollSnap());
    };

    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);

    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi]);

  useEffect(() => {
    fetchInventory();
  }, []);

  useEffect(() => {
    if (!truvishCode) return;

    fetchLatestBalance();

    const interval = setInterval(fetchLatestBalance, 5000);

    return () => clearInterval(interval);
  }, [truvishCode]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (
          openDropdownId !== null &&
          dropdownRefs.current[openDropdownId] &&
          !dropdownRefs.current[openDropdownId].contains(e.target)
      ) {
        setOpenDropdownId(null);
      }
    };

    const handleEscape = (e) => {
      if (e.key === "Escape") {
        setOpenDropdownId(null);
      }
    };

    // Pointer events cover mouse, touch and stylus without firing two
    // separate outside-click handlers on mobile.
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openDropdownId]);

  // Every card in the wallet; adding a card adds its brands to the catalog
  // instead of replacing it. (Falls back to the single active card.)
  const walletCards = useMemo(() => {
    if (cards.length) return cards;
    if (!truvishCode) return [];
    return [{
      code: truvishCode,
      value: Number(rewardValue || 0),
      redemptionMode,
      clientBrand: clientBrands,
      clientCategory: clientCategories,
    }];
  }, [cards, truvishCode, rewardValue, redemptionMode, clientBrands, clientCategories]);

  // most a brand can be bought for = biggest balance among cards allowed for it
  const maxSpendFor = (brand) =>
      walletCards.reduce(
          (max, c) => (cardAllowsBrand(c, brand) ? Math.max(max, Number(c.value || 0)) : max),
          0
      );

  // amounts of a brand the wallet can pay for
  const amountsFor = (brand) => {
    const max = maxSpendFor(brand);
    return (brandDenominations[brand.inventoryId] || []).filter((v) => v <= max);
  };

  // brands at least one card with balance can be spent on
  const brands = useMemo(() => {
    const list = Array.isArray(allBrands) ? allBrands : [];
    return list.filter((brand) =>
        walletCards.some((c) => Number(c.value || 0) > 0 && cardAllowsBrand(c, brand))
    );
  }, [allBrands, walletCards]);

  useEffect(() => {
    let cancelled = false;

    const loadDenominations = async () => {
      setDenominationsLoading(true);

      const entries = await Promise.all(
          brands.map(async (brand) => {
            const brandName = brand.inventoryVoucherName;

            try {
              const res = await fetch(
                  `${BASE_URL}/api/voucher-inventory/denominations?brandName=${encodeURIComponent(
                      brandName
                  )}`
              );

              if (!res.ok) {
                return [brand.inventoryId, []];
              }

              const data = await res.json();

              const filtered = (Array.isArray(data) ? data : [])
                  .map((v) => Number(v))
                  .filter((v) => !Number.isNaN(v) && Number(v) > 0)
                  .sort((a, b) => a - b);

              return [brand.inventoryId, filtered];
            } catch (error) {
              console.error(`Denomination load failed for ${brandName}`, error);
              return [brand.inventoryId, []];
            }
          })
      );

      if (cancelled) return;

      setBrandDenominations(Object.fromEntries(entries));
      setDenominationsLoading(false);
    };

    if (brands.length > 0) {
      loadDenominations();
    } else {
      setBrandDenominations({});
      if (!inventoryLoading) setDenominationsLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [brands, inventoryLoading]);

  const filteredBrands = useMemo(() => {
    const s = search.trim().toLowerCase();

    return brands.filter((b) => {
      const brandName = String(b.inventoryVoucherName || "").toLowerCase();
      const brandCategory = String(
          b.inventoryVoucherCatogry || ""
      ).toLowerCase();
      const availableDenominations = amountsFor(b);

      return (
          brandName.includes(s) &&
          availableDenominations.length > 0 &&
          (activeTab === "All" || brandCategory === activeTab.toLowerCase())
      );
    });
    // amountsFor reads walletCards + brandDenominations, both listed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brands, search, activeTab, brandDenominations, walletCards]);

  // Only show skeletons on first load, not on background refreshes after a redeem.
  const isLoading =
      inventoryLoading ||
      (denominationsLoading && Object.keys(brandDenominations).length === 0);
  const hasActiveFilter = search.trim() !== "" || activeTab !== "All";

  const toggleDropdown = (brandId, triggerEl) => {
    if (openDropdownId === brandId) {
      setOpenDropdownId(null);
      setDropdownUp(false);
      return;
    }

    setDropdownUp(false);

    // Open upwards when there isn't enough room below the trigger.
    if (triggerEl) {
      const rect = triggerEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropdownUp(spaceBelow < 240 && rect.top > spaceBelow);
    }

    setOpenDropdownId(brandId);
  };

  const handleSelectValue = (brand, value) => {
    setSelectedBrand({
      ...brand,
      selectedValue: Number(value),
    });

    setSelectedBrandName(brand.inventoryVoucherName);
    setSelectedAmount(Number(value));
    setOpenDropdownId(null);
  };

  // the card a redeem is paid from (picked per brand + amount)
  const [redeemCard, setRedeemCard] = useState(null);

  const handleRedeem = (brand) => {
    if (selectedBrandName !== brand.inventoryVoucherName || !selectedAmount) {
      return;
    }

    // smallest balance that still covers the amount, so bigger cards stay free
    const payFrom = walletCards
        .filter((c) => cardAllowsBrand(c, brand) && Number(c.value || 0) >= selectedAmount)
        .sort((a, b) => Number(a.value) - Number(b.value))[0];
    if (!payFrom) return;
    setRedeemCard(payFrom);

    setSelectedBrand({
      ...brand,
      selectedValue: selectedAmount,
    });

    setRedeemPopupOpen(true);
  };

  // another card has a different balance and brands: start the pick again
  const resetSelection = () => {
    setSelectedBrand(null);
    setSelectedBrandName("");
    setSelectedAmount(null);
    setOpenDropdownId(null);
  };

  // used by the card wallet strip, hidden for now (see "YOUR CARDS")
  // const handleSelectCard = (code) => {
  //   resetSelection();
  //   onSelectCard?.(code);
  // };

  // Wait for App.jsx to persist the code-to-customer mapping.
  // The Add Code success popup must only appear after the backend confirms it.
  const handleAddCard = async (card) => {
    resetSelection();

    if (typeof onAddCard !== "function") {
      window.alert("Add Code is not available. Please sign in again.");
      return null;
    }

    try {
      const savedCard = await onAddCard(card);
      return savedCard || null;
    } catch (error) {
      console.error("Add code mapping failed:", error);
      window.alert(
          error?.message || "Could not link this code to your mobile number."
      );
      return null;
    }
  };

  // "+ Add card" in the navbar (beside the wallet)
  const [addCardOpen, setAddCardOpen] = useState(false);
  const canAddCard = !!phoneKey(phone);
  // the card just added → "Congratulations" popup with its brands
  const [addedCard, setAddedCard] = useState(null);

  // brands the new card can buy: allowed for it, with an amount it covers
  // (amounts not loaded yet → still listed)
  const brandsForCard = (card) =>
      (Array.isArray(allBrands) ? allBrands : [])
          .filter((b) => cardAllowsBrand(card, b))
          .filter((b) => {
            const amounts = brandDenominations[b.inventoryId];
            return !amounts || amounts.some((v) => v <= Number(card.value || 0));
          })
          .map((b) => ({
            name: b.inventoryVoucherName,
            logo: b.inventoryVoucherLogoUrl ? getFullUrl(b.inventoryVoucherLogoUrl, true) : "",
          }));

  const handleRedeemSuccess = async (voucherDetails) => {
    // Bubble the exact successful redemption response to App so History can
    // show this voucher immediately, without waiting for a second API read.
    if (voucherDetails && typeof voucherDetails === "object") {
      onVoucherRedeemed?.(voucherDetails);
    }

    await fetchInventory();
    await fetchLatestBalance();
    // the card that paid may not be the active one: refresh its balance too
    if (redeemCard?.code) {
      const res = await fetchCard(redeemCard.code);
      if (res.ok) onCardUpdate?.(res.card);
    }
    setRedeemCard(null);

    setRedeemPopupOpen(false);
    setSelectedBrand(null);
    setSelectedBrandName("");
    setSelectedAmount(null);
    setOpenDropdownId(null);
  };


  const clearFilters = () => {
    setSearch("");
  };

  return (
      <div className="cr-page">
        {/* ================= HEADER ================= */}
        <AppNavbar
            logoSrc={fullLogo}
            fallbackLogo={truvishLogo}
            title="Reward Store"
            subtitle="Pick a gift card you love"
            balance={
              cards.length
                  ? cards.reduce((sum, c) => sum + Number(c.value || 0), 0)
                  : Number(rewardValue || 0)
            }
            onCardClick={onCodeHistory}
            // manual "Add card" only for users verified with OTP (they have a phone);
            // WITHOUT_OTP visitors never see it
            onAddCard={canAddCard ? () => setAddCardOpen(true) : undefined}
        />

        {addCardOpen && canAddCard && (
            <AddCodeSheet
                cards={cards}
                phone={phone}
                onClose={() => setAddCardOpen(false)}
                onAdded={async (card) => {
                  const mappedCard = await handleAddCard(card);

                  // Keep the Add Code sheet open when mapping failed.
                  if (!mappedCard) return;

                  setAddCardOpen(false);
                  setAddedCard(mappedCard);
                }}
            />
        )}

        {addedCard && (
            <CardAddedPopup
                card={addedCard}
                brands={brandsForCard(addedCard)}
                onClose={() => setAddedCard(null)}
            />
        )}

        <main className="cr-content">
          {/* ================= BANNERS ================= */}
          {/* Same-size placeholder while the banners load, so nothing jumps */}
          {bannersLoading && (
              <section className="cr-banners" aria-hidden="true">
                <div className="cr-embla">
                  <div className="cr-embla__inner cr-embla__inner--loading" />
                </div>
              </section>
          )}

          {visibleBanners.length > 0 && (
              <section className="cr-banners">
                <div className="cr-embla" ref={emblaRef}>
                  <div className="cr-embla__container">
                    {visibleBanners.map((b) => (
                        <div className="cr-embla__slide" key={b.key}>
                          <div
                              className={`cr-embla__inner cr-embla__inner--fit ${
                                  bannerFills[b.src] ? "has-fill" : ""
                              }`}
                              style={{
                                "--banner-bg": `url("${b.src}")`,
                                "--banner-fill": bannerFills[b.src],
                              }}
                          >
                            <img
                                src={b.src}
                                alt={b.alt}
                                draggable="false"
                                // a missing file shouldn't leave an empty slide
                                onError={() =>
                                    setBrokenBanners((m) => ({ ...m, [b.src]: true }))
                                }
                            />
                          </div>
                        </div>
                    ))}
                  </div>
                </div>

                {visibleBanners.length > 1 && (
                    <div className="cr-embla__dots">
                      {visibleBanners.map((_, i) => (
                          <button
                              key={i}
                              type="button"
                              aria-label={`Go to banner ${i + 1}`}
                              className={`cr-embla__dot ${
                                  activeIndex === i ? "active" : ""
                              }`}
                              onClick={() => emblaApi && emblaApi.scrollTo(i)}
                          />
                      ))}
                    </div>
                )}
              </section>
          )}

          {/* ================= YOUR CARDS ================= */}
          {/* Hidden for now (wallet balance + card switcher + Add code).
            To bring it back, uncomment this, the CardWallet import and the
            card handlers above.
        <CardWallet
          cards={cards}
          activeCode={truvishCode}
          phone={phone}
          onSelect={handleSelectCard}
          onAdd={handleAddCard}
        />
        */}

          {/* ================= SEARCH ================= */}
          <div className="cr-filters">
            <div className="cr-filters__inner">
              <label className="cr-search">
                <FiSearch className="cr-search__icon" />
                <input
                    type="search"
                    placeholder="Search brands e.g. Amazon, Swiggy"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search brands"
                />
                {search && (
                    <button
                        type="button"
                        className="cr-search__clear"
                        onClick={() => setSearch("")}
                        aria-label="Clear search"
                    >
                      <FiX />
                    </button>
                )}
              </label>

            </div>
          </div>

          {/* ================= SECTION TITLE ================= */}
          <div className="cr-section-head">
            <h2>{activeTab === "All" ? "All Gift Cards" : activeTab}</h2>
            {!isLoading && (
                <span>
              {filteredBrands.length}{" "}
                  {filteredBrands.length === 1 ? "brand" : "brands"}
            </span>
            )}
          </div>

          {/* ================= GRID ================= */}
          <div className="cr-grid">
            {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                    <div className="cr-card cr-card--skeleton" key={i}>
                      <div className="cr-card__media cr-shimmer" />
                      <div className="cr-card__body">
                        <div className="cr-sk-line cr-shimmer" />
                        <div className="cr-sk-line short cr-shimmer" />
                        <div className="cr-sk-box cr-shimmer" />
                        <div className="cr-sk-box cr-shimmer" />
                      </div>
                    </div>
                ))
            ) : filteredBrands.length === 0 ? (
                <div className="cr-empty">
                  <div className="cr-empty__icon">
                    <FiGift />
                  </div>
                  <h3>
                    {hasActiveFilter
                        ? "No matching brands found"
                        : !truvishCode
                            ? "Add a reward code to start"
                            : "No brands available right now"}
                  </h3>
                  <p>
                    {hasActiveFilter
                        ? "Try a different name or category."
                        : !truvishCode
                            ? "Use “Add code” above to add your card and see its gift cards."
                            : `There are no gift cards available for your balance of ${formatINR(
                                walletCards.reduce((sum, c) => sum + Number(c.value || 0), 0)
                            )}.`}
                  </p>
                  {/* say why: the card's brands exist but cost more / are out of stock */}
                  {!hasActiveFilter && truvishCode && brands.length > 0 && (
                      <ul className="cr-empty__why">
                        {brands.slice(0, 4).map((b) => {
                          const amounts = brandDenominations[b.inventoryId] || [];
                          return (
                              <li key={b.inventoryId}>
                                <strong>{b.inventoryVoucherName}</strong>
                                <span>
                          {amounts.length ? `from ${formatINR(amounts[0])}` : "out of stock"}
                        </span>
                              </li>
                          );
                        })}
                      </ul>
                  )}
                  {hasActiveFilter && (
                      <button
                          type="button"
                          className="cr-empty__btn"
                          onClick={clearFilters}
                      >
                        Clear filters
                      </button>
                  )}
                </div>
            ) : (
                filteredBrands.map((b) => {
                  const logoUrl = getFullUrl(b.inventoryVoucherLogoUrl, true);
                  const showLogo =
                      b.inventoryVoucherLogoUrl && !brokenLogos[b.inventoryId];
                  const isDropdownOpen = openDropdownId === b.inventoryId;
                  const isCurrentSelected =
                      selectedBrandName === b.inventoryVoucherName;
                  const currentValue = isCurrentSelected ? selectedAmount : null;
                  const isValueSelected = !!currentValue;
                  const availableDenominations = amountsFor(b);
                  const minValue = availableDenominations[0];
                  const maxValue =
                      availableDenominations[availableDenominations.length - 1];

                  return (
                      <article
                          className={`cr-card ${isDropdownOpen ? "is-open" : ""} ${
                              isValueSelected ? "is-selected" : ""
                          }`}
                          key={b.inventoryId}
                      >
                        <div
                            className={`cr-card__media ${
                                showLogo ? "" : "cr-card__media--fallback"
                            }`}
                        >
                          <div className="cr-card__logo-tile">
                            {showLogo ? (
                                <img
                                    src={logoUrl}
                                    alt={b.inventoryVoucherName}
                                    className="cr-card__logo"
                                    loading="lazy"
                                    onError={() =>
                                        setBrokenLogos((prev) => ({
                                          ...prev,
                                          [b.inventoryId]: true,
                                        }))
                                    }
                                />
                            ) : (
                                <span className="cr-card__fallback">
                          {getInitials(b.inventoryVoucherName)}
                        </span>
                            )}
                          </div>

                          <span className="cr-card__shine" aria-hidden="true" />

                          <button
                              type="button"
                              className="cr-card__info"
                              onClick={() => setInfoBrand(b)}
                              aria-label={`Terms and details for ${b.inventoryVoucherName}`}
                              title="Terms & Conditions"
                          >
                            <FiInfo />
                          </button>

                        </div>

                        <div className="cr-card__body">
                          {b.inventoryVoucherCatogry && (
                              <span className="cr-card__tag">
                        {b.inventoryVoucherCatogry}
                      </span>
                          )}

                          <h3 className="cr-card__name" title={b.inventoryVoucherName}>
                            {b.inventoryVoucherName}
                          </h3>

                          <p className="cr-card__range">
                            Value:{" "}
                            {minValue === maxValue
                                ? formatINR(minValue)
                                : `${formatINR(minValue)} – ${formatINR(maxValue)}`}
                          </p>

                          <div
                              className={`cr-select ${isDropdownOpen ? "open" : ""} ${
                                  isValueSelected ? "has-value" : ""
                              } ${dropdownUp ? "up" : ""}`}
                              ref={(el) => {
                                dropdownRefs.current[b.inventoryId] = el;
                              }}
                          >
                            <button
                                type="button"
                                className="cr-select__trigger"
                                aria-haspopup="listbox"
                                aria-expanded={isDropdownOpen}
                                onClick={(e) =>
                                    toggleDropdown(b.inventoryId, e.currentTarget)
                                }
                            >
                        <span className="cr-select__value">
                          {currentValue ? (
                              formatINR(currentValue)
                          ) : (
                              <>
                                <span className="cr-long">Select amount</span>
                                <span className="cr-short">Amount</span>
                              </>
                          )}
                        </span>
                              <FiChevronDown className="cr-select__chevron" />
                            </button>

                            <div className="cr-select__menu" role="listbox">
                              {availableDenominations.map((val) => (
                                  <button
                                      type="button"
                                      key={val}
                                      role="option"
                                      aria-selected={currentValue === val}
                                      className={`cr-select__option ${
                                          currentValue === val ? "active" : ""
                                      }`}
                                      onClick={() => handleSelectValue(b, val)}
                                  >
                                    <span>{formatINR(val)}</span>
                                    {currentValue === val && <FiCheck />}
                                  </button>
                              ))}
                            </div>
                          </div>

                          <button
                              className="cr-card__btn"
                              onClick={() => handleRedeem(b)}
                              disabled={!isValueSelected}
                              type="button"
                          >
                            {isValueSelected
                                ? `Redeem ${formatINR(currentValue)}`
                                : "Redeem"}
                          </button>
                        </div>
                      </article>
                  );
                })
            )}
          </div>
        </main>

        <SupportFab email={SUPPORT_EMAIL} phone={SUPPORT_PHONE} />

        <BrandInfoSheet
            brand={infoBrand}
            logoUrl={infoBrand ? getFullUrl(infoBrand.inventoryVoucherLogoUrl, true) : ""}
            onClose={() => setInfoBrand(null)}
        />

        <RedeemPopup
            brand={redeemPopupOpen ? selectedBrand : null}
            onClose={() => setRedeemPopupOpen(false)}
            truvishCode={redeemCard?.code || truvishCode}
            phone={phone}
            redemptionMode={redeemCard?.redemptionMode || redemptionMode}
            customerToken={customerToken}
            onRedeemSuccess={handleRedeemSuccess}
        />
      </div>
  );
};

export default ChooseReward;

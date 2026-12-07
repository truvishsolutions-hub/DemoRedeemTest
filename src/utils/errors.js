const NETWORK_MESSAGE = "No internet connection";

/** Short message only: network problem → NETWORK_MESSAGE, anything else → fallback. */
export const getShortError = (error, fallback) => {
  const msg = String(error?.message || "");
  const isNetwork =
    !error?.response && (!msg || /network error|failed to fetch/i.test(msg));
  return isNetwork ? NETWORK_MESSAGE : fallback;
};

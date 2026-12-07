// Central API base URL. Configure it in the root .env file.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// Where this POS is served: the domain root ("/") or a sub-path such as
// "/kemang/" when several POS share one domain (VITE_BASE_PATH at build time).
export const APP_BASE_PATH = import.meta.env.BASE_URL || "/";

// React Router wants the sub-path without its trailing slash ("/kemang").
export const ROUTER_BASENAME = APP_BASE_PATH.replace(/\/+$/, "") || "/";

// Absolute URL of the app's public folder, for files another app must fetch
// (the receipt logo Thermer downloads): https://demo.example/kemang/
export const getAppBaseUrl = () => new URL(APP_BASE_PATH, window.location.origin).href;

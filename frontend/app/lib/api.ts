// ponytail: backend and frontend always run on the same machine, so the
// hostname the browser used to load the page is also the backend's LAN IP.
// In server components `window` doesn't exist, but the Next.js server and
// FastAPI process share localhost regardless of which device is browsing.
export const API_BASE =
  typeof window !== "undefined"
    ? `http://${window.location.hostname}:8000`
    : "http://localhost:8000";

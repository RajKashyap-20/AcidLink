const AUTH_COOKIE = "acadlink_token";
const LEGACY_AUTH_COOKIE = "peersolve_token";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function secureCookieSuffix() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1"
    ? "; Secure"
    : "";
}

export function createAuthCookie(token) {
  return `${AUTH_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secureCookieSuffix()}`;
}

export function clearAuthCookie() {
  return [
    `${AUTH_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureCookieSuffix()}`,
    `${LEGACY_AUTH_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureCookieSuffix()}`,
  ];
}

const MIN_SECRET_BYTES = 32;
const isPlaceholder = (value) => /^(change[-_ ]?me|replace[-_ ]?me|your[-_ ]|example)/i.test(value.trim());

function requireSecret(name) {
  const value = process.env[name];
  if (!value || Buffer.byteLength(value, "utf8") < MIN_SECRET_BYTES || isPlaceholder(value)) {
    throw new Error(`${name} must be configured with at least 32 bytes of non-placeholder secret material.`);
  }
  return value;
}

export function validateRuntimeConfig() {
  const jwtSecret = requireSecret("JWT_SECRET");
  const otpSecret = requireSecret("OTP_SECRET");
  if (jwtSecret === otpSecret) throw new Error("JWT_SECRET and OTP_SECRET must be different values.");

  const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  let parsedOrigin;
  try { parsedOrigin = new URL(clientOrigin); }
  catch { throw new Error("CLIENT_ORIGIN must be a valid origin URL."); }
  if (parsedOrigin.origin !== clientOrigin || parsedOrigin.username || parsedOrigin.password) {
    throw new Error("CLIENT_ORIGIN must contain only the client origin, without a path or credentials.");
  }
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(parsedOrigin.hostname);
  if (process.env.NODE_ENV === "production" && parsedOrigin.protocol !== "https:" && !isLocal) {
    throw new Error("CLIENT_ORIGIN must use HTTPS in production.");
  }

  if (process.env.GOOGLE_TOKEN_ENCRYPTION_KEY) {
    const key = Buffer.from(process.env.GOOGLE_TOKEN_ENCRYPTION_KEY, "base64");
    if (key.length !== 32) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  } else if (process.env.GOOGLE_CALENDAR_ENABLED === "true") {
    throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY is required when Google Calendar is enabled.");
  }
}

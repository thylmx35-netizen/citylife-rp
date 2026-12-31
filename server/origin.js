export function normalizeOrigin(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(normalized).origin.toLowerCase();
  } catch {
    return '';
  }
}

export function isOriginAllowed(origin, allowedOrigins) {
  const normalized = normalizeOrigin(origin);
  return Boolean(normalized && Array.isArray(allowedOrigins) && allowedOrigins.includes(normalized));
}

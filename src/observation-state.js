/** Classify a provider observation separately from the network connection.
 * Providers supply the time their data was issued and when its validity ends.
 */
export function observationState({issuedAt, validUntil, online = true, now = Date.now()}) {
  if (!Number.isFinite(issuedAt) || !Number.isFinite(validUntil) ||
      issuedAt <= 0 || issuedAt > now || validUntil <= issuedAt)
    return {freshness:"unavailable", online};
  return {freshness:now >= validUntil ? "stale" : "current", online};
}
export function exchangeState(issuedAt, options = {}) {
  return observationState({...options, issuedAt, validUntil:issuedAt + 48 * 3600000});
}

/** Credential endpoints: stricter per-IP limit than the global default. */
export const CREDENTIAL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

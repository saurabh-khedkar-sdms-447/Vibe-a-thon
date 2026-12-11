const MOBILE_PATTERN = /^[6-9]\d{9}$/;
const COUNTRY_PREFIX = /^(?:\+91|91)(?=\d{10}$)/;

/** Canonical form is the 10-digit number: separators and a +91 / 91 prefix are dropped. */
export function normalizePhone(value: string): string {
  return value.replace(/[\s-]/g, "").replace(COUNTRY_PREFIX, "");
}

export function isValidPhone(value: string): boolean {
  return MOBILE_PATTERN.test(normalizePhone(value));
}

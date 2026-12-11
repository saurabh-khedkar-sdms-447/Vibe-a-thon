const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createReference(existing: Iterable<string>): string {
  const used = new Set(existing);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = "TF-";
    for (let i = 0; i < 4; i += 1) {
      code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
    if (!used.has(code)) {
      return code;
    }
  }
  return `TF-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

// The key itself is not in this repository. It is 128 random bits, so its hash gives nothing away.
const OWNER = "d66090275880f19f9fc45932797e0c8aee443ce7459a53edf93ad7deb07cddaa";
export async function isOwner(key: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") === OWNER;
}

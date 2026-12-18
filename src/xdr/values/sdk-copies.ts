/**
 * Every copy of the SDK in one runtime reads and writes this entry, including
 * copies of later versions, so keep its shape stable.
 */
export const SDK_COPIES_KEY = Symbol.for("stellar.sdk.copies");

interface SdkCopies {
  versions: string[];
  warned: boolean;
}

function isSdkCopies(value: unknown): value is SdkCopies {
  if (typeof value !== "object" || value === null) return false;
  const versions: unknown = Reflect.get(value, "versions");
  return (
    Array.isArray(versions) &&
    versions.length > 0 &&
    versions.every((v) => typeof v === "string") &&
    typeof Reflect.get(value, "warned") === "boolean"
  );
}

/**
 * Reads the literal `process.env.NODE_ENV` so that bundlers can replace it.
 * The read throws where `process` does not exist, such as a plain browser.
 * Deno shows a permission prompt for the read, so it is skipped there.
 */
export function readNodeEnv(): string | undefined {
  if (Reflect.has(globalThis, "Deno")) return undefined;
  try {
    return process.env.NODE_ENV;
  } catch {
    return undefined;
  }
}

/**
 * Registers this copy of the SDK. It warns once when a copy of another version
 * is already registered, because class identity and `instanceof` fail across
 * copies. Runs only when `nodeEnv` is "development" or "test", and never
 * throws.
 */
export function registerSdkCopy(
  version: string,
  nodeEnv: string | undefined,
): void {
  if (nodeEnv !== "development" && nodeEnv !== "test") return;

  // This runs on import and is only a diagnostic, so a frozen or hostile entry
  // must not stop the SDK from loading.
  try {
    if (!Reflect.has(globalThis, SDK_COPIES_KEY)) {
      const copies: SdkCopies = { versions: [version], warned: false };
      Reflect.set(globalThis, SDK_COPIES_KEY, copies);
      return;
    }

    const copies: unknown = Reflect.get(globalThis, SDK_COPIES_KEY);
    if (!isSdkCopies(copies)) return;

    // Test runners and dev servers can evaluate this module again, which
    // registers the same version. Only another version proves another copy.
    if (copies.versions.includes(version)) return;

    copies.versions.push(version);
    if (copies.warned) return;
    copies.warned = true;

    console.warn(
      `[stellar-sdk] Two versions of @stellar/stellar-sdk are loaded ` +
        `(${copies.versions.join(" and ")}). instanceof checks and XDR class ` +
        `identity fail across them. A dependency probably bundles its own ` +
        `copy. Run: npm ls @stellar/stellar-sdk`,
    );
  } catch {
    // Ignored on purpose: see above.
  }
}

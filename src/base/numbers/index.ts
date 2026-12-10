import { ScVal } from "../../xdr/index.js";
import { XdrLargeInt, assertInRange, type ScIntType } from "./xdr_large_int.js";

// Re-export the new-layer DX wide-int wrappers under their familiar names.
// These replace the legacy `LargeInt`-based classes that used to live here.
export { Uint128, Int128, Uint256, Int256 } from "../../xdr/index.js";
export { ScInt } from "./sc_int.js";
export { XdrLargeInt };
export type { ScIntType };

/**
 * Transforms an opaque {@link xdr.ScVal} into a native bigint, if possible.
 *
 * @deprecated Use `scValToNative()`, which returns a bigint for 64-bit and
 * wider integers, or read `scv.value` (call `.toBigInt()` on 128- and 256-bit
 * parts). Will be removed no earlier than v19.0.0.
 *
 * @param scv - the XDR smart contract value to convert
 *
 * @throws a `TypeError` if the `scv` input value doesn't represent an integer,
 *   or a `RangeError` if its value is out of range or a limb of its parts is
 *   wider than 64 bits
 */
export function scValToBigInt(scv: ScVal): bigint {
  const switchName = scv.type;
  const scIntType = XdrLargeInt.getType(switchName);
  const value = "value" in scv ? scv.value : null;

  if (value === null) {
    throw TypeError(`unexpected null value for ${switchName}`);
  }

  switch (switchName) {
    case "scvU32":
    case "scvI32": {
      const v = BigInt(value as number);
      assertInRange(v, switchName, 32, switchName === "scvI32");
      return v;
    }

    case "scvU64":
    case "scvI64":
    case "scvTimepoint":
    case "scvDuration":
      if (scIntType === undefined) {
        throw TypeError(`invalid integer type for ${switchName}`);
      }
      return new XdrLargeInt(scIntType, value as bigint).toBigInt();

    case "scvU128":
    case "scvI128": {
      if (scIntType === undefined) {
        throw TypeError(`invalid integer type for ${switchName}`);
      }
      const parts = value as { hi: bigint; lo: bigint };
      // XdrLargeInt arrays are little-endian (parts[0] = least significant).
      // It rejects a limb wider than 64 bits and accepts either two's-
      // complement form of one that fits.
      return new XdrLargeInt(scIntType, [parts.lo, parts.hi]).toBigInt();
    }

    case "scvU256":
    case "scvI256": {
      if (scIntType === undefined) {
        throw TypeError(`invalid integer type for ${switchName}`);
      }
      const parts = value as {
        hiHi: bigint;
        hiLo: bigint;
        loHi: bigint;
        loLo: bigint;
      };
      // Little-endian: loLo (least significant) first, hiHi (most significant) last.
      return new XdrLargeInt(scIntType, [
        parts.loLo,
        parts.loHi,
        parts.hiLo,
        parts.hiHi,
      ]).toBigInt();
    }

    default:
      throw TypeError(`expected integer type, got ${switchName}`);
  }
}

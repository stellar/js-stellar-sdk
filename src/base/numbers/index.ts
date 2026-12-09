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
 * If you then want to use this in the abstractions provided by this module,
 * you can pass it to the constructor of {@link XdrLargeInt}.
 *
 * @example
 * ```ts
 * let scv = contract.call("add", x, y); // assume it returns an xdr.ScVal
 * let bigi = scValToBigInt(scv);
 *
 * new ScInt(bigi);               // if you don't care about types, and
 * new XdrLargeInt('i128', bigi); // if you do
 * ```
 *
 * @param scv - the XDR smart contract value to convert
 *
 * @throws a `TypeError` if the `scv` input value doesn't represent an integer,
 *   or a `RangeError` if its value, or a limb of its parts, is out of range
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
      // XdrLargeInt does not check each slice, so check the limbs here.
      const hi = BigInt(parts.hi);
      const lo = BigInt(parts.lo);
      assertInRange(hi, `${switchName}.hi`, 64, switchName === "scvI128");
      assertInRange(lo, `${switchName}.lo`, 64, false);
      // XdrLargeInt arrays are little-endian (parts[0] = least significant).
      return new XdrLargeInt(scIntType, [lo, hi]).toBigInt();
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
      // XdrLargeInt does not check each slice, so check the limbs here.
      const hiHi = BigInt(parts.hiHi);
      const hiLo = BigInt(parts.hiLo);
      const loHi = BigInt(parts.loHi);
      const loLo = BigInt(parts.loLo);
      assertInRange(hiHi, `${switchName}.hiHi`, 64, switchName === "scvI256");
      assertInRange(hiLo, `${switchName}.hiLo`, 64, false);
      assertInRange(loHi, `${switchName}.loHi`, 64, false);
      assertInRange(loLo, `${switchName}.loLo`, 64, false);
      // Little-endian: loLo (least significant) first, hiHi (most significant) last.
      return new XdrLargeInt(scIntType, [loLo, loHi, hiLo, hiHi]).toBigInt();
    }

    default:
      throw TypeError(`expected integer type, got ${switchName}`);
  }
}

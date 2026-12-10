// Pure helpers for the SDK's integer value layer: range validation plus
// converting between a single `bigint` and the {hi, lo} / {hiHi, hiLo, loHi,
// loLo} wire shapes used by 128/256-bit int XDR types.
//
// Lives in its own file (separate from `bigint-value.ts`) so the JSON walker
// can use these helpers without pulling in `XdrValue` — and therefore without
// creating a circular import through `xdr-value.ts` → `to-json.ts`. It also
// keeps the construction/JSON-decode/shim range checks SDK-local: they must
// not depend on `core/`'s internal `assert*Range` helpers, which belong to the
// to-be-extracted js-xdr runtime and won't be part of its public surface.

import { XdrError } from "@stellar/js-xdr";

const MASK_64 = (1n << 64n) - 1n;

// log10(2): decimal digits per bit, so a `bits`-wide integer has at most
// `ceil(bits * LOG10_OF_2)` decimal digits.
const LOG10_OF_2 = 0.30103;

// Slack on the digit budget: one character for an optional leading `-` sign,
// plus one digit of rounding headroom.
const DIGIT_BUDGET_SLACK = 2;

const MASK_HI_SIGNED_128 = 1n << 127n;
const MASK_HI_SIGNED_256 = 1n << 255n;

/**
 * Inclusive `[min, max]` for a two's-complement integer of the given width.
 * Single source of truth for 32/64/128/256-bit signed and unsigned bounds,
 * shared by the wide-int constructors, the JSON decoders, and the legacy
 * `Int64`/`Uint64` shims.
 */
export function intRange(
  signed: boolean,
  bits: number,
): readonly [bigint, bigint] {
  const width = BigInt(bits);
  if (signed) {
    const limit = 1n << (width - 1n);
    return [-limit, limit - 1n];
  }
  return [0n, (1n << width) - 1n];
}

/** True if `value` fits a `bits`-wide signed/unsigned integer. */
export function bigIntFits(
  value: bigint,
  signed: boolean,
  bits: number,
): boolean {
  // Wrapping to `bits` leaves `value` unchanged only when it fits, so no
  // bounds are built.
  const wrapped = signed
    ? BigInt.asIntN(bits, value)
    : BigInt.asUintN(bits, value);
  return wrapped === value;
}

// Widest value an error message prints in full.
const MAX_MESSAGE_BITS = 512;

/**
 * `value` as text for an error message. Printing a huge bigint in decimal is
 * slow, so one wider than 512 bits is described, not printed.
 */
export function describeBigInt(value: bigint): string {
  return bigIntFits(value, true, MAX_MESSAGE_BITS)
    ? value.toString()
    : `<bigint wider than ${MAX_MESSAGE_BITS} bits>`;
}

/**
 * Validate that `value` (coerced with `BigInt()`) fits a `bits`-wide
 * signed/unsigned integer, throwing a consistent `XdrError` otherwise. This is
 * the shared range check for the construction / JSON-decode entry points: the
 * wide-int `BigIntValue` constructor, the `*Parts` JSON decoders, and the
 * `Int64`/`Uint64` compatibility shims. (Encode-time validation keyed by wire
 * path uses `assertBigIntRange` in `core/helpers.ts`.)
 */
export function assertBigIntFits(
  value: bigint,
  signed: boolean,
  bits: number,
  name: string,
): void {
  // JS callers can pass a number or a numeric string, which `!==` below would
  // never match against a bigint, so coerce first.
  const v = BigInt(value);
  if (!bigIntFits(v, signed, bits)) {
    const [min, max] = intRange(signed, bits);
    throw new XdrError(
      `${name}: value ${describeBigInt(v)} out of range [${min}, ${max}]`,
    );
  }
}

/**
 * Returns `value` after checking it is a bigint that fits a `bits`-wide
 * integer. The generated `*Parts` classes call this from `fromBigInt()`, and
 * through `check128Parts` / `check256Parts` from `toBigInt()`.
 */
export function checkBigInt(
  value: bigint,
  signed: boolean,
  bits: number,
  name: string,
): bigint {
  if (typeof value !== "bigint") {
    throw new TypeError(`${name}: expected a bigint, got ${typeof value}`);
  }
  assertBigIntFits(value, signed, bits, name);
  return value;
}

const LIMBS_128 = ["hi", "lo"] as const;
const LIMBS_256 = ["hiHi", "hiLo", "loHi", "loLo"] as const;

/**
 * Returns `value` after checking it looks like a `bits`-wide parts struct: it
 * has `toXdrObject` and every limb field. This is a shape check, not
 * `instanceof`, so parts from another copy of the SDK (ESM and CJS builds both
 * loaded, or two installs) still work.
 */
export function checkPartsLike<T>(value: T, name: string, bits: 128 | 256): T {
  if (typeof value !== "object" || value === null) {
    throw new TypeError(
      `${name}: expected a bigint or ${name}, got ${value === null ? "null" : typeof value}`,
    );
  }
  const limbs = bits === 128 ? LIMBS_128 : LIMBS_256;
  const fields = value as Record<string, unknown>;
  const missing = limbs.filter((limb) => fields[limb] === undefined);
  if (missing.length > 0) {
    throw new TypeError(
      `${name}: expected a bigint or ${name}, got an object without ${missing.join(", ")}`,
    );
  }
  if (typeof fields.toXdrObject !== "function") {
    throw new TypeError(
      `${name}: expected a bigint or ${name}, got a plain object; ` +
        `wrap it with new ${name}({ ${limbs.join(", ")} })`,
    );
  }
  return value;
}

/**
 * Returns `parts` after checking each limb is a bigint in range: the top limb
 * (`hi`) is int64 when `signed`, else uint64, and `lo` is always uint64.
 */
export function check128Parts<T extends Int128Parts>(
  parts: T,
  signed: boolean,
  name: string,
): T {
  checkBigInt(parts.hi, signed, 64, `${name}.hi`);
  checkBigInt(parts.lo, false, 64, `${name}.lo`);
  return parts;
}

/**
 * Returns `parts` after checking each limb is a bigint in range: the top limb
 * (`hiHi`) is int64 when `signed`, else uint64, and the rest are uint64.
 */
export function check256Parts<T extends Int256Parts>(
  parts: T,
  signed: boolean,
  name: string,
): T {
  checkBigInt(parts.hiHi, signed, 64, `${name}.hiHi`);
  checkBigInt(parts.hiLo, false, 64, `${name}.hiLo`);
  checkBigInt(parts.loHi, false, 64, `${name}.loHi`);
  checkBigInt(parts.loLo, false, 64, `${name}.loLo`);
  return parts;
}

/**
 * Reject decimal strings whose length alone rules out fitting a `bits`-wide
 * integer, BEFORE the string reaches `BigInt(...)`. Parsing an
 * attacker-supplied multi-megabyte string costs work per input byte and
 * produces a value that `assertBigIntFits` is then certain to reject; checking
 * the length first makes that rejection O(1) and keeps the huge value out of
 * the range error message.
 *
 * Budget formula: a `bits`-wide integer has at most
 * `ceil(bits * LOG10_OF_2)` decimal digits — e.g. 20 digits for a 64-bit
 * value. `DIGIT_BUDGET_SLACK` adds room for an optional leading `-` sign plus
 * a digit of rounding headroom, giving 22 for 64 bits. Any longer string
 * cannot possibly denote an in-range value, so no legitimate input is
 * affected. It does, however, reject padding that `BigInt()` itself would
 * tolerate (long runs of leading zeros, `+`, surrounding whitespace) once the
 * string exceeds the budget — intentional, since SEP-51 integer fields carry
 * canonical decimal strings.
 */
export function assertDecimalDigitBudget(
  s: string,
  bits: number,
  name: string,
): void {
  const maxDigits = Math.ceil(bits * LOG10_OF_2) + DIGIT_BUDGET_SLACK;
  if (s.length > maxDigits) {
    throw new XdrError(
      `${name}: decimal string length ${s.length} exceeds the ` +
        `${maxDigits}-character budget for a ${bits}-bit integer`,
    );
  }
}

/** An optionally-signed run of decimal digits, and nothing else. */
const DECIMAL_INTEGER = /^[+-]?[0-9]+$/;

/**
 * Reject strings that `BigInt(...)` would accept but that do not denote a
 * decimal integer, BEFORE they reach it.
 *
 * `BigInt` inherits the numeric-literal grammar, so it silently accepts `""`
 * and `" "` as 0, and reads `"0x10"` as 16 — none of which are SEP-51 integer
 * values. Each one decodes without complaint and re-serializes as a different
 * string than it came in as, which is a value change rather than a parse error.
 * `assertDecimalDigitBudget` does not catch these: it only bounds length.
 *
 * The accepted grammar matches the reference implementation
 * (`@stellar/stellar-xdr-json`, which parses these fields with Rust's
 * `from_str`), verified case by case: `"+7"`, `"01"`, `"0007"` and `"-0"` are
 * accepted there and so are accepted here, even though they are not canonical
 * and normalize on the way back out; `""`, `" "`, `"0x10"`, `"1e3"`, `" 7"` and
 * `"7 "` are rejected there and are rejected here.
 */
export function assertDecimalString(s: string, name: string): void {
  if (!DECIMAL_INTEGER.test(s)) {
    throw new XdrError(`${name}: "${s}" is not a decimal integer string`);
  }
}

/**
 * Number-valued counterpart of `assertBigIntFits` for the 32-bit `Int32`/
 * `Uint32` shims: validate that `value` is an integer within a `bits`-wide
 * signed/unsigned range, throwing a consistent `XdrError` otherwise.
 */
export function assertIntFits(
  value: number,
  signed: boolean,
  bits: number,
  name: string,
): void {
  if (!Number.isInteger(value)) {
    throw new XdrError(`${name}: value ${value} is not an integer`);
  }
  const max = signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
  const min = signed ? -(2 ** (bits - 1)) : 0;
  if (value < min || value > max) {
    throw new XdrError(`${name}: value ${value} out of range [${min}, ${max}]`);
  }
}

export interface Int128Parts {
  readonly hi: bigint;
  readonly lo: bigint;
}

export interface Int256Parts {
  readonly hiHi: bigint;
  readonly hiLo: bigint;
  readonly loHi: bigint;
  readonly loLo: bigint;
}

export function bigIntTo128Parts(value: bigint, signed: boolean): Int128Parts {
  const top = value >> 64n;
  return {
    hi: signed ? BigInt.asIntN(64, top) : BigInt.asUintN(64, top),
    lo: BigInt.asUintN(64, value),
  };
}

export function partsTo128BigInt(parts: Int128Parts, signed: boolean): bigint {
  const hi = signed ? to64Bits(parts.hi) : parts.hi;
  const combined = (hi << 64n) | (parts.lo & MASK_64);
  return signed && combined >= MASK_HI_SIGNED_128
    ? combined - MASK_HI_SIGNED_128 * 2n
    : combined;
}

export function bigIntTo256Parts(value: bigint, signed: boolean): Int256Parts {
  const top = value >> 192n;
  return {
    hiHi: signed ? BigInt.asIntN(64, top) : BigInt.asUintN(64, top),
    hiLo: BigInt.asUintN(64, value >> 128n),
    loHi: BigInt.asUintN(64, value >> 64n),
    loLo: BigInt.asUintN(64, value),
  };
}

export function partsTo256BigInt(parts: Int256Parts, signed: boolean): bigint {
  const hiHi = signed ? to64Bits(parts.hiHi) : parts.hiHi;
  const combined =
    (hiHi << 192n) |
    ((parts.hiLo & MASK_64) << 128n) |
    ((parts.loHi & MASK_64) << 64n) |
    (parts.loLo & MASK_64);
  return signed && combined >= MASK_HI_SIGNED_256
    ? combined - MASK_HI_SIGNED_256 * 2n
    : combined;
}

function to64Bits(value: bigint): bigint {
  return value < 0n ? value + (1n << 64n) : value;
}

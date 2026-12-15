---
title: Core / XDR
description: XDR encoding utilities and hashing helpers used by the SDK internally and re-exported for callers.
---

# Core / XDR

## hash

Computes the SHA-256 hash of the given data.

```ts
hash(data: string | Uint8Array<ArrayBufferLike>): Uint8Array
```

**Parameters**

- **`data`** — `string | Uint8Array<ArrayBufferLike>` (required) — the data to hash

**Source:** [src/base/hashing.ts:9](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/hashing.ts#L9)

## xdr.decodeArray

Decode a single length-prefixed XDR variable-length array (`T values<>`)
into a list of values — the inverse of [`encodeArray`](#xdrencodearray). Throws
`XdrError` on a short buffer, trailing bytes, or a count that doesn't match
the payload. For a buffer of values concatenated with no length prefix, use
[`decodeStream`](#xdrdecodestream).

```ts
decodeArray<Wire, Instance extends XdrValue>(type: XdrValueConstructor<Wire, Instance>, input: Uint8Array, options?: XdrArrayOptions): Instance[]
```

**Parameters**

- **`type`** — `XdrValueConstructor<Wire, Instance>` (required)
- **`input`** — `Uint8Array` (required)
- **`options`** — `XdrArrayOptions` (optional)

**Throws**

- a `TypeError` when `type` carries no static schema, or no static
`fromXdrObject` to build values with

**Source:** [src/xdr/values/xdr-value.ts:355](https://github.com/stellar/js-stellar-sdk/blob/main/src/xdr/values/xdr-value.ts#L355)

## xdr.decodeBytes

Decode a `"hex"`, `"base64"` or `"base64url"` string into bytes; a
`Uint8Array` input passes through unchanged. For `"hex"` and `"base64"` it
reads input the same way as `fromXdr(input, format)`; `"base64url"` is for
this helper only. Use it to parse encoded byte strings without a helper
library.

```ts
decodeBytes("deadbeef", "hex");  // Uint8Array [0xde, 0xad, 0xbe, 0xef]
decodeBytes("3q2+7w==", "base64");
```

Decoding is strict: malformed input throws instead of being silently
truncated the way `Buffer.from(str, "hex")` was.

`"base64"` and `"base64url"` share one decoder, which accepts both
alphabets (`+` / `/` and `-` / `_`) and optional `=` padding, as
`Buffer.from(str, "base64")` did. It also ignores whitespace and does not
check the unused bits of the last character, so different strings can
decode to the same bytes. To check an encoded value, such as a WebAuthn
challenge, encode the expected bytes and compare the strings.

```ts
decodeBytes(input: string | Uint8Array<ArrayBufferLike>, format: "hex" | "base64" | "raw" | "base64url" | undefined): Uint8Array
```

**Parameters**

- **`input`** — `string | Uint8Array<ArrayBufferLike>` (required) — the bytes or encoded string to decode
- **`format`** — `"hex" | "base64" | "raw" | "base64url" | undefined` (required) — required when `input` is a string; ignored for `Uint8Array`

**Throws**

- an `XdrError` when `input` is not valid `format`, when a string
  arrives without a format, or when the format is unknown; a `TypeError`
  when `input` is neither a string nor a `Uint8Array`

**See also**

- [`encodeBytes`](#xdrencodebytes) for the reverse direction

**Source:** [src/xdr/values/xdr-value.ts:594](https://github.com/stellar/js-stellar-sdk/blob/main/src/xdr/values/xdr-value.ts#L594)

## xdr.decodeStream

Decode a buffer containing several XDR values of one type, concatenated
back-to-back (e.g. a contract spec's `ScSpecEntry` stream). Throws
`XdrError` if the buffer ends mid-value.

```ts
decodeStream<Wire, Instance extends XdrValue>(type: XdrValueConstructor<Wire, Instance>, input: Uint8Array): Instance[]
```

**Parameters**

- **`type`** — `XdrValueConstructor<Wire, Instance>` (required)
- **`input`** — `Uint8Array` (required)

**Throws**

- a `TypeError` when `type` carries no static schema, or no static
`fromXdrObject` to build values with

**Source:** [src/xdr/values/xdr-value.ts:259](https://github.com/stellar/js-stellar-sdk/blob/main/src/xdr/values/xdr-value.ts#L259)

## xdr.encodeArray

Encode a list of XDR values as a single length-prefixed XDR variable-length
array (`T values<>` — a 4-byte count followed by the elements). This is the
wire format of the removed array typedef classes (`LedgerEntryChanges`,
`SorobanAuthorizationEntries`, …); use it where a protocol expects the whole
list as one blob, such as Horizon's `fee_meta_xdr`. For lists exchanged as
one string per element, encode each element with `value.toXdr(format)`
instead.

```ts
encodeArray<Wire, Instance extends XdrValue>(type: XdrValueConstructor<Wire, Instance>, values: readonly Instance[], options?: XdrArrayOptions): Uint8Array
```

**Parameters**

- **`type`** — `XdrValueConstructor<Wire, Instance>` (required)
- **`values`** — `readonly Instance[]` (required)
- **`options`** — `XdrArrayOptions` (optional)

**Throws**

- a `TypeError` when `type` carries no static schema

**Source:** [src/xdr/values/xdr-value.ts:312](https://github.com/stellar/js-stellar-sdk/blob/main/src/xdr/values/xdr-value.ts#L312)

## xdr.encodeBytes

Encode raw bytes into the requested format: the bytes themselves
for `"raw"`, or a `"hex"` / `"base64"` string. `"base64url"` gives the
URL-safe alphabet (`-` / `_`) with no `=` padding, the form a WebAuthn
`clientDataJSON` challenge takes. For `"raw"`, `"hex"` and `"base64"` it
gives the same output as `toXdr(format)`; `"base64url"` is for this helper
only. Use it to format any `Uint8Array` the SDK hands back (hashes,
signatures, raw keys) without a helper library.

```ts
encodeBytes(new Uint8Array([0xde, 0xad, 0xbe, 0xef]), "hex");    // "deadbeef"
encodeBytes(new Uint8Array([0xde, 0xad, 0xbe, 0xef]), "base64"); // "3q2+7w=="
encodeBytes(new Uint8Array([0xfb, 0xff, 0xbf, 0x01]), "base64url"); // "-_-_AQ"
```

```ts
encodeBytes(bytes: Uint8Array, format: "raw"): Uint8Array
```

**Parameters**

- **`bytes`** — `Uint8Array` (required) — the bytes to encode
- **`format`** — `"raw"` (required) — `"raw"` returns `bytes` unchanged; `"hex"`, `"base64"` and
    `"base64url"` return a string

**Throws**

- an `XdrError` on an unknown format

**See also**

- [`decodeBytes`](#xdrdecodebytes) for the reverse direction

**Source:** [src/xdr/values/xdr-value.ts:548](https://github.com/stellar/js-stellar-sdk/blob/main/src/xdr/values/xdr-value.ts#L548)

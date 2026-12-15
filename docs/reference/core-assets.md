---
title: Core / Assets
description: Asset and liquidity-pool primitives — native, alphanumeric, claimable balances, and pool IDs.
---

# Core / Assets

## Asset

Asset class represents an asset, either the native asset (`XLM`)
or an asset code / issuer account ID pair.

An asset describes an asset code and issuer pair. In the case of the native
asset XLM, the issuer will be undefined.

```ts
class Asset {
  constructor(code: string, issuer?: string);
  static compare(assetA: Asset, assetB: Asset): -1 | 0 | 1;
  static fromOperation(assetXdr: Asset): Asset;
  static native(): Asset;
  readonly code: string;
  readonly issuer: string | undefined;
  contractId(networkPassphrase: string): string;
  equals(asset: Asset): boolean;
  getAssetType(): AssetType;
  getCode(): string;
  getIssuer(): string | undefined;
  getRawAssetType(): AssetType;
  isNative(): boolean;
  toChangeTrustXdrObject(): ChangeTrustAsset;
  toChangeTrustXDRObject(): ChangeTrustAsset;
  toString(): string;
  toTrustLineXdrObject(): TrustLineAsset;
  toTrustLineXDRObject(): TrustLineAsset;
  toXdrObject(): Asset;
  toXDRObject(): Asset;
}
```

**Source:** [src/base/asset.ts:63](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L63)

### `new Asset(code, issuer)`

```ts
constructor(code: string, issuer?: string);
```

**Parameters**

- **`code`** — `string` (required) — The asset code.
- **`issuer`** — `string` (optional) — The account ID of the issuer.

**Source:** [src/base/asset.ts:79](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L79)

### `Asset.compare(assetA, assetB)`

Compares two assets according to the criteria:

 1. First compare the type (`native < alphanum4 < alphanum12`).
 2. If the types are equal, compare the assets codes.
 3. If the asset codes are equal, compare the issuers.

```ts
static compare(assetA: Asset, assetB: Asset): -1 | 0 | 1;
```

**Parameters**

- **`assetA`** — `Asset` (required) — the first asset
- **`assetB`** — `Asset` (required) — the second asset

**Source:** [src/base/asset.ts:358](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L358)

### `Asset.fromOperation(assetXdr)`

Returns an asset object from its XDR object representation.

```ts
static fromOperation(assetXdr: Asset): Asset;
```

**Parameters**

- **`assetXdr`** — `Asset` (required) — The asset xdr object.

**Source:** [src/base/asset.ts:127](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L127)

### `Asset.native()`

Returns an asset object for the native asset.

```ts
static native(): Asset;
```

**Source:** [src/base/asset.ts:119](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L119)

### `asset.code`

The asset code.

```ts
readonly code: string;
```

**Source:** [src/base/asset.ts:65](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L65)

### `asset.issuer`

The account ID of the issuer. Undefined for the native asset.

```ts
readonly issuer: string | undefined;
```

**Source:** [src/base/asset.ts:67](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L67)

### `asset.contractId(networkPassphrase)`

Returns the would-be contract ID (`C...` format) for this asset on a given
network. For a contract deployed from an account or a contract, use
[`deriveContractAddress`](/reference/core-soroban-primitives/#derivecontractaddress) instead.

```ts
contractId(networkPassphrase: string): string;
```

**Parameters**

- **`networkPassphrase`** — `string` (required) — indicates which network the contract
     ID should refer to, since every network will have a unique ID for the
     same contract (see [`Networks`](/reference/core-transactions/#networks) for options)

**Source:** [src/base/asset.ts:218](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L218)

### `asset.equals(asset)`

Returns true if this asset equals the given asset.

```ts
equals(asset: Asset): boolean;
```

**Parameters**

- **`asset`** — `Asset` (required) — Asset to compare

**Source:** [src/base/asset.ts:327](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L327)

### `asset.getAssetType()`

```ts
getAssetType(): AssetType;
```

**Throws**

- if asset type is unsupported.

**See also**

- [Assets concept](https://developers.stellar.org/docs/glossary/assets/)
Returns the asset type. Can be one of following types:

 - `native`,
 - `credit_alphanum4`,
 - `credit_alphanum12`

**Source:** [src/base/asset.ts:285](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L285)

### `asset.getCode()`

Returns the asset code

```ts
getCode(): string;
```

**Source:** [src/base/asset.ts:262](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L262)

### `asset.getIssuer()`

Returns the asset issuer

```ts
getIssuer(): string | undefined;
```

**Source:** [src/base/asset.ts:269](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L269)

### `asset.getRawAssetType()`

Returns the raw XDR representation of the asset type

```ts
getRawAssetType(): AssetType;
```

**Source:** [src/base/asset.ts:304](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L304)

### `asset.isNative()`

Returns true if this asset object is the native asset.

```ts
isNative(): boolean;
```

**Source:** [src/base/asset.ts:318](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L318)

### `asset.toChangeTrustXdrObject()`

Returns the xdr.ChangeTrustAsset object for this asset.

```ts
toChangeTrustXdrObject(): ChangeTrustAsset;
```

**Source:** [src/base/asset.ts:171](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L171)

### `asset.toChangeTrustXDRObject()`

**Deprecated.** Use [`toChangeTrustXdrObject`](#assettochangetrustxdrobject) instead.
Deprecated in version v17.0.0

```ts
toChangeTrustXDRObject(): ChangeTrustAsset;
```

**Source:** [src/base/asset.ts:194](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L194)

### `asset.toString()`

Returns a string representation of this asset.

Native assets return `"native"`. Non-native assets return `"code:issuer"`.

```ts
toString(): string;
```

**Source:** [src/base/asset.ts:340](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L340)

### `asset.toTrustLineXdrObject()`

Returns the xdr.TrustLineAsset object for this asset.

```ts
toTrustLineXdrObject(): TrustLineAsset;
```

**Source:** [src/base/asset.ts:178](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L178)

### `asset.toTrustLineXDRObject()`

**Deprecated.** Use [`toTrustLineXdrObject`](#assettotrustlinexdrobject) instead.
Deprecated in version v17.0.0

```ts
toTrustLineXDRObject(): TrustLineAsset;
```

**Source:** [src/base/asset.ts:202](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L202)

### `asset.toXdrObject()`

Returns the xdr.Asset object for this asset.

```ts
toXdrObject(): Asset;
```

**Source:** [src/base/asset.ts:164](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L164)

### `asset.toXDRObject()`

**Deprecated.** Use [`toXdrObject`](#assettoxdrobject) instead.
Deprecated in version v17.0.0

```ts
toXDRObject(): Asset;
```

**Source:** [src/base/asset.ts:186](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L186)

## AssetType

```ts
const AssetType: { readonly credit12: "credit_alphanum12"; readonly credit4: "credit_alphanum4"; readonly liquidityPoolShares: "liquidity_pool_shares"; readonly native: "native" }
```

**Source:** [src/base/asset.ts:20](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L20)

## Claimant

Claimant class represents an xdr.Claimant

The claim predicate is optional, it defaults to unconditional if none is specified.

To build a predicate from a plain object rather than the `predicate*`
helpers below, use the SEP-0051 dialect, which RPC serves:

```ts
const predicate = xdr.ClaimPredicate.fromJson({
  not: { before_absolute_time: "1788443399" },
});
```

Horizon serves a different dialect, and it does not map key for key.
`{ unconditional: true }` becomes the string `"unconditional"`,
`abs_before_epoch` and `rel_before` become `before_absolute_time` and
`before_relative_time`, and Horizon's ISO-8601 `abs_before` has no
SEP-0051 counterpart. `and`, `or` and `not` carry over unchanged.

Two of stellar-core's limits go unchecked here: at most 4 levels of
nesting, and non-negative times. A predicate that breaks either is built
without complaint and rejected at submit time — see
[#1727](https://github.com/stellar/js-stellar-sdk/issues/1727).

```ts
class Claimant {
  constructor(destination: string, predicate?: ClaimPredicate);
  static fromXdr(claimantXdr: ClaimantV0Arm): Claimant;
  static fromXDR(claimantXdr: ClaimantV0Arm): Claimant;
  static predicateAnd(left: ClaimPredicate, right: ClaimPredicate): ClaimPredicate;
  static predicateBeforeAbsoluteTime(absBefore: string): ClaimPredicate;
  static predicateBeforeRelativeTime(seconds: string): ClaimPredicate;
  static predicateNot(predicate: ClaimPredicate): ClaimPredicate;
  static predicateOr(left: ClaimPredicate, right: ClaimPredicate): ClaimPredicate;
  static predicateUnconditional(): ClaimPredicate;
  destination: string;
  predicate: ClaimPredicate;
  toXdrObject(): ClaimantV0Arm;
  toXDRObject(): ClaimantV0Arm;
}
```

**Source:** [src/base/claimant.ts:35](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L35)

### `new Claimant(destination, predicate)`

```ts
constructor(destination: string, predicate?: ClaimPredicate);
```

**Parameters**

- **`destination`** — `string` (required) — The destination account ID.
- **`predicate`** — `ClaimPredicate` (optional) — The claim predicate.

**Source:** [src/base/claimant.ts:43](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L43)

### `Claimant.fromXdr(claimantXdr)`

Returns a claimant object from its XDR object representation.

```ts
static fromXdr(claimantXdr: ClaimantV0Arm): Claimant;
```

**Parameters**

- **`claimantXdr`** — `ClaimantV0Arm` (required) — The claimant xdr object.

**Source:** [src/base/claimant.ts:151](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L151)

### `Claimant.fromXDR(claimantXdr)`

**Deprecated.** Use [`Claimant.fromXdr`](#claimantfromxdrclaimantxdr) instead.
Deprecated in version v17.0.0

```ts
static fromXDR(claimantXdr: ClaimantV0Arm): Claimant;
```

**Parameters**

- **`claimantXdr`** — `ClaimantV0Arm` (required)

**Source:** [src/base/claimant.ts:169](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L169)

### `Claimant.predicateAnd(left, right)`

Returns an `and` claim predicate

```ts
static predicateAnd(left: ClaimPredicate, right: ClaimPredicate): ClaimPredicate;
```

**Parameters**

- **`left`** — `ClaimPredicate` (required) — an xdr.ClaimPredicate
- **`right`** — `ClaimPredicate` (required) — an xdr.ClaimPredicate

**Source:** [src/base/claimant.ts:70](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L70)

### `Claimant.predicateBeforeAbsoluteTime(absBefore)`

Returns a `BeforeAbsoluteTime` claim predicate

This predicate will be fulfilled if the closing time of the ledger in
which the balance is claimed is less than this (absolute) Unix timestamp
(expressed in seconds).

```ts
static predicateBeforeAbsoluteTime(absBefore: string): ClaimPredicate;
```

**Parameters**

- **`absBefore`** — `string` (required) — Unix epoch (in seconds) as a string

**Source:** [src/base/claimant.ts:124](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L124)

### `Claimant.predicateBeforeRelativeTime(seconds)`

Returns a `BeforeRelativeTime` claim predicate

When the balance is created, this is converted to a `BeforeAbsoluteTime`
predicate by adding this relative time delta (in seconds) to the closing
time of the ledger that includes the CreateClaimableBalance operation. The
predicate is then fulfilled while the closing time of the ledger in which
the balance is claimed is less than that sum.

```ts
static predicateBeforeRelativeTime(seconds: string): ClaimPredicate;
```

**Parameters**

- **`seconds`** — `string` (required) — seconds since closeTime of the ledger in which the ClaimableBalanceEntry was created (as string)

**Source:** [src/base/claimant.ts:141](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L141)

### `Claimant.predicateNot(predicate)`

Returns a `not` claim predicate

```ts
static predicateNot(predicate: ClaimPredicate): ClaimPredicate;
```

**Parameters**

- **`predicate`** — `ClaimPredicate` (required) — an xdr.ClaimPredicate

**Source:** [src/base/claimant.ts:107](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L107)

### `Claimant.predicateOr(left, right)`

Returns an `or` claim predicate

```ts
static predicateOr(left: ClaimPredicate, right: ClaimPredicate): ClaimPredicate;
```

**Parameters**

- **`left`** — `ClaimPredicate` (required) — an xdr.ClaimPredicate
- **`right`** — `ClaimPredicate` (required) — an xdr.ClaimPredicate

**Source:** [src/base/claimant.ts:89](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L89)

### `Claimant.predicateUnconditional()`

Returns an unconditional claim predicate

```ts
static predicateUnconditional(): ClaimPredicate;
```

**Source:** [src/base/claimant.ts:61](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L61)

### `claimant.destination`

The destination account ID.

```ts
destination: string;
```

**Source:** [src/base/claimant.ts:196](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L196)

### `claimant.predicate`

The claim predicate.

```ts
predicate: ClaimPredicate;
```

**Source:** [src/base/claimant.ts:207](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L207)

### `claimant.toXdrObject()`

Returns the xdr object for this claimant.

```ts
toXdrObject(): ClaimantV0Arm;
```

**Source:** [src/base/claimant.ts:176](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L176)

### `claimant.toXDRObject()`

**Deprecated.** Use [`toXdrObject`](#claimanttoxdrobject) instead.
Deprecated in version v17.0.0

```ts
toXDRObject(): ClaimantV0Arm;
```

**Source:** [src/base/claimant.ts:189](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/claimant.ts#L189)

## LiquidityPoolAsset

LiquidityPoolAsset class represents a liquidity pool trustline change.

```ts
class LiquidityPoolAsset {
  constructor(assetA: Asset, assetB: Asset, fee: number);
  static fromOperation(ctAssetXdr: ChangeTrustAsset): LiquidityPoolAsset;
  assetA: Asset;
  assetB: Asset;
  fee: number;
  equals(other: LiquidityPoolAsset): boolean;
  getAssetType(): "liquidity_pool_shares";
  getLiquidityPoolParameters(): ConstantProduct;
  toString(): string;
  toXdrObject(): ChangeTrustAsset;
  toXDRObject(): ChangeTrustAsset;
}
```

**Source:** [src/base/liquidity_pool_asset.ts:17](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L17)

### `new LiquidityPoolAsset(assetA, assetB, fee)`

```ts
constructor(assetA: Asset, assetB: Asset, fee: number);
```

**Parameters**

- **`assetA`** — `Asset` (required) — The first asset in the Pool, it must respect the rule `assetA < assetB`. See [`Asset.compare`](#assetcompareasseta-assetb) for more details on how assets are sorted.
- **`assetB`** — `Asset` (required) — The second asset in the Pool, it must respect the rule `assetA < assetB`. See [`Asset.compare`](#assetcompareasseta-assetb) for more details on how assets are sorted.
- **`fee`** — `number` (required) — The liquidity pool fee. For now the only fee supported is `30`.

**Source:** [src/base/liquidity_pool_asset.ts:27](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L27)

### `LiquidityPoolAsset.fromOperation(ctAssetXdr)`

Returns a liquidity pool asset object from its XDR ChangeTrustAsset object
representation.

```ts
static fromOperation(ctAssetXdr: ChangeTrustAsset): LiquidityPoolAsset;
```

**Parameters**

- **`ctAssetXdr`** — `ChangeTrustAsset` (required) — The asset XDR object.

**Source:** [src/base/liquidity_pool_asset.ts:55](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L55)

### `liquidityPoolAsset.assetA`

```ts
assetA: Asset;
```

**Source:** [src/base/liquidity_pool_asset.ts:18](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L18)

### `liquidityPoolAsset.assetB`

```ts
assetB: Asset;
```

**Source:** [src/base/liquidity_pool_asset.ts:19](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L19)

### `liquidityPoolAsset.fee`

```ts
fee: number;
```

**Source:** [src/base/liquidity_pool_asset.ts:20](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L20)

### `liquidityPoolAsset.equals(other)`

Returns true if this liquidity pool asset equals the given one.

```ts
equals(other: LiquidityPoolAsset): boolean;
```

**Parameters**

- **`other`** — `LiquidityPoolAsset` (required) — the LiquidityPoolAsset to compare

**Source:** [src/base/liquidity_pool_asset.ts:126](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L126)

### `liquidityPoolAsset.getAssetType()`

Returns the asset type, always `"liquidity_pool_shares"`.

```ts
getAssetType(): "liquidity_pool_shares";
```

**See also**

- [Assets concept](https://developers.stellar.org/docs/glossary/assets/)

**Source:** [src/base/liquidity_pool_asset.ts:117](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L117)

### `liquidityPoolAsset.getLiquidityPoolParameters()`

Returns liquidity pool parameters.

```ts
getLiquidityPoolParameters(): ConstantProduct;
```

**Source:** [src/base/liquidity_pool_asset.ts:103](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L103)

### `liquidityPoolAsset.toString()`

Returns a string representation in `liquidity_pool:<hex pool id>` format.

```ts
toString(): string;
```

**Source:** [src/base/liquidity_pool_asset.ts:135](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L135)

### `liquidityPoolAsset.toXdrObject()`

Returns the `xdr.ChangeTrustAsset` object for this liquidity pool asset.

Note: To convert from an [``Asset``](#asset) to `xdr.ChangeTrustAsset`
please refer to the
[``Asset.toChangeTrustXdrObject``](#assettochangetrustxdrobject) method.

```ts
toXdrObject(): ChangeTrustAsset;
```

**Source:** [src/base/liquidity_pool_asset.ts:78](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L78)

### `liquidityPoolAsset.toXDRObject()`

**Deprecated.** Use [`toXdrObject`](#liquiditypoolassettoxdrobject) instead.
Deprecated in version v17.0.0

```ts
toXDRObject(): ChangeTrustAsset;
```

**Source:** [src/base/liquidity_pool_asset.ts:96](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_asset.ts#L96)

## LiquidityPoolFeeV18

```ts
const LiquidityPoolFeeV18: 30
```

**Source:** [src/base/get_liquidity_pool_id.ts:25](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L25)

## LiquidityPoolId

LiquidityPoolId class represents the asset referenced by a trustline to a
liquidity pool.

```ts
class LiquidityPoolId {
  constructor(liquidityPoolId: string);
  static fromOperation(tlAssetXdr: TrustLineAsset): LiquidityPoolId;
  liquidityPoolId: string;
  equals(asset: LiquidityPoolId): boolean;
  getAssetType(): "liquidity_pool_shares";
  getLiquidityPoolId(): string;
  toString(): string;
  toXdrObject(): TrustLineAsset;
  toXDRObject(): TrustLineAsset;
}
```

**Source:** [src/base/liquidity_pool_id.ts:13](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L13)

### `new LiquidityPoolId(liquidityPoolId)`

```ts
constructor(liquidityPoolId: string);
```

**Parameters**

- **`liquidityPoolId`** — `string` (required) — The ID of the liquidity pool in string 'hex'.

**Source:** [src/base/liquidity_pool_id.ts:19](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L19)

### `LiquidityPoolId.fromOperation(tlAssetXdr)`

Returns a liquidity pool ID object from its xdr.TrustLineAsset representation.

```ts
static fromOperation(tlAssetXdr: TrustLineAsset): LiquidityPoolId;
```

**Parameters**

- **`tlAssetXdr`** — `TrustLineAsset` (required) — The asset XDR object.

**Source:** [src/base/liquidity_pool_id.ts:34](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L34)

### `liquidityPoolId.liquidityPoolId`

```ts
liquidityPoolId: string;
```

**Source:** [src/base/liquidity_pool_id.ts:14](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L14)

### `liquidityPoolId.equals(asset)`

Returns true if this liquidity pool ID equals the given one.

```ts
equals(asset: LiquidityPoolId): boolean;
```

**Parameters**

- **`asset`** — `LiquidityPoolId` (required) — LiquidityPoolId to compare.

**Source:** [src/base/liquidity_pool_id.ts:88](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L88)

### `liquidityPoolId.getAssetType()`

Returns the asset type, always `"liquidity_pool_shares"`.

```ts
getAssetType(): "liquidity_pool_shares";
```

**See also**

- [Assets concept](https://developers.stellar.org/docs/glossary/assets/)

**Source:** [src/base/liquidity_pool_id.ts:79](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L79)

### `liquidityPoolId.getLiquidityPoolId()`

Returns the liquidity pool ID as a hex string.

```ts
getLiquidityPoolId(): string;
```

**Source:** [src/base/liquidity_pool_id.ts:70](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L70)

### `liquidityPoolId.toString()`

Returns a string representation of this liquidity pool ID.

```ts
toString(): string;
```

**Source:** [src/base/liquidity_pool_id.ts:95](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L95)

### `liquidityPoolId.toXdrObject()`

Returns the `xdr.TrustLineAsset` object for this liquidity pool ID.

Note: To convert from [``Asset``](#asset) to `xdr.TrustLineAsset` please
refer to the
[``Asset.toTrustLineXdrObject``](#assettotrustlinexdrobject) method.

```ts
toXdrObject(): TrustLineAsset;
```

**Source:** [src/base/liquidity_pool_id.ts:54](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L54)

### `liquidityPoolId.toXDRObject()`

**Deprecated.** Use [`toXdrObject`](#liquiditypoolidtoxdrobject) instead.
Deprecated in version v17.0.0

```ts
toXDRObject(): TrustLineAsset;
```

**Source:** [src/base/liquidity_pool_id.ts:63](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/liquidity_pool_id.ts#L63)

## getLiquidityPoolId

Computes the Pool ID for the given assets, fee and pool type.

Returns the raw Pool ID bytes, which can be stringified with
`uint8ArrayToHex` from `uint8array-extras`.

```ts
getLiquidityPoolId(liquidityPoolType: "constant_product", liquidityPoolParameters: ConstantProduct): Uint8Array<ArrayBufferLike>
```

**Parameters**

- **`liquidityPoolType`** — `"constant_product"` (required) — A string representing the liquidity pool type.
- **`liquidityPoolParameters`** — `ConstantProduct` (required) — The liquidity pool parameters.
    - `assetA`: The first asset in the Pool, it must respect the rule `assetA < assetB`.
    - `assetB`: The second asset in the Pool, it must respect the rule `assetA < assetB`.
    - `fee`: The liquidity pool fee. For now the only fee supported is `30`.

**See also**

- [stellar-core getPoolID](https://github.com/stellar/stellar-core/blob/9f3a48c6a8f1aa77b6043a055d0638661f718080/src/ledger/test/LedgerTxnTests.cpp#L3746-L3751)

**Source:** [src/base/get_liquidity_pool_id.ts:41](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L41)

## Types

### AssetType

```ts
type AssetType = typeof AssetType[keyof typeof AssetType]
```

**Source:** [src/base/asset.ts:20](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L20)

### AssetType.credit12

```ts
type credit12 = "credit_alphanum12"
```

**Source:** [src/base/asset.ts:33](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L33)

### AssetType.credit4

```ts
type credit4 = "credit_alphanum4"
```

**Source:** [src/base/asset.ts:32](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L32)

### AssetType.liquidityPoolShares

```ts
type liquidityPoolShares = "liquidity_pool_shares"
```

**Source:** [src/base/asset.ts:34](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L34)

### AssetType.native

```ts
type native = "native"
```

**Source:** [src/base/asset.ts:31](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/asset.ts#L31)

### LiquidityPoolParameters

```ts
type LiquidityPoolParameters = LiquidityPoolParameters.ConstantProduct
```

**Source:** [src/base/get_liquidity_pool_id.ts:15](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L15)

### LiquidityPoolParameters.ConstantProduct

```ts
interface ConstantProduct {
  assetA: Asset;
  assetB: Asset;
  fee: number;
}
```

**Source:** [src/base/get_liquidity_pool_id.ts:16](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L16)

#### `constantProduct.assetA`

```ts
assetA: Asset;
```

**Source:** [src/base/get_liquidity_pool_id.ts:17](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L17)

#### `constantProduct.assetB`

```ts
assetB: Asset;
```

**Source:** [src/base/get_liquidity_pool_id.ts:18](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L18)

#### `constantProduct.fee`

```ts
fee: number;
```

**Source:** [src/base/get_liquidity_pool_id.ts:19](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L19)

### LiquidityPoolType

```ts
type LiquidityPoolType = LiquidityPoolType.constantProduct
```

**Source:** [src/base/get_liquidity_pool_id.ts:10](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L10)

### LiquidityPoolType.constantProduct

```ts
type constantProduct = "constant_product"
```

**Source:** [src/base/get_liquidity_pool_id.ts:11](https://github.com/stellar/js-stellar-sdk/blob/main/src/base/get_liquidity_pool_id.ts#L11)

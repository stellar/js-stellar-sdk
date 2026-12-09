---
title: SEPs / WebAuth
description: Wallet authentication via SEP-10 challenge transactions — build, sign, and validate WebAuth flows.
---

# SEPs / WebAuth

## WebAuth.buildChallengeTx

Returns a valid `SEP-10`
challenge transaction which you can use for Stellar Web Authentication.

```ts
buildChallengeTx(serverKeypair: Keypair, clientAccountID: string, homeDomain: string, timeout: number = 300, networkPassphrase: string, webAuthDomain: string, memo: string | null = null, clientDomain: string | null = null, clientSigningKey: string | null = null): string
```

**Parameters**

- **`serverKeypair`** — `Keypair` (required) — Keypair for server's signing account.
- **`clientAccountID`** — `string` (required) — The stellar account (G...) or muxed account
     (M...) that the wallet wishes to authenticate with the server.
- **`homeDomain`** — `string` (required) — The fully qualified domain name of the service
     requiring authentication
- **`timeout`** — `number` (optional) (default: `300`) — Challenge duration (default to 5 minutes).
- **`networkPassphrase`** — `string` (required) — The network passphrase. If you pass this
     argument then timeout is required.
- **`webAuthDomain`** — `string` (required) — The fully qualified domain name of the service
     issuing the challenge.
- **`memo`** — `string | null` (optional) (default: `null`) — The memo to attach to the challenge transaction. The
     memo must be of type `id`. If the `clientaccountID` is a muxed account,
     memos cannot be used.
- **`clientDomain`** — `string | null` (optional) (default: `null`) — The fully qualified domain of the client
     requesting the challenge. Only necessary when the 'client_domain'
     parameter is passed.
- **`clientSigningKey`** — `string | null` (optional) (default: `null`) — The public key assigned to the SIGNING_KEY
     attribute specified on the stellar.toml hosted on the client domain. Only
     necessary when the 'client_domain' parameter is passed.

**Returns**

A base64 encoded string of the raw TransactionEnvelope xdr
   struct for the transaction.

**Throws**

- Will throw if `clientAccountID` is a muxed account, and `memo`
   is present.
- Will throw if `clientDomain` is provided, but
   `clientSigningKey` is missing
- Will throw if `clientDomain` is provided, and
   `clientSigningKey` is the server's public key

**Example**

```ts
import { Keypair, Networks, WebAuth } from '@stellar/stellar-sdk'

let serverKeyPair = Keypair.fromSecret("server-secret")
let challenge = WebAuth.buildChallengeTx(
   serverKeyPair,
   "client-stellar-account-id",
   "stellar.org",
   300,
   Networks.TESTNET,
   "auth.stellar.org");
```

**See also**

- `SEP-10: Stellar Web Auth`

**Source:** [src/webauth/challenge_transaction.ts:71](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/challenge_transaction.ts#L71)

## WebAuth.gatherTxSigners

Checks if a transaction has been signed by one or more of the given signers,
returning a list of non-repeated signers that were found to have signed the
given transaction.

```ts
gatherTxSigners(transaction: Transaction | FeeBumpTransaction, signers: string[]): string[]
```

**Parameters**

- **`transaction`** — `Transaction | FeeBumpTransaction` (required) — The signed transaction.
- **`signers`** — `string[]` (required) — The signer's public keys.

**Returns**

A list of signers that were found to have signed
   the transaction.

**Example**

```ts
let keypair1 = Keypair.random();
let keypair2 = Keypair.random();
const account = new StellarSdk.Account(keypair1.publicKey(), "-1");

const transaction = new TransactionBuilder(account, { fee: 100 })
   .setTimeout(30)
   .build();

transaction.sign(keypair1, keypair2)
WebAuth.gatherTxSigners(transaction, [keypair1.publicKey(), keypair2.publicKey()])
```

**Source:** [src/webauth/utils.ts:33](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/utils.ts#L33)

## WebAuth.readChallengeTx

Reads a SEP-10 challenge transaction and returns the decoded transaction and
client account ID contained within.

It also verifies that the transaction has been signed by the server.

It does not verify that the transaction has been signed by the client or that
any signatures other than the server's on the transaction are valid. Use one
of the following functions to completely verify the transaction:

- [`WebAuth.verifyChallengeTxThreshold`](#webauthverifychallengetxthreshold)
- [`WebAuth.verifyChallengeTxSigners`](#webauthverifychallengetxsigners)

```ts
readChallengeTx(challengeTx: string, serverAccountID: string, networkPassphrase: string, homeDomains: string | string[], webAuthDomain: string): { clientAccountID: string; matchedHomeDomain: string; memo: string | null; tx: Transaction }
```

**Parameters**

- **`challengeTx`** — `string` (required) — SEP0010 challenge transaction in base64.
- **`serverAccountID`** — `string` (required) — The server's stellar account (public key).
- **`networkPassphrase`** — `string` (required) — The network passphrase, e.g.: 'Test SDF
     Network ; September 2015' (see [`Networks`](/reference/core-transactions/#networks))
- **`homeDomains`** — `string | string[]` (required) — The home domain that is expected
     to be included in the first Manage Data operation's string key. If an
     array is provided, one of the domain names in the array must match.
- **`webAuthDomain`** — `string` (required) — The home domain that is expected to be included
     as the value of the Manage Data operation with the 'web_auth_domain' key.
     If no such operation is included, this parameter is not used.

**Returns**

The actual transaction and the
   Stellar public key (master key) used to sign the Manage Data operation,
   the matched home domain, and the memo attached to the transaction, which
   will be null if not present.

**See also**

- `SEP-10: Stellar Web Auth`

**Source:** [src/webauth/challenge_transaction.ts:174](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/challenge_transaction.ts#L174)

## WebAuth.verifyChallengeTxSigners

Verifies that for a SEP 10 challenge transaction all signatures on the
transaction are accounted for. A transaction is verified if it is signed by
the server account, and all other signatures match a signer that has been
provided as an argument (as the accountIDs list). Additional signers can be
provided that do not have a signature, but all signatures must be matched to
a signer (accountIDs) for verification to succeed. If verification succeeds,
a list of signers that were found is returned, not including the server
account ID.

Signers that are not prefixed as an address/account ID strkey (G...) will be
ignored.

Errors will be raised if:
- The transaction is invalid according to
[`WebAuth.readChallengeTx`](#webauthreadchallengetx).
- No client signatures are found on the transaction.
- One or more signatures in the transaction are not identifiable as the
server account or one of the signers provided in the arguments.

```ts
verifyChallengeTxSigners(challengeTx: string, serverAccountID: string, networkPassphrase: string, signers: string[], homeDomains: string | string[], webAuthDomain: string): string[]
```

**Parameters**

- **`challengeTx`** — `string` (required) — SEP0010 challenge transaction in base64.
- **`serverAccountID`** — `string` (required) — The server's stellar account (public key).
- **`networkPassphrase`** — `string` (required) — The network passphrase, e.g.: 'Test SDF
     Network ; September 2015' (see [`Networks`](/reference/core-transactions/#networks)).
- **`signers`** — `string[]` (required) — The signers public keys. This list should
     contain the public keys for all signers that have signed the transaction.
- **`homeDomains`** — `string | string[]` (required) — The home domain(s) that should
     be included in the first Manage Data operation's string key. Required in
     readChallengeTx().
- **`webAuthDomain`** — `string` (required) — The home domain that is expected to be included
     as the value of the Manage Data operation with the 'web_auth_domain' key,
     if present. Used in readChallengeTx().

**Returns**

The list of signers public keys that have signed
   the transaction, excluding the server account ID and the
   'client_domain' signing key.

**Example**

```ts
import { Keypair, Networks, TransactionBuilder, WebAuth } from '@stellar/stellar-sdk';

const serverKP = Keypair.random();
const clientKP1 = Keypair.random();
const clientKP2 = Keypair.random();

// Challenge, possibly built in the server side
const challenge = WebAuth.buildChallengeTx(
  serverKP,
  clientKP1.publicKey(),
  "SDF",
  300,
  Networks.TESTNET,
  "auth.example.com"
);

// clock.tick(200);  // Simulates a 200 ms delay when communicating from server to client

// Transaction gathered from a challenge, possibly from the client side
const transaction = TransactionBuilder.fromXdr(challenge, Networks.TESTNET);
transaction.sign(clientKP1, clientKP2);
const signedChallenge = transaction.toEnvelope().toXdr("base64");

// The result below should be equal to [clientKP1.publicKey(), clientKP2.publicKey()]
WebAuth.verifyChallengeTxSigners(
   signedChallenge,
   serverKP.publicKey(),
   Networks.TESTNET,
   [clientKP1.publicKey(), clientKP2.publicKey()],
   "SDF",
   "auth.example.com"
);
```

**See also**

- `SEP-10: Stellar Web Auth`

**Source:** [src/webauth/challenge_transaction.ts:448](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/challenge_transaction.ts#L448)

## WebAuth.verifyChallengeTxThreshold

Verifies that for a SEP-10 challenge transaction all signatures on the
transaction are accounted for and that the signatures meet a threshold on an
account. A transaction is verified if it is signed by the server account, and
all other signatures match a signer that has been provided as an argument,
and those signatures meet a threshold on the account.

Signers that are not prefixed as an address/account ID strkey (G...) will be
ignored.

Errors will be raised if:
- The transaction is invalid according to
[`WebAuth.readChallengeTx`](#webauthreadchallengetx).
- No client signatures are found on the transaction.
- One or more signatures in the transaction are not identifiable as the
server account or one of the signers provided in the arguments.
- The signatures are all valid but do not meet the threshold.

```ts
verifyChallengeTxThreshold(challengeTx: string, serverAccountID: string, networkPassphrase: string, threshold: number, signerSummary: AccountRecordSigners[], homeDomains: string | string[], webAuthDomain: string): string[]
```

**Parameters**

- **`challengeTx`** — `string` (required) — SEP0010 challenge transaction in base64.
- **`serverAccountID`** — `string` (required) — The server's stellar account (public key).
- **`networkPassphrase`** — `string` (required) — The network passphrase, e.g.: 'Test SDF
     Network ; September 2015' (see [`Networks`](/reference/core-transactions/#networks)).
- **`threshold`** — `number` (required) — The required signatures threshold for verifying
     this transaction.
- **`signerSummary`** — `AccountRecordSigners[]` (required) — a map of all
     authorized signers to their weights. It's used to validate if the
     transaction signatures have met the given threshold. Signers with zero
     weight are ignored.
- **`homeDomains`** — `string | string[]` (required) — The home domain(s) that should
     be included in the first Manage Data operation's string key. Required in
     `verifyChallengeTxSigners() => readChallengeTx()`.
- **`webAuthDomain`** — `string` (required) — The home domain that is expected to be included
     as the value of the Manage Data operation with the 'web_auth_domain' key,
     if present. Used in `verifyChallengeTxSigners() => readChallengeTx()`.

**Returns**

The list of signers public keys that have signed
   the transaction, excluding the server account ID and the 'client_domain'
   signing key, given that the threshold was met.

**Throws**

- Will throw if the collective
   weight of the transaction's signers does not meet the necessary threshold
   to verify this transaction.

**Example**

```ts
import { Keypair, Networks, TransactionBuilder, WebAuth } from '@stellar/stellar-sdk';

const serverKP = Keypair.random();
const clientKP1 = Keypair.random();
const clientKP2 = Keypair.random();

// Challenge, possibly built in the server side
const challenge = WebAuth.buildChallengeTx(
  serverKP,
  clientKP1.publicKey(),
  "SDF",
  300,
  Networks.TESTNET,
  "auth.example.com"
);

// clock.tick(200);  // Simulates a 200 ms delay when communicating from server to client

// Transaction gathered from a challenge, possibly from the client side
const transaction = TransactionBuilder.fromXdr(challenge, Networks.TESTNET);
transaction.sign(clientKP1, clientKP2);
const signedChallenge = transaction.toEnvelope().toXdr("base64");

// Defining the threshold and signerSummary
const threshold = 3;
const signerSummary = [
   {
     key: clientKP1.publicKey(),
     weight: 1,
   },
   {
     key: clientKP2.publicKey(),
     weight: 2,
   },
 ];

// The result below should be equal to [clientKP1.publicKey(), clientKP2.publicKey()]
WebAuth.verifyChallengeTxThreshold(
   signedChallenge,
   serverKP.publicKey(),
   Networks.TESTNET,
   threshold,
   signerSummary,
   "SDF",
   "auth.example.com"
);
```

**See also**

- `SEP-10: Stellar Web Auth`

**Source:** [src/webauth/challenge_transaction.ts:672](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/challenge_transaction.ts#L672)

## WebAuth.verifyTxSignedBy

Verifies if a transaction was signed by the given account id.

```ts
verifyTxSignedBy(transaction: Transaction | FeeBumpTransaction, accountId: string): boolean
```

**Parameters**

- **`transaction`** — `Transaction | FeeBumpTransaction` (required) — The signed transaction.
- **`accountId`** — `string` (required) — The signer's public key.

**Returns**

Whether or not `accountId` was found to have signed the
   transaction.

**Example**

```ts
let keypair = Keypair.random();
const account = new StellarSdk.Account(keypair.publicKey(), "-1");

const transaction = new TransactionBuilder(account, { fee: 100 })
   .setTimeout(30)
   .build();

transaction.sign(keypair)
WebAuth.verifyTxSignedBy(transaction, keypair.publicKey())
```

**Source:** [src/webauth/utils.ts:97](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/utils.ts#L97)

## Types

### WebAuth.ChallengeTxDetails

A parsed and validated challenge transaction, and some of its constituent details.

```ts
type ChallengeTxDetails = { clientAccountId: string; matchedHomeDomain: string; memo?: string; tx: Transaction }
```

**Source:** [src/webauth/utils.ts:107](https://github.com/stellar/js-stellar-sdk/blob/main/src/webauth/utils.ts#L107)

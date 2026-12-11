---
title: Sponsor Reserves
description:
  Pay the base reserves for another account with sponsored reserves. Create an
  account with a zero balance, add a sponsored trustline, check the reserve
  counters over RPC, and transfer or revoke a sponsorship.
---

# Sponsor Reserves

Every Stellar account must hold a minimum balance of XLM. The minimum is two
base reserves for the account, plus one for each subentry (a trustline, an
offer, a signer or a data entry). A new user with no XLM cannot create an account or add a
trustline. With **sponsored reserves**, another account (the sponsor) pays those
reserves instead. This is how a wallet onboards users without making them buy
XLM first. Everything runs on testnet over RPC, so it is free and safe to
repeat.

Sponsored reserves cover base reserves only. They do not pay transaction fees.

## Prerequisites

- A funded sponsor account and its keypair. If you do not have one, see
  [Connect and Fund an Account](/guides/01-connect-and-fund/).
- A second funded account, `newSponsor`, for the
  [transfer](#transfer-a-sponsorship) step.
- The asset that the user will trust. Here `issuer` is the issuing account of a
  `USDC` asset.

<!-- snippet: sponsored-reserves.ts#setup -->

## How a sponsorship works

A sponsorship is a "sandwich" of operations in one transaction:

1. [`Operation.beginSponsoringFutureReserves`](/reference/core-transactions/#operationbeginsponsoringfuturereserves)
   opens the relation "the sponsor pays for `sponsoredId`". Its source is the
   sponsor.
2. The operations between them create entries for the sponsored account. The
   sponsor pays the reserve for each one.
3. [`Operation.endSponsoringFutureReserves`](/reference/core-transactions/#operationendsponsoringfuturereserves)
   closes the relation. Its source must be the **sponsored account**, because
   that is how the network finds the relation to close.

No relation can stay open when the transaction ends. Both accounts are sources
of operations, so **both the sponsor and the sponsored account must sign**.

## Create a sponsored account and trustline

This transaction creates the user's account with a starting balance of `0` and
adds a `USDC` trustline. The sponsor pays all three reserves: two for the
account and one for the trustline.

<!-- snippet: sponsored-reserves.ts#sandwich -->

Each operation has its own source, and the correct source changes with the
operation:

| Operation                       | Source                                 | Sponsored account   |
| ------------------------------- | -------------------------------------- | ------------------- |
| `beginSponsoringFutureReserves` | the sponsor                            | `sponsoredId`       |
| `createAccount`                 | a funded account (usually the sponsor) | `destination`       |
| `changeTrust`, `manageData`, …  | the sponsored account                  | its own source      |
| `endSponsoringFutureReserves`   | the sponsored account                  | its own source      |

An operation with no `source` uses the transaction source, here the sponsor.
That is correct for `beginSponsoringFutureReserves` and `createAccount`, and
wrong for the others.

## Check the reserve counters

Two counters on each account show the sponsorship. `numSponsoring` counts the
reserves that an account pays for others. `numSponsored` counts the reserves
that others pay for it.

RPC returns the counters in version 2 of the account entry's extension. If an
account entry has no version 2 extension, both counters are `0`:

<!-- snippet: sponsored-reserves.ts#counters -->

After the transaction above, the sponsor has `numSponsoring: 3` and the user
has `numSponsored: 3`.

The minimum balance of an account is
`(2 + numSubEntries + numSponsoring - numSponsored) × base reserve`.
[`minimumBalance`](/reference/core-transactions/#minimumbalance) computes it,
in stroops, from the account entry and the network's base reserve. The base
reserve is in the latest ledger header. The user has one subentry (the
trustline), so the user's minimum balance is `0`:

<!-- snippet: sponsored-reserves.ts#minimum-balance -->

The SDK does not yet return the sponsor of a given entry, although RPC sends it.
RPC cannot list the accounts that a sponsor pays for. For that, use an indexer.

## Sponsor several accounts in one transaction

One transaction can hold several begin/end pairs. The pairs can follow each
other, as here, or overlap. Each `endSponsoringFutureReserves` closes the
relation of its own source, not the most recent one. Each pair can also have a
different sponsor.

<!-- snippet: sponsored-reserves.ts#multi-pair -->

## Transfer a sponsorship

To move a sponsorship to a new sponsor, the current sponsor runs a
`revoke*Sponsorship` operation while the new sponsor sponsors it. Here a second
sponsor takes over the user's trustline:

<!-- snippet: sponsored-reserves.ts#transfer -->

## Revoke a sponsorship

When the sponsor runs the same operation outside a sandwich, the network
removes the sponsorship. The owner of the entry then pays the reserve itself,
so the owner must hold enough XLM first.

<!-- snippet: sponsored-reserves.ts#revoke -->

There is a revoke builder for each kind of entry:
[`revokeAccountSponsorship`](/reference/core-transactions/#operationrevokeaccountsponsorship),
[`revokeTrustlineSponsorship`](/reference/core-transactions/#operationrevoketrustlinesponsorship),
[`revokeOfferSponsorship`](/reference/core-transactions/#operationrevokeoffersponsorship),
[`revokeDataSponsorship`](/reference/core-transactions/#operationrevokedatasponsorship),
[`revokeClaimableBalanceSponsorship`](/reference/core-transactions/#operationrevokeclaimablebalancesponsorship),
[`revokeLiquidityPoolSponsorship`](/reference/core-transactions/#operationrevokeliquiditypoolsponsorship)
and
[`revokeSignerSponsorship`](/reference/core-transactions/#operationrevokesignersponsorship).

## Common mistakes

The network rejects most mistakes, but one succeeds silently. If
`changeTrust` has no `source`, it uses the transaction source. The trustline
goes on the sponsor, and the user gets no trustline:

<!-- snippet: sponsored-reserves.ts#gotcha-no-source -->

The network rejects the other mistakes with a result code:

| Mistake                                                         | Result                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------ |
| No `endSponsoringFutureReserves`                                | `txBadSponsorship`                                           |
| `endSponsoringFutureReserves` with no `source`                  | `endSponsoringFutureReservesNotSponsored`                    |
| The sponsored account does not sign                             | `sendTransaction` returns `ERROR` with `opBadAuth` (no fee)  |
| A second begin for the same account before its end              | `beginSponsoringFutureReservesAlreadySponsored`              |
| An account begins to sponsor while its own sponsorship is open  | `beginSponsoringFutureReservesRecursive`                     |
| A revoke when the owner cannot pay the reserve                  | `revokeSponsorshipLowReserve`                                |

For a failed transaction, `pollTransaction` returns the status `FAILED`, and
the result codes are in its `resultXdr`.

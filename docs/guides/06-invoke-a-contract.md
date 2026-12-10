---
title: Invoke a Contract
description:
  Connect over Soroban RPC, load a deployed contract with contract.Client,
  preview a call by simulation, then sign and send a state-changing call on
  testnet.
---

# Invoke a Contract

This guide calls a method on a deployed Soroban contract from JavaScript. You
will connect over RPC, **preview** a call for free with simulation, then **sign
and send** it to change on-chain state. Everything runs on testnet, so it is
free and safe to repeat.

## Prerequisites

- A funded testnet account and its keypair. If you need one, see
  [Connect and Fund an Account](/guides/01-connect-and-fund/).
- A deployed contract and its contract ID (a `C...` string). This guide uses the
  **increment** contract. Deploying is a one-time setup with a different toolchain
  (the Stellar CLI and Rust): follow Stellar's
  [Deploy the Increment Contract](https://developers.stellar.org/docs/build/smart-contracts/getting-started/deploy-increment-contract)
  tutorial once (about 20 to 30 minutes), then use the contract ID it prints as
  `contractId`. You will not touch the CLI again in this guide.
  This guide types the client with a small hand-written interface;
  [Type the client](#type-the-client) shows how to write one from a contract's
  spec, and when to generate it instead.
- The examples use testnet RPC at `https://soroban-testnet.stellar.org`.

## Connect and load the contract

Contracts are reached over
[Soroban RPC](https://developers.stellar.org/docs/data/apis/rpc), not Horizon, so
this guide connects over RPC instead of using the `Horizon.Server` from earlier
guides. Build a [`contract.Client`](/reference/contracts-client/#contractclient)
from your deployed contract ID. The client reads the contract's interface from
the network, which is what lets you call its methods by name:

<!-- snippet: invoke-a-contract.ts#connect -->

Here `keypair` is your funded account from
[Connect and Fund an Account](/guides/01-connect-and-fund/) and `contractId` is
your deployed contract's `C...` ID. The client is built from the live contract at
runtime, so TypeScript cannot infer its methods on its own. Passing an interface
to [`Client.from<T>()`](/reference/contracts-client/#contractclient) types them:
`client.increment()` below is fully typed and autocompleted, with no code
generation. [Type the client](#type-the-client) shows how to write that
interface from a contract's spec, and when to generate it instead.

## Query contract state

Sometimes you only want to **inspect** a contract or **read** a value from it, not
change anything. For that, `rpc.Server` has two one-line shortcuts that build the
contract's interface for you — including the built-in spec for Stellar Asset
Contracts (SACs) — so they work from just a contract ID, with no client setup.

[`getContractMethods`](/reference/network-rpc/#servergetcontractmethodscontractid-networkpassphrase)
lists a contract's callable methods and their signatures, which is handy when you
are inspecting a contract you did not write. The spec it reports carries no
read/write flag, so to learn whether a *specific* call would change state, invoke
it with `queryContract` and read its `isReadCall` (see below).
[`queryContract`](/reference/network-rpc/#serverquerycontractcontractid-method-args-networkpassphrase)
runs a **read-only**
call and returns the decoded result. It simulates the call the same way the preview
below does, so it needs no signing or fee, but it hands you the value directly. Here
both run against a token contract (`tokenId`, its `C...` ID) — discover its
methods, then read its decimals and your account's balance:

<!-- snippet: invoke-a-contract.ts#query -->

Alongside the decoded `result`, `queryContract` returns `isReadCall`: whether
*this* call — for the exact arguments given — wrote no state and needed no
signature. It is per-call, not a fixed property of the method. Since
`queryContract` never signs or sends, `isReadCall: false` means the `result` is
only a simulation preview of a call that would change state; to apply such a
change you build a client and sign a transaction, as shown next.

## Type the client

`Client.from<T>()` trusts the interface you pass. TypeScript does not check it
against the contract, so write it from the contract's spec. To read the spec:

- `getContractMethods` (above) lists each method's inputs and outputs. It gives
  only the outer type name, such as `I128` or `Vec`, so a `Vec`, `Map` or
  `Option` hides its element types.
- The Stellar CLI prints the full spec as Rust function signatures:
  `stellar contract info interface --contract-id <C...> --network testnet`. See
  [`stellar contract info interface`](https://developers.stellar.org/docs/tools/cli/stellar-cli#stellar-contract-info-interface).

Each contract function becomes one method. The method takes its inputs as one
object keyed by parameter name, then an optional `MethodOptions`. It returns a
`Promise<contract.AssembledTransaction<Out>>`, where `Out` is the TypeScript
type of the function's output, or `void` when it has none. A function with no
inputs takes only the options, as `increment` does above.

Map each spec type to the TypeScript type of the value that the client accepts
or returns. The CLI prints most of these names with a `soroban_sdk::` prefix:

| Spec type                                    | TypeScript type                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `bool`                                       | `boolean`                                                                            |
| `u32`, `i32`                                 | `number`                                                                             |
| `u64`, `i64`, `u128`, `i128`, `U256`, `I256` | `bigint`                                                                             |
| `Timepoint`, `Duration`                      | `bigint`                                                                             |
| `String`, `Symbol`                           | `string`                                                                             |
| `Bytes`, `BytesN<N>`                         | `Uint8Array`                                                                         |
| `Address`, `MuxedAddress`                    | `string \| Address` as an input, `string` as an output                               |
| `Vec<T>`                                     | `Array<T>`                                                                           |
| `Map<K, V>`                                  | `Map<K, V>` as an input, `Array<[K, V]>` as an output                                |
| `(A, B)`                                     | `[A, B]`                                                                             |
| `Option<T>`                                  | `T \| null`                                                                          |
| `Result<T, E>`                               | `contract.Result<T>`; the error side is `{ message: string }`                        |
| a struct with named fields                   | an object keyed by field name                                                        |
| a tuple struct                               | `[A, B]`                                                                             |
| an enum of integers                          | `number`                                                                             |
| a union                                      | `{ tag: "<case>", values: [...] }`, or `{ tag: "<case>" }` for a case with no values |

For example, a token's `balance` takes an `Address` and returns an `i128`, and
its `transfer` takes two `Address` values and an `i128` and returns nothing. You
only need to describe the methods you call:

<!-- snippet: invoke-a-contract.ts#typed -->

Write the interface by hand for a few methods with simple types. For a contract
with many methods or its own structs and enums,
[generate bindings](/#generating-bindings) with the SDK's CLI instead, or
download them from the **Bindings** tab of the
[Stellar Lab contract explorer](https://developers.stellar.org/docs/tools/lab/smart-contracts/contract-explorer#bindings).
Generated bindings carry every type from the spec, and you regenerate them when
the contract changes.

## Preview a call with simulation

Calling a contract method does not send anything yet: it builds a transaction and
**simulates** it. The RPC server runs the call against the current ledger state
and returns the result without committing anything, so a preview is free and needs
no signature. Read the predicted return value from
[`tx.result`](/reference/contracts-client/#contractassembledtransaction):

<!-- snippet: invoke-a-contract.ts#preview -->

Nothing changed on-chain: simulate again and you get the same answer. A read-only
method (one that does not change state) stops here. `tx.isReadCall` is `true`, and
`tx.result` is your final answer with no signing or fee, because a read touches no
state and needs no authorization. `increment` does change state, so `tx.isReadCall`
is `false` and this is only a preview. To apply it, you sign and send.

## Sign and send to apply it

To apply the state change, sign and send the transaction. The signer is
the [`basicNodeSigner`](/reference/contracts-client/#contractbasicnodesigner) you
passed to the client (a simple Node signer for scripts and tests; a browser app
swaps in a wallet such as Freighter). `signAndSend` submits the transaction and
waits for the network, returning a
[`SentTransaction`](/reference/contracts-client/#contractsenttransaction) whose
`result` is the value the contract returned on-chain:

<!-- snippet: invoke-a-contract.ts#send -->

If a method depends on contract state that has expired, pass `restore: true` in
the method options and simulation will restore it before the call; see
[State Archival](https://developers.stellar.org/docs/learn/encyclopedia/storage/state-archival).

## Give simulation more headroom

Simulation declares the resources it measured as the transaction's limits. If
the call takes a different path on-chain, it can need more CPU instructions
than the simulation measured, and the transaction fails. A **leeway** adds extra
instructions to the declared limit. The network computes the resource fee from
that limit, so a leeway also raises the fee. Use a small value, and only for
calls that need it.

When you build the transaction yourself,
[`prepareTransaction`](/reference/network-rpc/#serverpreparetransactiontx-useupgradedauthoroptions)
takes the same simulation options as
[`simulateTransaction`](/reference/network-rpc/#serversimulatetransactiontx-addlresources-authmode-useupgradedauth):
`addlResources`, `authMode` and `useUpgradedAuth`.

<!-- snippet: invoke-a-contract.ts#leeway-server -->

A `contract.Client` method runs its own simulation with default options. To
simulate with your options, build the call with `simulate: false`, simulate it
yourself, and write the result back:

<!-- snippet: invoke-a-contract.ts#leeway-client -->

If you call `tuned.simulate()` again, for example after you sign
authorization entries, that simulation uses the default options again.

## See why a call failed

When a contract call fails, the RPC server returns **diagnostic events**: a
trace of the calls made and the error the host raised. Each response type keeps
them in a different field.
[`rpc.inspectDiagnosticEvents`](/reference/network-rpc/#rpcinspectdiagnosticevents)
takes a `simulateTransaction`, `sendTransaction` or `getTransaction` response
and returns its events with topics and data as native values, or an empty list
if there are none. This simulates a call to a function the contract does not
have:

<!-- snippet: invoke-a-contract.ts#diagnostics -->

RPC servers return diagnostic events by default, but an operator can turn them
off.

## Put it together

The whole flow as one script. Set `contractId` to your deployed increment
contract's ID (see Prerequisites). The script funds a throwaway source account
with friendbot so it runs end to end. In your app, replace the
`Keypair.random()` and `fundAddress` lines with your existing funded keypair.

<!-- snippet: invoke-a-contract.ts#full -->

You can now read from and write to a deployed contract from JavaScript. Next,
learn to [authorize calls that more than one account must sign](/guides/07-contract-auth/).

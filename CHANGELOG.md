# Changelog

A breaking change will get clearly marked in this log.

## Unreleased

### Added
* `rpc.preflightPayment(server, request)` checks a classic `payment` operation against the current ledger before you sign and submit it. It reports each likely failure as an issue with a machine-readable `code` and a human-readable `fix`. It finds these failures:
  * A missing source or destination account.
  * A missing or unauthorized trustline on either side.
  * A source that cannot pay after its minimum balance and selling liabilities.
  * A destination trustline without room for the amount.
  * A destination that requires a memo under SEP-29.

  It makes one `getLedgerEntries` call. Only an XLM payment to another account also calls `getLatestLedger`, in parallel, for the base reserve. The result is advisory and does not block submission. For contract transfers, use `simulateTransaction()` ([#1929](https://github.com/stellar/js-stellar-sdk/pull/1929)).
* `minimumBalance(accountEntry, baseReserve)` computes an account's minimum XLM balance in stroops, as a `bigint`. The formula is `(2 + numSubEntries + numSponsoring - numSponsored) * baseReserve`. It reads the sponsorship counts from the entry's extension and makes no network calls. Selling liabilities are not part of the minimum balance ([#1929](https://github.com/stellar/js-stellar-sdk/pull/1929)).
* `rpc.inspectDiagnosticEvents()` returns the diagnostic events of a `sendTransaction`, `getTransaction` or `simulateTransaction` response, or of a `getTransactions` entry. It reads the field that each response keeps them in, and returns an empty list when there are none. For `getTransaction` and `getTransactions` it reads the events in `resultMetaXdr` when the deprecated `diagnosticEventsXdr` field is missing or empty. Each event has its `type`, `contractId`, and `topics` and `data` as native values, as `humanizeEvents()` gives them, plus `inSuccessfulContractCall`. The function makes no network calls ([#1917](https://github.com/stellar/js-stellar-sdk/pull/1917)).
* `inspectTransaction()` decodes a `Transaction` or `FeeBumpTransaction` into a typed summary to show before signing. The summary includes the source, memo, fees and each operation, with its Soroban authorization entries and top-level contract call. The function makes no network calls. A part that the SDK cannot decode becomes an `unreadable` node, and the rest of the summary stays complete ([#1881](https://github.com/stellar/js-stellar-sdk/pull/1881)).
* `contract.Client.invoke(client, name, args?, options?)` builds a call to a contract function by its on-chain name, as the function's client method does. It also reaches a function that has no client method because its name is reserved or shared. `args` are always function arguments, never call options. It is a static method, so it takes no name that a contract function could use ([#1875](https://github.com/stellar/js-stellar-sdk/pull/1875)).
* `rpc.Server.getContractMethods()` reports the client method of each function in `clientMethod`, for example `delete_` for `delete`. When `contract.Client` attaches no method, `noMethodReason` says why: `constructor`, `reserved` or `shared` ([#1875](https://github.com/stellar/js-stellar-sdk/pull/1875)).
* `rpc.inspectChargedFees()` reports what a landed transaction declared and was charged, from a `getTransaction` response or a `getTransactions` entry. It gives the total, the inclusion fee, the Soroban resource fee split into non-refundable, refundable and rent, and the refund. It reads the inclusion fee and refund from the fee events in the transaction meta, and makes no network calls ([#1894](https://github.com/stellar/js-stellar-sdk/pull/1894)).
* The `stellar-js generate` CLI and the `stellar-contract-bindings-typescript` plugin accept more of the flags that the native `stellar contract bindings typescript` command has. `--network-passphrase <passphrase>` with `--rpc-url` generates from a network that `--network` does not name. With `--network`, it must match that network's passphrase. `--id <id>` is an alias of `--contract-id`. `--rpc-header "Name: value"` adds one RPC request header and can be repeated ([#1897](https://github.com/stellar/js-stellar-sdk/pull/1897)).
* Bindings generated from `--contract-id` export `networks` from `src/index.ts`, with the contract ID and network passphrase. The key matches the native bindings: `testnet`, `futurenet`, `local` (and the deprecated `standalone`), or `unknown` for any other network. The generated README uses the real contract ID and passphrase. `BindingGenerator.generate()` takes the new optional `contractId` and `networkPassphrase` options for this ([#1897](https://github.com/stellar/js-stellar-sdk/pull/1897)).
* The bindings CLI warns about each contract function without a method in the generated `Client`, because its method name is reserved or shared. The warning names the function and shows the `contract.Client.invoke()` call that still reaches it. `BindingGenerator.generate()` returns these functions in the new `functionDiagnostics` field. The CLI warnings now escape quotes, backslashes, and control, bidi and zero-width characters in function and event names ([#1896](https://github.com/stellar/js-stellar-sdk/pull/1896)).
* `SorobanEvent`: the type of each event that `humanizeEvents()` returns is now exported ([#1931](https://github.com/stellar/js-stellar-sdk/pull/1931)).

### Changed
* Updated the production `smol-toml` dependency from `^1.6.1` to `^1.9.1`. Version 1.9.0 fixes a slow `parse()` that a hostile `stellar.toml` can trigger ([GHSA-r4xh-jqrq-34v2](https://github.com/advisories/GHSA-r4xh-jqrq-34v2)). Some parse errors in a `StellarToml.Resolver.resolve()` rejection have new wording, for example `illegal leading zero` instead of `leading zeroes are not allowed` ([#1887](https://github.com/stellar/js-stellar-sdk/pull/1887)).

### Deprecated
* The `--headers <json>` flag of the `stellar-js generate` CLI and the `stellar-contract-bindings-typescript` plugin is deprecated in favor of `--rpc-header "Name: value"`. It still works, prints a warning, and no longer shows in `--help`. With both, `--rpc-header` wins on the same name ([#1897](https://github.com/stellar/js-stellar-sdk/pull/1897)).

### Fixed
* A `contract.Client` method call, `contract.Client.invoke()` and `rpc.Server.queryContract()` build the map of contract error messages in linear time. Before, the time grew with the square of the number of error cases in the contract spec, and the work blocked the event loop. A spec with 10,900 sparse error codes took about 15 s for each call. The map has the same keys and messages as before ([#1925](https://github.com/stellar/js-stellar-sdk/pull/1925)).
* `scValToNative()` and `humanizeEvents()` keep the error type of an `scvError` that is not a contract error, in the new `errorType` field, for example `"sceStorage"`. Before, `Error(Storage, ExceededLimit)` and `Error(Budget, ExceededLimit)` both became `{ type: "system", code: 5, value: "scecExceededLimit" }`. The `type`, `code` and `value` fields are unchanged, and a contract error is still `{ type: "contract", code }`. Code that compares the whole object, such as a deep equality assertion or a snapshot, now sees the extra field ([#1918](https://github.com/stellar/js-stellar-sdk/pull/1918)).
* `rpc.Server` uses the global `Config.setAllowHttp()` flag when the `allowHttp` option is not set, as `Horizon.Server` and `Federation.Server` do. This also applies to `contract.Client` and `AssembledTransaction`, which create an `rpc.Server` from their `allowHttp` option. Before, RPC refused an `http:` URL unless the option was `true`. An explicit `allowHttp: false` still refuses it, and the error messages stay the same ([#1922](https://github.com/stellar/js-stellar-sdk/pull/1922)).
* XDR encoding and decoding allow 1550 levels of nesting, up from 1500. This covers `toXdr()`, `fromXdr()`, `validateXdr()`, `decodeStream()`, `decodeArray()` and `encodeArray()`. stellar-core accepts transactions with deeply nested Soroban authorization entries that need up to 1503 levels inside a `LedgerCloseMetaBatch`. Before, `LedgerCloseMetaBatch.fromXDR()` threw "max recursion depth 1500 exceeded" for a ledger that held one, and `LedgerCloseMeta.fromXDR()` threw for some of them ([#1902](https://github.com/stellar/js-stellar-sdk/pull/1902)).
* `Spec.parseEvent()` and the `parseEvent()` method of generated bindings no longer return the wrong event with fields dropped. Before, an earlier declaration with the same prefix topics could take an event that a later declaration fits. For example, the data `{ amount, memo }` parsed as `Mint { amount }` when `Mint` came before `MintMemo`, and the topics `[evt, from, to]` parsed as `Evt { from }` when `Evt` came before `EvtTo { from, to }`. Now a declaration whose topics and data have exactly the shape that soroban-sdk emits for it wins over a declaration that fits only loosely:
  * Topics: one topic for each prefix topic and topic-list param.
  * `map`: every key is a symbol that names a data param of the declaration.
  * `vec`: the vec has exactly one element for each data param.
  * Single value with no data params: the data is void.

  When no declaration fits exactly, the first declaration that fits loosely wins, as before, and the extra values are ignored. So older bindings can still read an event from a newer contract version that adds fields, and an event with an undeclared trailing topic, such as the SEP-11 asset topic of SAC events, still parses. If a later declaration declares that trailing topic, the later declaration wins, because the event bytes are the same for both. A `map` declaration no longer matches when a key is missing, except for an `Option`, `()` or `Val` param, because soroban-sdk leaves out only void values. Before, the data `{}` parsed as `Mint` with no `amount` ([#1900](https://github.com/stellar/js-stellar-sdk/pull/1900)).
* The `--headers <json>` flag of the `stellar-js generate` CLI and the `stellar-contract-bindings-typescript` plugin rejects JSON that is not an object of valid header names and string values. Before, a string or an array became headers named `0`, `1` and so on, and an invalid name failed later with a Node error. The error no longer prints the JSON, since it may hold a secret ([#1897](https://github.com/stellar/js-stellar-sdk/pull/1897)).
* `Spec.getFunc()` finds a function when a struct, union, enum or event with the same name comes before it in the spec. `Spec` also finds the type of a UDT value when another entry with the same name comes first. Before, `contract.Client` construction threw "is not a function", and so did `funcArgsToScVals()` and `funcResToNative()`. Encoding or decoding the UDT value threw "failed to parse udt". The error messages for a name that is missing or has no entry of the right kind stay the same ([#1871](https://github.com/stellar/js-stellar-sdk/pull/1871)).
* `WebAuth.verifyChallengeTxThreshold()` no longer adds a stray `"` to the end of its "do not meet threshold" error message ([#1871](https://github.com/stellar/js-stellar-sdk/pull/1871)).
* `rpc.Server.getClaimableBalance()` rejects an ID that contains non-hex characters or more than 72 hex characters with a `TypeError`. Before, it passed the ID to the decoder, which threw an `XdrError`. Every hex ID of 64 to 72 characters works as before ([#1847](https://github.com/stellar/js-stellar-sdk/pull/1847)).
* `Horizon.Server.liquidityPools().liquidityPoolId()` throws its `TypeError` for an ID that is not exactly 64 hex characters. Before, it accepted any string that contained 64 hex characters, for example `"prefix-" + id`. Uppercase IDs are still accepted and sent in lowercase ([#1849](https://github.com/stellar/js-stellar-sdk/pull/1849)).
* Horizon streams update the cursor only from a `paging_token` that is a string. Before, a `paging_token` such as `{"toString":null}` threw an uncaught exception. A token such as `{"a":1}` set the cursor to `[object Object]` for the next reconnect. The stream now sends these records to `onmessage` and keeps the last cursor ([#1870](https://github.com/stellar/js-stellar-sdk/pull/1870)).
* `contract.Client` and the generated bindings attach no method for two contract functions that map to one method name. Examples are `delete` and `delete_` (both `delete_`), and `__` and `___` (both `_unnamed`). Before, the later function took the name, so a call to the earlier one went to the later one. The contract's other functions work as before, and no client or RPC helper throws for these specs. `contract.Client.invoke()` and `rpc.Server.queryContract()` call each function by its on-chain name, and `getContractMethods()` lists both with `noMethodReason: "shared"`. When a function name appears twice in a spec, the client uses the first declaration, as before. Generated bindings now write only that declaration. Before, they wrote a duplicate `fromJson` key, which TypeScript rejects ([#1875](https://github.com/stellar/js-stellar-sdk/pull/1875)).
* `contract.Client` and the generated bindings no longer attach a contract function whose method name is reserved. The reserved names are `spec`, `options`, `txFromJson`, `txFromJSON`, `txFromXDR`, `then`, `toJSON`, and the `Object.prototype` names such as `toString` or `__proto__`. In generated bindings, `fromJson` and `fromJSON` are reserved too. The client member keeps its value, and the contract's other functions work as before. Before, the function replaced the member. For example, `txFromXDR()` built a call to the contract function. A `then` function made `await Client.from()` call the contract. The `await` then never resolved, or it rejected with an argument error. `JSON.stringify(client)` called a `toJSON` function, and `__proto__` changed the client's prototype. A call to such a name now reaches the client member, not the contract. For example, `client.toString()` returns `"[object Object]"` with no error, and `client.options()` throws because `options` is not a function. To call the contract function, use `contract.Client.invoke(client, "toString", args)`, or `rpc.Server.queryContract()` for a read ([#1875](https://github.com/stellar/js-stellar-sdk/pull/1875)).
* `rpc.Server.queryContract()` no longer reads call options from `args` for a function with no inputs. Before, `args` such as `{ contractId, method }` replaced the call's options. The query then simulated another function or another contract, and decoded the result with the requested function's return type. `null` args now mean no arguments, so a function with inputs throws the local "Missing field" error. Before, the call was sent with no arguments and failed only in simulation ([#1875](https://github.com/stellar/js-stellar-sdk/pull/1875)).
* `StellarToml.Resolver.resolve()` strips trailing `/` and `\` from the domain in linear time. Before, a long run of separators followed by another character took quadratic time and blocked the event loop. For example, 100,000 slashes followed by `x` took about 4 s before the call rejected with `Invalid domain`. The result is the same for every input ([#1923](https://github.com/stellar/js-stellar-sdk/pull/1923)).
* The `Invalid domain` error of `StellarToml.Resolver.resolve()` shows at most the first 256 characters of a domain, followed by `…`. Before, it showed the full input, so a hostile domain made an error message of any size. A domain of 256 characters or fewer shows in full, as before ([#1923](https://github.com/stellar/js-stellar-sdk/pull/1923)).

## [v17.4.0](https://github.com/stellar/js-stellar-sdk/compare/v17.3.0...v17.4.0)

### Added
* `rpc.Server.queryEvents()` fetches one page of events with the new `queryEvents` RPC method. Only the archival RPC node serves it, and it is in beta. A request is a ledger range query or a cursor continuation, and filter topics can be `ScVal`s. `rpc.Api.isQueryEventsError()` narrows its typed errors, and `rpc.parseRawQueryEvents()` parses a raw response from `_queryEvents()`. `getEvents()` is unchanged ([#1839](https://github.com/stellar/js-stellar-sdk/pull/1839)).

### Fixed
* `Operation.toXdrPrice()` throws "price must be positive" for a `{n, d}` price whose `n` is `0`. Before, it returned a zero price, which the network rejects as malformed. This affects `manageSellOffer()`, `manageBuyOffer()`, `createPassiveSellOffer()` and `liquidityPoolDeposit()`. A zero price in number or string form already threw ([#1843](https://github.com/stellar/js-stellar-sdk/pull/1843)).

## [v17.3.0](https://github.com/stellar/js-stellar-sdk/compare/v17.2.1...v17.3.0)

### Added
* CAP-84 muxed contract (`W…`) addresses. `StrKey` adds `encodeMuxedContract()`, `decodeMuxedContract()` and `isValidMuxedContract()`. `Address` adds the `muxedContract` type and `Address.muxedContract()`. The new `encodeMuxedContractAddress()` builds a `W…` address from a `C…` address and an ID. `extractBaseAddress()` also accepts a `C…` address, which it returns unchanged, and a `W…` address, for which it returns the base `C…` address. `TransactionBuilder.addSacTransferOperation()` accepts a `W…` destination ([#1811](https://github.com/stellar/js-stellar-sdk/pull/1811)).
* Horizon `contract_credited` effects (`ContractCredited`) have optional `contract_muxed` and `contract_muxed_id` fields. Horizon sets them when a Stellar Asset Contract `transfer` or `mint` sends to a muxed contract (`W…`) address. `contract_muxed_id` is a decimal string ([#1836](https://github.com/stellar/js-stellar-sdk/pull/1836), [stellar-horizon#237](https://github.com/stellar/stellar-horizon/pull/237)).
* The XDR types are regenerated from stellar-xdr with CAP-84, CAP-87 and CAP-88 enabled. `xdr.ScAddress` adds the `scAddressTypeMuxedContract` arm and `xdr.MuxedContract`. `xdr.ContractCostType` adds the ML-DSA cost types, from `mlDsa44DecodeVerifyingKey` to `verifyMlDsa87Sig`. `xdr.StellarValueType` adds `stellarValueSignedMs` and `stellarValueEmptyTxSetMs`, with `xdr.StellarValueSignedMsValue` and `xdr.StellarValueProposedMsValue`. The new `SC_SPEC_TYPE_NAME_LIMIT` constant (1024) raises the limit on contract spec type names from 60. Code that switches over these unions with an exhaustive check must handle the new arms ([#1795](https://github.com/stellar/js-stellar-sdk/pull/1795), [#1796](https://github.com/stellar/js-stellar-sdk/pull/1796), [#1797](https://github.com/stellar/js-stellar-sdk/pull/1797)).

### Changed
* `inSuccessfulContractCall` on `rpc.Api.EventResponse` and `rpc.Api.RawEventResponse` is optional and deprecated, because newer RPC servers no longer return it from `getEvents` ([#1836](https://github.com/stellar/js-stellar-sdk/pull/1836), [stellar-rpc#1050](https://github.com/stellar/stellar-rpc/pull/1050)). With such a server it is `undefined`. Code that uses it as a `boolean` can fail to compile under `strict`. The field will be removed no earlier than v19.0.0.
* The `rpc.Server` constructor throws when `timeout` is not `0` or a whole number of milliseconds up to 2147483647. Examples are `NaN`, a negative number or a fraction. Before, it accepted any value and ignored it. The CLI's `--timeout` flag has the same upper limit ([#1802](https://github.com/stellar/js-stellar-sdk/pull/1802)).
* `StellarToml.Resolver.resolve()` rejects before the request when `allowedRedirects` is not 0 or a whole number up to `Number.MAX_SAFE_INTEGER`. Before, it passed the value to the HTTP client. In Node, the Fetch build followed redirects without limit for `NaN`, and both builds did so for `Infinity` ([#1809](https://github.com/stellar/js-stellar-sdk/pull/1809)).
* `TransactionBuilder.setTimeout()` now throws "timeout ends before min_time" when a positive timeout ends before an existing `minTime`. Before, it built a transaction with `minTime` after `maxTime`, which is never valid ([#1781](https://github.com/stellar/js-stellar-sdk/pull/1781)).
* When you set `maxRedirects` or `maxContentLength`, the Fetch client rejects a successful response whose body is not valid UTF-8, with "Response body is not valid UTF-8". Before, it replaced the invalid bytes with U+FFFD and returned the result. The client still ignores the `charset` of `Content-Type`, because a stellar.toml file and a federation response must be UTF-8. A non-2xx response still rejects with its HTTP error ([#1804](https://github.com/stellar/js-stellar-sdk/pull/1804)).
* `Federation.Server.createForDomain()` and `Federation.Server.resolve()` reject a `FEDERATION_SERVER` URL from `stellar.toml` that has a user name or password, or a scheme other than `http:` or `https:`, even when `allowHttp` is set. The SDK does not check the host, so a URL can point to a private or local address, such as `https://10.0.0.5`. A server-side application that resolves untrusted addresses must filter the hosts it connects to. When `allowedRedirects` is set, redirect targets are not checked. The `Federation.Server` constructor does not check the URL that you pass to it ([#1809](https://github.com/stellar/js-stellar-sdk/pull/1809)).
* Contract clients reject a muxed (`M…` or `W…`) address for an `Address` parameter; pass it to a `MuxedAddress` parameter instead. `authorizeEntry()`, `authorizeInvocation()` and `buildWithDelegatesEntry()` reject a muxed signer or delegate address. `rpc.Server.getContractData()` rejects a muxed owner and a key that contains a muxed address. `rpc.Server.getAssetBalance()` and `getSACBalance()` reject a muxed address, since balances are held by the base address. Before, each of these built a request that the network rejects or can never match ([#1811](https://github.com/stellar/js-stellar-sdk/pull/1811), [#1835](https://github.com/stellar/js-stellar-sdk/pull/1835)).
* `nativeToScVal()` and `Spec.nativeToScVal()` throw a `TypeError` for a function value. Before, they called the function and converted its result. To keep the old result, call the function and pass its return value. `Spec` also treats a struct field named like an inherited `Object.prototype` function as missing when the value does not set it. Examples are `toString` and `constructor`. Before, contract clients encoded that field from the inherited function, for example `toString` as `"[object Undefined]"` ([#1834](https://github.com/stellar/js-stellar-sdk/pull/1834)).

### Fixed
* `toJson()` on a `MuxedEd25519Account`, or on an `ScAddress` that holds one, throws when the ID is outside the uint64 range. Before, it wrapped the ID, so `-1n` gave an `M…` address with ID 2^64 - 1 and `2n ** 64n` gave one with ID 0. `toXdr()` already threw for these IDs ([#1811](https://github.com/stellar/js-stellar-sdk/pull/1811)).
* `CallBuilder.stream()` passes an event that it cannot parse to `onerror` and keeps the stream open. `onerror` gets a `MessageEvent` of type `"error"` whose `data` is the parse error. The stream moves its cursor to the event's SSE `id`, so a reconnect does not get the event again. An `onerror` handler that closes the stream now also closes it on such an event. Before, the event listener threw the error as an uncaught exception, which stops a Node.js process that has no handler for it ([#1806](https://github.com/stellar/js-stellar-sdk/pull/1806)).
* Horizon records no longer get a link method whose name is `then`, `toJSON`, `paging_token`, `_links` or the name of an `Object.prototype` property, such as `__proto__` or `constructor`. The link stays in `_links`. Before, a `then` link made `call()` hang while it sent requests in a loop. A `toJSON` link made `JSON.stringify()` return `{}` and send a request. A `__proto__` link changed the record's prototype. A `paging_token` link made `stream()` reconnect with the link function's source code as its cursor. A `_links` link replaced `_links` with a function, so each link method after it threw ([#1806](https://github.com/stellar/js-stellar-sdk/pull/1806)).
* `scValToNative()` throws a `TypeError` when two keys of an `scvMap` convert to the same object property, such as `u32 1` and `symbol "1"`. It previously kept only the last entry. Maps whose keys all convert to distinct properties decode as before. Because any contract can emit such a map, `humanizeEvents()` and contract-client decoding of `Val`-typed values can now throw on data read from the network ([#1778](https://github.com/stellar/js-stellar-sdk/pull/1778)).
* Templated Horizon `_links` functions now resolve a relative `href` the same way non-templated links do. They previously threw `TypeError: Invalid URL` ([#1771](https://github.com/stellar/js-stellar-sdk/pull/1771)).
* `MuxedAccount`, `encodeMuxedAccount()` and `Keypair.xdrMuxedAccount()` accept an ID only as decimal digits. `MuxedAccount` returns the ID in canonical form from `id()`. Before, any string that `BigInt()` accepts passed, such as `"0x10"`, `" 16 "` or `""`. `id()` returned that string as typed, so two objects for the same M-address could report different IDs, and an empty string silently became ID 0. An ID string longer than 22 characters is now rejected before it is parsed, so a very long string no longer costs CPU time and memory ([#1780](https://github.com/stellar/js-stellar-sdk/pull/1780)).
* `Operation.manageSellOffer()` and `Operation.manageBuyOffer()` accept `offerId` only as a non-negative safe integer, a non-negative bigint, or a string of decimal digits, up to the int64 maximum. `Operation.revokeOfferSponsorship()` applies the same rule, and now also accepts a number or a bigint `offerId`, such as the `offerId` of a decoded `LedgerKeyOffer`. Before, a number above 2^53 - 1 was rounded and could name a different offer. An empty string meant offer 0, and a negative ID built an operation that the network rejects. An `offerId` string longer than 22 characters is now rejected before it is parsed ([#1780](https://github.com/stellar/js-stellar-sdk/pull/1780)).
* `TransactionBuilder.setTimeout(TimeoutInfinite)` keeps an existing `minTime`. Before, it reset both time bounds to 0, so a transaction meant to become valid later was valid at once ([#1781](https://github.com/stellar/js-stellar-sdk/pull/1781)).
* `new Asset(code, issuer)` keeps an issued asset's code as given. It previously changed every spelling of `xlm` to `XLM`, even when an issuer was present. As a result, `Asset.fromOperation()` and `transaction.operations` showed `XLM:G…` for an operation on `xlm:G…`. Encoding the decoded asset again also changed its bytes. An asset built as `new Asset("xlm", issuer)` now encodes `xlm`, so its contract ID changes. To keep the old asset, pass `XLM` ([#1784](https://github.com/stellar/js-stellar-sdk/pull/1784)).
* `Transaction` and `FeeBumpTransaction` now decode their own copy of a `TransactionEnvelope` object passed to the constructor, to `TransactionBuilder.fromXdr()` or from `TransactionBuilder.build()`. Before, they kept the caller's object. A later change to that object altered what `hash()`, `sign()` and `toXdr()` used, but not always what `operations` showed. An envelope that cannot be encoded, such as one with more than 100 operations, now fails in the constructor and in `TransactionBuilder.build()`, not later in `toXdr()` or `sign()` ([#1784](https://github.com/stellar/js-stellar-sdk/pull/1784)).
* `WebAuth.readChallengeTx()`, `verifyChallengeTxSigners()` and `verifyChallengeTxThreshold()` throw an `InvalidChallengeError` when a challenge's `client_domain` operation has no source account. SEP-10 requires that source to be the client domain's signing key. The verifiers previously skipped the client domain signature check for such a challenge. ([#1788](https://github.com/stellar/js-stellar-sdk/pull/1788))
* `WebAuth.buildChallengeTx()` throws when `clientSigningKey` is the server's public key. `WebAuth.readChallengeTx()`, `verifyChallengeTxSigners()` and `verifyChallengeTxThreshold()` throw `InvalidChallengeError` when the `client_domain` operation's source account is the server account. The server signature previously also counted as the client domain signature, and `verifyChallengeTxSigners()` could leave a valid client signer out of its result. ([#1791](https://github.com/stellar/js-stellar-sdk/pull/1791))
* In Node, when `maxRedirects` is set, the Fetch client rejects a redirect to a URL that is not `http:` or `https:`. It also rejects a redirect from `https:` to `http:`. Before, it followed both. For example, `StellarToml.Resolver.resolve()` with `allowedRedirects` returned the content of a `data:` URL. When a redirect changes the method to GET, the client now also removes the `Content-Encoding`, `Content-Language`, `Content-Location` and `Content-Range` headers. ([#1799](https://github.com/stellar/js-stellar-sdk/pull/1799))
* `rpc.Server` now applies its `timeout` option to each request. Before, the option was ignored, so a request to a server that did not answer stayed pending. This also fixes the `--timeout` flag of the bindings CLI, which had no effect ([#1802](https://github.com/stellar/js-stellar-sdk/pull/1802)).
* The Fetch client sends `params` when the URL has a `#` fragment. Before, it added them after the fragment, so the server did not receive them. When there are `params`, the fragment is now left out of the request URL, as in the Axios build ([#1804](https://github.com/stellar/js-stellar-sdk/pull/1804)).
* In Node, when `maxRedirects` is set, the Fetch client keeps only a safe set of headers on a redirect to another origin: `Accept`, `Accept-Encoding`, `Accept-Language`, `Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Language`, `Content-Location`, `Content-Range`, `User-Agent`, `Range`, `Cache-Control`, `Pragma`, the `If-*` conditional headers, `X-Client-Name`, `X-Client-Version`, `X-App-Name` and `X-App-Version`. Other custom headers, such as `traceparent`, are dropped too. An `http:` to `https:` redirect on the same host counts as another origin. Before, the client removed only `Authorization`, `Proxy-Authorization` and `Cookie`. Other credential headers, such as the Horizon `authToken` (`X-Auth-Token`) or an API key in `headers`, reached the new origin. A redirect to the same origin keeps all headers ([#1814](https://github.com/stellar/js-stellar-sdk/pull/1814)).
* `AssembledTransaction.sign()` and `signAndSend()` keep the fee from simulation. Before, they added the Soroban resource fee to the fee a second time, which raised the inclusion fee bid. The automatic footprint restore now uses the `fee` option (or `BASE_FEE`) as the inclusion fee. Before, it used the restore's resource fee as the inclusion fee and ignored `fee`. Set `fee` to bid more during surge pricing. `restoreFootprint()` still accepts `minResourceFee` but does not use it ([#1808](https://github.com/stellar/js-stellar-sdk/pull/1808)).
* Contract client `MuxedAddress` parameters accept an `Address` object, as their `string | Address` type says. Before, they threw "was not address, but value was Address" ([#1811](https://github.com/stellar/js-stellar-sdk/pull/1811)).
* `TransactionBuilder.build()` throws for a Soroban transaction that has a muxed `M…` source account, on the transaction or on an operation, or that has a memo. `addSacTransferOperation()` throws as soon as it is called on a builder with a muxed source. The network rejects all of these, so the transaction could never succeed ([#1811](https://github.com/stellar/js-stellar-sdk/pull/1811), [#1835](https://github.com/stellar/js-stellar-sdk/pull/1835)).
* In Node, and in the Fetch build in a browser, `Federation.Server` no longer follows redirects. Before, it followed up to 21 redirects in the Axios build and up to 20 in the Fetch build, although the v15.1.0 entry for #1390 listed a redirect guard for it. The Axios build in a browser, and both builds in React Native, still follow redirects, because XHR follows them itself. To follow redirects, set the new `allowedRedirects` option, as for `StellarToml.Resolver.resolve()`. `createForDomain()` and `resolve()` also apply it to the `stellar.toml` request. The constructor, `createForDomain()` and `resolve()` throw when `allowedRedirects` is not 0 or a whole number up to `Number.MAX_SAFE_INTEGER`, such as `NaN`, `Infinity`, `-1`, `1.5` or `2 ** 54` ([#1809](https://github.com/stellar/js-stellar-sdk/pull/1809)).
* `Spec.parseEvent()` matches a `map` event declaration only when the event data is an `scvMap`, and a `vec` declaration only when the data is an `scvVec`. Otherwise it tries the next declaration. Before, it treated other data as an empty map or vec. A `map` declaration then matched without its data params, so a single-value event declared later never matched. For example, a mint event with `i128` data was returned as the map-format `Mint` without its `amount`, in place of `MintWithAmountOnly`. The generated bindings' event parsing method calls `Spec.parseEvent()`, so it has the same fix ([#1817](https://github.com/stellar/js-stellar-sdk/pull/1817)).
* `TransactionBuilder.build()`, `TransactionBuilder.cloneFrom()`, `TransactionBuilder.buildFeeBumpTransaction()` and `rpc.assembleTransaction()` throw when a Soroban `resourceFee` is below 0 or above 2^50. Before, a negative value raised the fee in `cloneFrom()` and `assembleTransaction()`, and `build()` made a transaction that the network rejects. When the `resourceFee` equals the fee, `cloneFrom()` and `assembleTransaction()` now use an inclusion fee of 0. Before, they counted the resource fee twice, so `AssembledTransaction.sign()` with `fee: "0"` signed 2 × the resource fee ([#1832](https://github.com/stellar/js-stellar-sdk/pull/1832)).
* `authorizeEntry()` replaces the other signatures of a `SOROBAN_CREDENTIALS_ADDRESS_WITH_DELEGATES` entry with `scvVoid` when `validUntilLedgerSeq` differs from a non-zero stored expiration. The top-level account and all delegates sign one payload that includes the expiration. Before, the call changed the stored expiration and kept the other signatures, which then did not verify. `checkAuthEntryReadiness()` now lists those signers in `unsignedBy`. When the stored expiration is 0, as simulation returns, `authorizeEntry()` keeps an ed25519 signature on another node only when it verifies at `validUntilLedgerSeq`. It keeps a custom signature as it is. `AssembledTransaction.signAuthEntries()` keeps the stored expiration of a `SOROBAN_CREDENTIALS_ADDRESS_WITH_DELEGATES` entry by default while it lies within the next 100 ledgers. So delegates that signed first keep their signatures. Every other entry gets the latest ledger + 100, as before. An explicit `expiration` still applies to every entry ([#1830](https://github.com/stellar/js-stellar-sdk/pull/1830)).
* The docs of the generated `.value` getter on `string<N>` union arms (`xdr.Memo` `memoText`, and `xdr.ScVal` `scvString`, `scvSymbol` and `scvExecutableTag`) now say that it decodes leniently: bytes that are not valid UTF-8 become U+FFFD, so a value rebuilt from `.value` can have different bytes. The arm field (`.text`, `.str`, `.sym`, `.executableTag`) keeps the bytes. The docs of `XdrString` and `Memo.text()` now say that a lone surrogate in a JS string encodes as U+FFFD with no error. The `XdrString` header comment also said that `toString()` renders the SEP-0051 escape form. That form comes from `toJson()` ([#1824](https://github.com/stellar/js-stellar-sdk/pull/1824)).
* The SDK throws "Expected at most one 'contractspecv0' section in wasm, found <n>" when a Wasm has more than one `contractspecv0` custom section. Empty sections count. This applies to `contract.Spec.fromWasm()`, to `contract.Client.fromWasm()`, `fromWasmHash()`, `from()` and `deploy()`, to `BindingGenerator.fromWasm()`, `fromWasmHash()` and `fromContractId()`, and to the bindings CLI. Before, the SDK used the first non-empty section and ignored the others. Other tools can read a different section, so they could show a different contract interface. SEP-48 stores the interface in one section. A section name with a leading byte-order mark no longer counts as `contractspecv0`, which matches wasmparser-based tools ([#1827](https://github.com/stellar/js-stellar-sdk/pull/1827)).

## [v17.2.1](https://github.com/stellar/js-stellar-sdk/compare/v17.2.0...v17.2.1)

### Fixed
* `Asset.compare()` orders two assets with the same code by their issuers' key bytes, as stellar-core does, instead of by the `G…` strkey text. The two orders can differ, so `getLiquidityPoolId()` and `new LiquidityPoolAsset()` rejected some valid asset pairs as out of order ([#1766](https://github.com/stellar/js-stellar-sdk/pull/1766)).
* `scvSortedMap()` and `nativeToScVal()` now sort map keys in the order the Soroban host requires: by ScVal type, then by value. They previously compared the keys' native string forms, so address, bytes, and mixed-type keys could come out in an order the host rejects. A plain object's keys are now sorted after conversion, so `{ 10: …, 9: … }` with `u32` keys becomes `[9, 10]`. Maps that mix key types change order: `scvString` keys now come before `scvSymbol` keys, whatever their names ([#1766](https://github.com/stellar/js-stellar-sdk/pull/1766)).

## [v17.2.0](https://github.com/stellar/js-stellar-sdk/compare/v17.1.0...v17.2.0)

### Added
* A `stellar-contract-bindings-typescript` binary implementing the [Stellar CLI plugin convention](https://developers.stellar.org/docs/tools/cli/plugins), reachable as `stellar contract bindings typescript`. It delegates to `stellar-js generate`. The package also adds a `stellar-sdk` binary, an alias for `stellar-js` ([#1738](https://github.com/stellar/js-stellar-sdk/pull/1738)).

### Fixed
* `AssembledTransaction.signAuthEntries()` forwards a wallet's returned `signerAddress` to the default authorizer, so a classic-multisig signature made by a key other than the account being authorized is no longer rejected ([#1681](https://github.com/stellar/js-stellar-sdk/issues/1681)). A muxed `M…` `signerAddress` resolves to its base account; `null` or an empty string counts as omitted, and any other value that is not an account address is rejected by name. A custom `authorizeEntry` still receives raw bytes. A wallet that returns a `signerAddress` other than the key it signed with now fails with "signature doesn't match payload" instead of having the value ignored ([#1744](https://github.com/stellar/js-stellar-sdk/pull/1744)).
* `AssembledTransaction.signAuthEntries()` throws `NoSignatureNeeded` when it matched no auth entry, instead of returning as if it had signed ([#1681](https://github.com/stellar/js-stellar-sdk/issues/1681), [#1610](https://github.com/stellar/js-stellar-sdk/issues/1610)). A custom `authorizeEntry` skips the pre-flight check that reports this for the default authorizer, so a wrong `address` was silent there. When `address` came from its `publicKey` default, the error says so. Every call that signs at least one entry is unaffected ([#1743](https://github.com/stellar/js-stellar-sdk/pull/1743)).
* `authorizeEntry` verifies a bare-`Uint8Array` signing callback against `forAddress` when one is given, rather than always against the entry's top-level credential address. A valid CAP-71 delegate signature was previously rejected with `signature doesn't match payload` ([#1683](https://github.com/stellar/js-stellar-sdk/issues/1683), [#1742](https://github.com/stellar/js-stellar-sdk/pull/1742)). For every signer form, a `forAddress` that names no credential node is now rejected before the signer runs, rather than after.
* `authorizeEntry` throws a `TypeError` naming `signatureScVal` when the address it would verify against is a contract, instead of StrKey's `invalid version byte` ([#1742](https://github.com/stellar/js-stellar-sdk/pull/1742)).
* `AssembledTransaction.needsNonInvokerSigningBy()` walks CAP-71 delegate trees: it also lists the unsigned delegates under a contract account, even when the account itself has signed, and with `includeAlreadySigned` it lists every delegate under a contract account ([#1655](https://github.com/stellar/js-stellar-sdk/issues/1655), [#1747](https://github.com/stellar/js-stellar-sdk/pull/1747)). `signAuthEntries()` still signs top-level addresses only, and names an unsigned delegate passed as `address`. `sign()` and `signAndSend()` now also reject an unsigned `G…` delegate under a contract account, whether or not the account has signed. This assumes every listed delegate must sign, so it can reject a transaction the network would accept when `__check_auth` uses only some of them. Pass `ignoreContractDelegates` to either method to skip that check for delegates under contract accounts; `G…` addresses are still checked.

## [v17.1.0](https://github.com/stellar/js-stellar-sdk/compare/v17.0.1...v17.1.0)

### Changed
* `HorizonApi.Predicate` gains the `unconditional` and `abs_before_epoch` fields it previously omitted, so the type now describes every predicate Horizon serves ([#1701](https://github.com/stellar/js-stellar-sdk/pull/1701)). It stays an `interface`, so declaration merging still works. One case does break at compile time: a consumer who already augmented the namespace to declare `unconditional` or `abs_before_epoch` with a different type than the SDK now uses gets `TS2717` and must drop that part of their augmentation.
* Updated the production `axios` dependency from `1.18.0` to `1.20.0` ([#1712](https://github.com/stellar/js-stellar-sdk/pull/1712)).

### Added
- `getClaimableBalanceIdFromResult(result, opIndex)`: reads the claimable balance ID created by a `CreateClaimableBalance` operation out of a submitted transaction's `xdr.TransactionResult`, unwrapping a fee bump when there is one. It returns the same 72-character hex form as `Transaction.getClaimableBalanceId(opIndex)`, which derives the ID before submission; use this one when you only have the result. Horizon's `result_xdr` is base64, so decode it first with `xdr.TransactionResult.fromXdr(result_xdr, "base64")`, while `rpc.Server.getTransaction` already returns a parsed `resultXdr`. It throws a `RangeError` for an out-of-range `opIndex`, and a `TypeError` when `result` is not a transaction result, when the transaction failed, or when the operation at `opIndex` is not a successful `CreateClaimableBalance` ([#1719](https://github.com/stellar/js-stellar-sdk/pull/1719)).

### Fixed
* Generated TypeScript bindings keep the raw spec name for a function parameter or struct field that is a reserved word or not a valid identifier, instead of renaming it: since [#1345](https://github.com/stellar/js-stellar-sdk/pull/1345) a parameter `new` was typed as `new_` while the runtime read `new`, so the typed call threw `Missing field new`, and a typed struct read of a renamed field was `undefined`. Methods and `deploy` now take a single `args` object, `set(args: { new: number }, options?)`; call sites are unchanged, callers who used a renamed key switch to the raw name (`new_` to `new`, `_1st` to `args["1st"]`), method names still get the trailing `_`, and a `__constructor` with no inputs now generates `deploy(null, options)` instead of `deploy(options)` ([#1733](https://github.com/stellar/js-stellar-sdk/pull/1733)).
* Horizon call builders now confine a resource identifier to one URL path segment, so a `/` in it no longer opens a new segment. An identifier that is empty, `.`, `..`, or not a `string`/`number`/`bigint` throws a `TypeError` instead of re-pointing the request at a different endpoint — `accountId("")` previously reached the collection endpoint and returned a page of records, and `accountId([".."])` resolved to the server root. Affects `accountId()`, `transaction()`, `operation()`, `offer()`, `claimableBalance()`, `ledger()`, `liquidityPoolId()`, `loadAccount()` and the `for*()` neighbor filters; `liquidityPoolId()` was reachable the same way because its hex check is unanchored, which is tracked separately in [#1703](https://github.com/stellar/js-stellar-sdk/issues/1703). A decimal `number` or `bigint` identifier still works, and well-formed identifiers are unaffected, since no valid Stellar identifier contains `/`, `.`, `?` or `#` ([#1702](https://github.com/stellar/js-stellar-sdk/pull/1702)).
* These `TypeError`s are thrown synchronously from `call()` and `stream()` rather than as a rejected promise, which matches the existing `Too many filters specified` error, so a caller that only attaches `.catch()` needs a `try`/`catch`. Three cases sit outside that, all unchanged by this release: `loadAccount()` is `async`, so it rejects and `.catch()` does work; `liquidityPools().liquidityPoolId()` throws from the builder method; and `ledgers().ledger()` with the `forLedger()` filters coerce the sequence with `toString()` first, so a nullish sequence throws there rather than reaching this guard ([#1702](https://github.com/stellar/js-stellar-sdk/pull/1702)).
* Templated Horizon `_links` functions now apply the call builders' path-segment guard to a path variable. One that is empty, `.`, `..`, or not a `string`/`number`/`bigint` throws a `TypeError` instead of re-pointing the request at a different endpoint: `account.data({ key: ".." })` previously requested the account endpoint, not the data endpoint. Query values are unaffected. `AccountResponse.data()` and the `server.root()` links both take the path variable through an option TypeScript does not declare, so no call that compiles today changes behavior ([#1718](https://github.com/stellar/js-stellar-sdk/pull/1718)).
* `StellarToml.Resolver.resolve()` now validates the domain and throws `Invalid domain` before making a request ([#1720](https://github.com/stellar/js-stellar-sdk/pull/1720)). It previously put the string straight into the URL, so some inputs reached a different host, or a different path, than the caller named. A domain must be a plain host name with an optional port: credentials and an embedded `/`, `?`, `#` or `\` are rejected, as is an empty domain. Surrounding whitespace and a trailing `/` are stripped rather than rejected, so input that worked before keeps working. Host names, IP literals, IPv6 literals, and ports still work, but the request URL is normalized, so `ACME.com` is requested as `acme.com`.
* `Asset.fromOperation` preserves the `assetTypeCreditAlphanum12` union arm even when the decoded code is four characters or shorter, instead of re-deriving the arm from code length. Such an asset now re-encodes to the same XDR bytes it was decoded from, and its `getAssetType()`, `contractId()`, `equals()`, and `Asset.compare()` results reflect the alphanum12 arm. `equals()` now also compares the asset type, so a decoded short-code alphanum12 asset is no longer equal to the alphanum4 asset with the same code and issuer. User-constructed assets are unaffected: `new Asset(code, issuer)` still derives the type from code length ([#1584](https://github.com/stellar/js-stellar-sdk/issues/1584)).
* `rpc.Server.getContractData` no longer reports a transport failure as a missing entry. It previously caught every error from the ledger lookup and rethrew `{ code: 404 }`, so a 429, a 5xx, or a network error looked the same as an absent entry. Those errors now propagate untouched, and only a lookup that returns no entry throws the `404`-shaped error, whose shape is unchanged ([#1679](https://github.com/stellar/js-stellar-sdk/pull/1679)).

## [v17.0.1](https://github.com/stellar/js-stellar-sdk/compare/v17.0.0...v17.0.1)

### Added
- Every v16 XDR-acronym method spelling works again as a deprecated alias of its v17 name, easing migration. `toXDR()` / `fromXDR()` come back on `xdr.*` values (plus the static `validateXDR()`) and on `Transaction` / `FeeBumpTransaction`, `TransactionBuilder`, `contract.AssembledTransaction`, `Claimant`, and `SorobanDataBuilder`; `toXDRObject()` / `fromXDRObject()` come back on `Asset` (including `toChangeTrustXDRObject()` / `toTrustLineXDRObject()`), `Memo`, `Operation`, `Claimant`, `MuxedAccount`, `LiquidityPoolAsset`, and `LiquidityPoolId`. The aliases delegate to the v17 methods and keep their semantics: on `xdr.*` values, `toXDR()` returns a `Uint8Array` (not a `Buffer`) and `fromXDR()` requires a format for string input; the wrapper-class aliases behave as they did in v16. `toXdrObject()` / `fromXdrObject()` on `xdr.*` values are net-new methods with no legacy spelling, so they get no alias ([#1690](https://github.com/stellar/js-stellar-sdk/pull/1690)).

### Fixed
* The type-generic `xdr` helpers — `encodeArray`, `decodeArray`, `decodeStream` and the `fromXdr` / `validateXdr` / `fromJson` statics — now throw a `TypeError` naming the helper and the argument when it has no static schema, such as an `Int64`/`Uint32` shim or an abstract base ([#1682](https://github.com/stellar/js-stellar-sdk/pull/1682)). `xdr.encodeArray(xdr.Uint32, [1])` previously threw `TypeError: v.toXdrObject is not a function`, and on an empty list returned a valid-looking 4-byte count. The four decode paths also name a missing `static fromXdrObject`, which only they need. Valid types are unaffected.
* `xdr.Int32`, `xdr.Uint32`, `xdr.Int64` and `xdr.Uint64` report their XDR type name from `.name`, instead of the internal `"Shim"` ([#1682](https://github.com/stellar/js-stellar-sdk/pull/1682)).
* `BytesValue#toString()` on the named byte aliases (`Hash`, `Signature`, `AssetCode4`, `AssetCode12`, `PoolId`, `ContractId`, …) now returns the class's declared encoding instead of base64 for every wrapper: `new xdr.AssetCode4("KHL1").toString()` is now `"KHL1"`, was `"S0hMMQ=="`. Use `.toXdr("base64")` for the wire form ([#1689](https://github.com/stellar/js-stellar-sdk/pull/1689)).

## [v17.0.0](https://github.com/stellar/js-stellar-sdk/compare/v16.2.0...v17.0.0)

### Breaking Changes
* `engines.node` is now `>=22.12.0`, up from `>=22.0.0`. The CommonJS build `require()`s ESM-only dependencies, and `require(esm)` is only unflagged from Node 22.12.0, so on Node 22.0–22.11 `require("@stellar/stellar-sdk")` fails with `ERR_REQUIRE_ESM`. Installing on one of those versions now produces an `EBADENGINE` warning instead of a package that cannot be required. Nothing changes for ESM consumers, or on Node 22.12 and later ([#1667](https://github.com/stellar/js-stellar-sdk/pull/1667)).
* Public APIs use `Uint8Array` instead of Node's `Buffer` ([#1457](https://github.com/stellar/js-stellar-sdk/issues/1457)). Methods that returned `Buffer` (e.g. `hash()`, `Keypair`'s `sign`/`rawPublicKey`/`rawSecretKey`, `StrKey.decode*`, `Transaction.hash()`, `rpc.Server.getContractWasmByHash`, `getLiquidityPoolId()`, `AuthEntrySignature.signature`, and the signing payload passed *to* a `SigningCallback`) now return a plain `Uint8Array`, so Buffer-only conveniences like `.toString("hex")` and `.equals()` on results must be replaced — see [`docs/migration/uint8array-migration.md`](./docs/migration/uint8array-migration.md) for method-by-method recipes. Byte inputs still accept `Buffer` (it's a `Uint8Array` subclass), with three exceptions: a `SigningCallback` may no longer resolve to a raw `ArrayBuffer` (wrap it in a `Uint8Array`), `SorobanDataBuilder`'s constructor no longer accepts non-`Uint8Array` typed arrays, and `Memo.text` no longer accepts a plain `number[]` (see the next entry). The `buffer` dependency is gone (`base32.js`, which needed a Buffer global, is replaced by `@exodus/bytes`), and browsers/edge runtimes need no Buffer polyfill. Note that `DecoratedSignature.signature` and `.hint` did *not* become raw bytes despite the name the first shares with `AuthEntrySignature.signature` — they are `xdr.Signature` / `xdr.SignatureHint` wrappers, unwrapped with `.toBytes()` (see [`docs/migration/xdr-migration.md`](./docs/migration/xdr-migration.md) § 6).
* `Memo.text` no longer accepts a plain `number[]`. Pass `new Uint8Array(arr)` instead ([#1457](https://github.com/stellar/js-stellar-sdk/issues/1457)). Through 16.2.0 it took a `string`, a plain array, or a `Buffer`, and rejected a bare `Uint8Array`. A `Uint8Array` is now the canonical byte input, and a plain array is the only input lost. `Memo.text([])` was a valid zero-byte memo and now throws. The error message is unchanged (`Expects string or Uint8Array, max 28 bytes`), so code that matches on it still works. See [`docs/migration/uint8array-migration.md`](./docs/migration/uint8array-migration.md) § 3.
* The `xdr` namespace is rebuilt on `@stellar/js-xdr` v5, and **every XDR value now has a different API** ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)). The wire format is unchanged: bytes and base64 written by older SDKs still decode, and vice versa. One caveat: v17 rejects malformed base64 outright, where v16's `Buffer.from(str, "base64")` silently dropped any character outside the alphabet ([#1666](https://github.com/stellar/js-stellar-sdk/pull/1666)). Any code that reads or builds `xdr.*` values must be updated. The main shifts:
  * **Start here: [`docs/migration/xdr-migration.md`](./docs/migration/xdr-migration.md) covers every change below with before/after examples and a quick-reference table.**
  * Unions are discriminated classes. `.switch()` becomes a `.type` string literal, arm getters like `.contractData()` become properties, and `new xdr.LedgerEntryData(disc, val)` becomes a factory call such as `xdr.LedgerEntryData.contractData(val)`. The legacy `new` form throws a `TypeError` naming the factory method to call ([#1658](https://github.com/stellar/js-stellar-sdk/pull/1658)).
  * Enums are singletons, not factory calls: `xdr.ContractDataDurability.persistent()` becomes `xdr.ContractDataDurability.persistent`.
  * Primitives are plain JS values. Integers are `number` or `bigint` instead of class wrappers, anonymous `opaque` fields are `Uint8Array`, `LargeInt` subclasses are gone, and fields are `readonly`.
  * Named byte aliases (`Hash`, `Signature`, `AssetCode4`, `PoolId`, `ContractId`, …) are classes wrapping the bytes, not bare `Uint8Array`. They take raw bytes or a string on the way in and validate length at construction; read the bytes back with `.toBytes()`. The string form is hex, except for `AssetCode4` / `AssetCode12`, which take the asset code as ASCII text and zero-pad it (`new xdr.AssetCode4("USD")`). This includes `uint256`, whose class is named `Uint256Bytes` because `xdr.Uint256` is the bigint wrapper over `Uint256Parts` — it covers the ed25519 keys, salts, and nonces on `PublicKey` (and its alias `AccountId`), `SignerKey`, `MuxedAccount`, `MuxedAccountMed25519`, `MuxedEd25519Account`, `TransactionV0`, `SignerKeyEd25519SignedPayload`, `ContractIdPreimageFromAddress`, `ClaimOfferAtomV0`, and the `Hello`, `DontHave`, and `StellarMessage` overlay messages. A wrapper is not a `Uint8Array`: it has no `.length`, and `Array.from()` on one returns `[]`, so compare two of them with `.equals()`.
  * Absent optional fields decode to `null` instead of `undefined`, so `=== undefined` checks silently stop matching. Prefer `== null`.
  * Acronyms in method names collapse to single-initial-cap form, with no back-compat aliases (e.g. `validateXDR()` is now `validateXdr()`). This reaches beyond the `xdr` namespace to the wrapper classes: `Transaction.toXDR()`, `TransactionBuilder.fromXDR()`, `Operation.fromXDRObject()`, `Asset.toXDRObject()`, `contract.AssembledTransaction.toXDR()` and others all gained the `Xdr` spelling.
  * Struct field names are unchanged, but a few type names moved: `UInt128Parts` / `UInt256Parts` are now `Uint128Parts` / `Uint256Parts`, `ThresholdIndices` is now `ThresholdIndexes`, and the typedef aliases `Duration`, `TimePoint`, `SequenceNumber`, `ScVec`, `ScMap`, `LedgerEntryChanges`, `ContractCostParams`, `SorobanAuthorizationEntries`, `ScString`, `ScSymbol`, `String32`, `String64`, and `SponsorshipDescriptor` are gone in favor of what they stood for.
  * New: `toJson()` / `fromJson()` for [SEP-0051](https://stellar.org/protocol/sep-51) JSON, `toXdrObject()` / `fromXdrObject()` on XDR values, and `equals()` for structural comparison. Failures throw `xdr.XdrError`, which is now exported.
  * Removed: `Reader` and `Writer`; the v4 runtime type constructors (`Hyper`, `UnsignedHyper`, `Option`, `Opaque`, `VarOpaque`, `XDRArray`, `XDRString`, `Bool`, `SignedInt`, `UnsignedInt`), plus top-level `Hyper` / `UnsignedHyper` / `cereal`; and `xdr.scvSortedMap` (use the top-level `scvSortedMap`).
  * `ScInt` and `XdrLargeInt` lost their `.int` property; read `.value` (a `bigint`) instead, and note `valueOf()` now returns a `bigint`.

* Rebuilding the XDR layer changed a few SDK-level behaviors that don't involve typing `xdr.` yourself. Most of these fail silently, so they won't surface as compile errors ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)):
  * [`scValToNative`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#scvaltonative) returns a `Uint8Array` for an `scvString` whose contents aren't valid UTF-8. It previously always returned a string, substituting U+FFFD — its byte-returning branch was unreachable. Guards like `typeof result === "string"` and calls like `result.startsWith(...)` are now data-dependent. (`scvSymbol` follows the same rule, but the host restricts symbols to `[_0-9A-Za-z]`, so a symbol that came off the network always decodes to a string.) The same applies to [`contract.Spec.scValToNative`](https://stellar.github.io/js-stellar-sdk/reference/contracts-client/#specscvaltonativescv-typedef) and [`contract.Spec.funcResToNative`](https://stellar.github.io/js-stellar-sdk/reference/contracts-client/#specfuncrestonativename-val_or_base64) for `Bytes` / `BytesN`, which return `Uint8Array`; those are generically typed, so TypeScript won't flag it.
  * [`Operation.fromXdrObject`](https://stellar.github.io/js-stellar-sdk/reference/core-transactions/#operationfromxdrobjectoperation) decodes `manageData`'s `name`, `setOptions`'s `homeDomain`, and `revokeSponsorship`'s data-entry name as UTF-8 rather than ASCII. Only bytes ≥ `0x80` decode differently, and stellar-core rejects those in all three fields, so no valid operation is affected — but snapshots taken over synthetic or forged XDR will change (`[0xC3, 0xA9]` now decodes to `"é"`, was `"C)"`). See the migration guide for the round-trip details.
  * `SorobanDataBuilder` still chains, and its setters still mutate the builder. What changed is one level down: because XDR fields are `readonly` now, [`setReadOnly`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetreadonlyreadonly) / [`setReadWrite`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetreadwritereadwrite) / [`setResources`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetresourcescpuinstrs-diskreadbytes-writebytes) replace the internal data rather than edit it in place. Two consequences: a footprint you captured from [`getFootprint()`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildergetfootprint) before one of those calls is a stale snapshot, so re-read it afterward; and you can no longer configure the builder *through* that object (`builder.getFootprint().readOnly(keys)`) — call the setters instead.
  * [`MuxedAccount.setId`](https://stellar.github.io/js-stellar-sdk/reference/core-transactions/#muxedaccountsetidid) no longer mutates an `xdr.MuxedAccount` you already obtained from `toXdrObject()`; call it again after `setId`.

* `HorizonApi.TransactionFailedExtras`'s `result_codes.operations` is now optional (`operations?: string[]`). Horizon omits the field when a transaction fails a transaction-level check (e.g. `tx_bad_seq`) and no operations were evaluated, so the type now matches the wire format. Under `strictNullChecks`, unguarded reads of the raw response (`extras.result_codes.operations.map(...)`) no longer compile; guard them, or use `TransactionFailedError.getResultCodes()`, which normalizes the omitted field to `[]` ([#1527](https://github.com/stellar/js-stellar-sdk/issues/1527)).

* CAP-71 `SOROBAN_CREDENTIALS_ADDRESS_V2` credentials are now the default, on both ends of the auth flow. `rpc.Server.simulateTransaction`'s `useUpgradedAuth` and `authorizeInvocation`'s `authV2` both default to `true`, so simulation asks RPC to record v2 entries and `authorizeInvocation` builds them. Pass `false` to either one for the legacy `SOROBAN_CREDENTIALS_ADDRESS` format. Both flags are transitional and become no-ops when v2 is mandatory in protocol 28. Two consequences: code that reads the credential arm by hand must handle `addressV2` and not just `address` (or use `inspectAuthEntry`), and a hand-rolled signer that hardcodes the legacy `ENVELOPE_TYPE_SOROBAN_AUTHORIZATION` preimage now produces signatures the network rejects, so use `buildAuthorizationEntryPreimage` or `authorizeEntry`, which pick the address-bound payload off the entry. SDK-driven signing (`contract.Client`, `authorizeEntry`, `signAuthEntries`) needs no change ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).
* `simulateTransaction` now always sends `useUpgradedAuth` in the JSON-RPC request. It previously omitted the field when the flag was unset ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).

### Added
- `rpc.Server.getExternalRefWasmHash(ref)`: resolves a CAP-85 external executable reference to the 32-byte Wasm hash it names by reading the persistent tag entry on the owner contract ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- The XDR schema covers [CAP-83](https://stellar.org/protocol/cap-83) (empty transaction set values), adding a `stellarValueEmptyTxSet` arm to `xdr.StellarValueType` ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- The XDR schema covers [CAP-85](https://stellar.org/protocol/cap-85) (external contract executables), adding a `contractExecutableExternalRef` arm to `xdr.ContractExecutableType` — an `executableOwner` address plus a `tag` — and an `scvExecutableTag` arm to `xdr.ScValType` ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `Operation.createCustomContract` can deploy from a [CAP-85](https://stellar.org/protocol/cap-85) external executable reference. Pass `externalRef` — either `{owner, tag}` (owner as a strkey or `Address`, tag as a string or raw bytes) or an `xdr.ContractExecutableExternalRef` pulled from an existing contract instance — instead of `wasmHash`; the two options are mutually exclusive. The owner must be a contract, since only a contract can hold the persistent tag entry that names the WASM, and a binary tag passes through undecoded ([#1665](https://github.com/stellar/js-stellar-sdk/pull/1665)).
- `contract.Client.deploy` accepts the same `externalRef` option in place of `wasmHash`. The reference is resolved on-chain (via `rpc.Server.getExternalRefWasmHash`) to fetch the contract spec for constructor arguments, while the deploy operation itself carries the external reference, so the deployed contract keeps following the tag. Generated bindings (`BindingGenerator`) emit a `deploy` method with the same option, and the `ExternalExecutableRef` type is exported from the package root and from `@stellar/stellar-sdk/contract` ([#1665](https://github.com/stellar/js-stellar-sdk/pull/1665)).
- `xdr.encodeArray` / `xdr.decodeArray`: encode or decode a whole list of XDR values as one length-prefixed blob (a 4-byte count, then the elements). This is the wire format of the array typedefs the XDR rebuild removed (see Breaking Changes), so `xdr.LedgerEntryChanges.fromXDR(feeMetaXdr, "base64")` becomes `xdr.decodeArray(xdr.LedgerEntryChange, feeMetaXdr, "base64")`. Both work with any XDR class and take an optional `XdrArrayOptions` with `maxLength` (element-count cap, for bounded arrays like `peers<25>`) and `maxDepth` ([#1660](https://github.com/stellar/js-stellar-sdk/pull/1660)).
- `rpc.Server.prepareTransaction` takes an optional `useUpgradedAuth` parameter, since its internal simulation now requests v2 credentials by default. Pass `false` for the legacy v1 format ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).

### Changed
- `scValToNative` converts an `scvExecutableTag` to its tag: a string when the bytes are valid UTF-8, otherwise the raw bytes (same rule as `scvString`) ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `buildInvocationTree` renders CAP-85 external-executable creations instead of throwing. `CreateInvocation.type` gains an `"external"` case, whose details live in a new `external` field (`owner`, `tag`, `address`, `salt`, and `constructorArgs` for `CREATE_CONTRACT_V2`). `tag` is `string | Uint8Array` — an executable tag is an unbounded `SCString`, so a binary one is returned as raw bytes rather than lossily decoded ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `StrKey.decode*` and the underlying `decodeCheck` now validate the encoded string's length against the requested strkey type before decoding it. Two consequences: a long attacker-supplied string is rejected up front instead of driving a full base32 decode plus canonical re-encode, and a strkey whose payload is the wrong size for its type now throws instead of returning a mis-sized buffer (previously, a 37-byte payload encoded as an `ed25519PublicKey` strkey decoded to 37 bytes and only failed later, if at all). Inputs that were already invalid may now report a length error rather than a checksum or version-byte error ([#1583](https://github.com/stellar/js-stellar-sdk/pull/1583)).
- `contract.Client.from` and `rpc.Server.getContractWasmByContractId` support contracts created from a CAP-85 external executable reference. The reference names an owner contract and a tag; the owner holds a persistent contract data entry keyed by that tag whose value is the Wasm hash, so both methods resolve that entry and then load the Wasm as usual ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `contract.Client.txFromJSON` is now `txFromJson`, and generated bindings' `fromJSON` is now `fromJson`, matching the `toJson`/`fromJson` naming used across the XDR layer. Both keep a deprecated alias, so existing calls still work ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)).

### Fixed
- `StrKey.decodeSignedPayload` and `StrKey.isValidSignedPayload` now validate the framing inside a `P...` strkey: the declared payload length must be 1-64, must match the number of payload bytes present, and the padding must be zero. The three [SEP-23](https://stellar.org/protocol/sep-23) invalid signed-payload test cases — length prefix shorter than the payload, longer than the payload, and missing zero padding — were previously accepted ([#1588](https://github.com/stellar/js-stellar-sdk/pull/1588)).
- `StrKey.decodeClaimableBalance` and `StrKey.isValidClaimableBalance` now validate the discriminant byte that leads a `B...` strkey. `CLAIMABLE_BALANCE_ID_TYPE_V0` (0) is the only case `ClaimableBalanceID` declares, so the XDR decoder has always refused anything else — but the strkey checksum covers whatever byte is present, so a `B...` key with an unknown discriminant was decoded and reported valid.
- The published type declarations no longer reference types the package doesn't provide, so the SDK compiles under `skipLibCheck: false` with no `@types` packages installed. `@types/json-schema` moved from `devDependencies` to `dependencies`, since `contract.Spec.jsonSchema` returns a `JSONSchema7` (previously `Cannot find module 'json-schema'`); and `contract.SentTransaction.Errors`' three error classes are declared instead of inlined, which stops TypeScript emitting their inferred static side and with it a `NodeJS.CallSite` reference from `@types/node` (previously `Cannot find namespace 'NodeJS'`). No runtime or API change ([#1626](https://github.com/stellar/js-stellar-sdk/issues/1626)).
- `XdrLargeInt` encoding errors name the actual constraint. `toI64()`/`toI128()`/`toI256()` reported `value too large for i64: <v>` with no indication of the valid range, and now report `bigint value <v> for i64 out of range [<min>, <max>]`. The width check reported `value too large for 64 bits (i128)` even when the value was `1` — it rejects the declared type, not the value — and now reports `cannot encode i128 as 64 bits`. `toNumber()` printed its safe-integer range with the bounds reversed. For these range violations the error is unchanged apart from its text: the same `RangeError` on the same inputs ([#1659](https://github.com/stellar/js-stellar-sdk/pull/1659)).
- `XdrLargeInt` coerces a `toBigInt()` hook result with `BigInt(...)` instead of requiring an exact `bigint`. A custom object whose `toBigInt()` returns a bigint-convertible value — a `number` such as `5`, or `""` — is now accepted and normalized rather than throwing; a result that cannot be converted (`"abc"`, `NaN`, `null`, `{}`) still throws. This is what keeps `value` a genuine `bigint`: the range check compares with `<` and `>`, which yield `false` for a string or `NaN`, so without the coercion such a value passed every check and `toNumber()` returned `NaN` instead of throwing ([#1659](https://github.com/stellar/js-stellar-sdk/pull/1659)).
- `Keypair.verify` and `Keypair.verifyMessage` throw a `TypeError` for arguments whose type they don't accept, instead of returning `false` ([#1649](https://github.com/stellar/js-stellar-sdk/pull/1649)). Both previously swallowed every error and reported `false`, so a caller mistake was indistinguishable from an invalid signature. `verify` requires `data` to be a `Uint8Array` and `signature` to be either a `Uint8Array` or an `xdr.Signature`; `verifyMessage` takes the same `signature` and a `message` that is a string or a `Uint8Array`. Anything else now throws — a hex/base64 signature string, a plain array of byte values, the `xdr.DecoratedSignature` that `tx.signatures[0]` holds, or a `message` that is neither string nor bytes. A well-formed signature that doesn't match still returns `false`. Accepting an `xdr.Signature` — what `DecoratedSignature.signature` holds — means `kp.verify(tx.hash(), tx.signatures[0].signature)` works. `authorizeEntry` likewise rejects a signer result it would have passed on unchecked — a callback returning none of its three shapes, a non-bytes `signature`, a non-string `publicKey`, or a `signatureScVal` that isn't an `xdr.ScVal`.

  ```diff
  -if (kp.verifyMessage(untrustedInput, signature)) { grant(); }
  +if (typeof untrustedInput === "string" && kp.verifyMessage(untrustedInput, signature)) { grant(); }
  ```

## [v17.0.0-rc.2](https://github.com/stellar/js-stellar-sdk/compare/v17.0.0-rc.1...v17.0.0-rc.2)

### Breaking Changes
* CAP-71 `SOROBAN_CREDENTIALS_ADDRESS_V2` credentials are now the default, on both ends of the auth flow. `rpc.Server.simulateTransaction`'s `useUpgradedAuth` and `authorizeInvocation`'s `authV2` both default to `true`, so simulation asks RPC to record v2 entries and `authorizeInvocation` builds them. Pass `false` to either one for the legacy `SOROBAN_CREDENTIALS_ADDRESS` format. Both flags are transitional and become no-ops when v2 is mandatory in protocol 28. Two consequences: code that reads the credential arm by hand must handle `addressV2` and not just `address` (or use `inspectAuthEntry`), and a hand-rolled signer that hardcodes the legacy `ENVELOPE_TYPE_SOROBAN_AUTHORIZATION` preimage now produces signatures the network rejects, so use `buildAuthorizationEntryPreimage` or `authorizeEntry`, which pick the address-bound payload off the entry. SDK-driven signing (`contract.Client`, `authorizeEntry`, `signAuthEntries`) needs no change ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).
* `simulateTransaction` now always sends `useUpgradedAuth` in the JSON-RPC request. It previously omitted the field when the flag was unset ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).

### Added
* `xdr.encodeArray` / `xdr.decodeArray`: encode or decode a whole list of XDR values as one length-prefixed blob (a 4-byte count, then the elements). This is the wire format of the array typedefs removed in rc.1, so `xdr.LedgerEntryChanges.fromXDR(feeMetaXdr, "base64")` becomes `xdr.decodeArray(xdr.LedgerEntryChange, feeMetaXdr, "base64")`. Both work with any XDR class and take an optional `XdrArrayOptions` with `maxLength` (element-count cap, for bounded arrays like `peers<25>`) and `maxDepth` ([#1660](https://github.com/stellar/js-stellar-sdk/pull/1660)).
* `rpc.Server.prepareTransaction` takes an optional `useUpgradedAuth` parameter, since its internal simulation now requests v2 credentials by default. Pass `false` for the legacy v1 format ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).

### Fixed
* The legacy `new xdr.SomeUnion(discriminant, value)` form throws a `TypeError` naming the arm factory to call instead, on all 115 generated union types ([#1640](https://github.com/stellar/js-stellar-sdk/issues/1640), [#1658](https://github.com/stellar/js-stellar-sdk/pull/1658)). Unions are abstract base classes exported as values, and `abstract` is erased at runtime, so the pre-v17 call built a base instance that silently discarded both arguments — `Object.keys(m)` was `[]` and `m.type` was `undefined`. It only failed once something serialized it, with `TypeError: this.toXdrObject is not a function` thrown from inside the SDK, naming neither the union nor the call that created it; a `new` in a module-level constant surfaced as the whole module failing at import. TypeScript already rejected the form (`TS2511: Cannot create an instance of an abstract class`), so this reaches plain JavaScript and TypeScript run without a type-check pass. `xdr.Int64` / `xdr.Uint64` / `xdr.Int32` / `xdr.Uint32` have guarded their equivalent legacy form since 17.0.0-rc.1; unions now match.

  ```diff
  -new xdr.TransactionMeta(3, transactionMetaV3);
  +xdr.TransactionMeta.v3(transactionMetaV3);
  ```

* `XdrLargeInt` encoding errors name the actual constraint. `toI64()`/`toI128()`/`toI256()` reported `value too large for i64: <v>` with no indication of the valid range, and now report `bigint value <v> for i64 out of range [<min>, <max>]`. The width check reported `value too large for 64 bits (i128)` even when the value was `1` — it rejects the declared type, not the value — and now reports `cannot encode i128 as 64 bits`. `toNumber()` printed its safe-integer range with the bounds reversed. For these range violations the error is unchanged apart from its text: the same `RangeError` on the same inputs ([#1659](https://github.com/stellar/js-stellar-sdk/pull/1659)).

* `XdrLargeInt` coerces a `toBigInt()` hook result with `BigInt(...)` instead of requiring an exact `bigint`. A custom object whose `toBigInt()` returns a bigint-convertible value — a `number` such as `5`, or `""` — is now accepted and normalized rather than throwing; a result that cannot be converted (`"abc"`, `NaN`, `null`, `{}`) still throws. This is what keeps `value` a genuine `bigint`: the range check compares with `<` and `>`, which yield `false` for a string or `NaN`, so without the coercion such a value passed every check and `toNumber()` returned `NaN` instead of throwing ([#1659](https://github.com/stellar/js-stellar-sdk/pull/1659)).

* `equals()` on XDR values is now callable from TypeScript on union types like `xdr.ScVal`, `xdr.TransactionEnvelope`, and `xdr.Memo` — which is what the SDK's accessors return ([#1630](https://github.com/stellar/js-stellar-sdk/issues/1630), [#1637](https://github.com/stellar/js-stellar-sdk/pull/1637)). The parameter was typed as polymorphic `this`, which reduces to `never` on a union, so every call failed with TS2345 even though the runtime worked. The parameter is now `XdrValue`, so comparing two different XDR types compiles and returns `false`.

* `Keypair.verify` and `Keypair.verifyMessage` throw a `TypeError` for arguments whose type they don't accept, instead of returning `false` ([#1649](https://github.com/stellar/js-stellar-sdk/pull/1649)). Both previously swallowed every error and reported `false`, so a caller mistake was indistinguishable from an invalid signature. `verify` requires `data` to be a `Uint8Array` and `signature` to be either a `Uint8Array` or an `xdr.Signature`; `verifyMessage` takes the same `signature` and a `message` that is a string or a `Uint8Array`. Anything else now throws — a hex/base64 signature string, a plain array of byte values, the `xdr.DecoratedSignature` that `tx.signatures[0]` holds, or a `message` that is neither string nor bytes. A well-formed signature that doesn't match still returns `false`. Accepting an `xdr.Signature` — what `DecoratedSignature.signature` holds — means `kp.verify(tx.hash(), tx.signatures[0].signature)` works again. `authorizeEntry` likewise rejects a signer result it would have passed on unchecked — a callback returning none of its three shapes, a non-bytes `signature`, a non-string `publicKey`, or a `signatureScVal` that isn't an `xdr.ScVal`.

  ```diff
  -if (kp.verifyMessage(untrustedInput, signature)) { grant(); }
  +if (typeof untrustedInput === "string" && kp.verifyMessage(untrustedInput, signature)) { grant(); }
  ```

## [v17.0.0-rc.1](https://github.com/stellar/js-stellar-sdk/compare/v16.2.0...v17.0.0-rc.1)

### Breaking Changes
* Public APIs use `Uint8Array` instead of Node's `Buffer` ([#1457](https://github.com/stellar/js-stellar-sdk/issues/1457)). Methods that returned `Buffer` (e.g. `hash()`, `Keypair`'s `sign`/`rawPublicKey`/`rawSecretKey`, `StrKey.decode*`, `Transaction.hash()`, `rpc.Server.getContractWasmByHash`, `getLiquidityPoolId()`, `AuthEntrySignature.signature`, and the signing payload passed *to* a `SigningCallback`) now return a plain `Uint8Array`, so Buffer-only conveniences like `.toString("hex")` and `.equals()` on results must be replaced — see [`docs/migration/uint8array-migration.md`](./docs/migration/uint8array-migration.md) for method-by-method recipes. Byte inputs still accept `Buffer` (it's a `Uint8Array` subclass), with three exceptions: a `SigningCallback` may no longer resolve to a raw `ArrayBuffer` (wrap it in a `Uint8Array`), `SorobanDataBuilder`'s constructor no longer accepts non-`Uint8Array` typed arrays, and `Memo.text` no longer accepts a plain `number[]` (see the next entry). The `buffer` dependency is gone (`base32.js`, which needed a Buffer global, is replaced by `@exodus/bytes`), and browsers/edge runtimes need no Buffer polyfill. Note that `DecoratedSignature.signature` and `.hint` did *not* become raw bytes despite the name the first shares with `AuthEntrySignature.signature` — they are `xdr.Signature` / `xdr.SignatureHint` wrappers, unwrapped with `.toBytes()` (see [`docs/migration/xdr-migration.md`](./docs/migration/xdr-migration.md) § 6).
* `Memo.text` no longer accepts a plain `number[]`. Pass `new Uint8Array(arr)` instead ([#1457](https://github.com/stellar/js-stellar-sdk/issues/1457)). Through 16.2.0 it took a `string`, a plain array, or a `Buffer`, and rejected a bare `Uint8Array`. A `Uint8Array` is now the canonical byte input, and a plain array is the only input lost. `Memo.text([])` was a valid zero-byte memo and now throws. The error message is unchanged (`Expects string or Uint8Array, max 28 bytes`), so code that matches on it still works. See [`docs/migration/uint8array-migration.md`](./docs/migration/uint8array-migration.md) § 3.
* The `xdr` namespace is rebuilt on `@stellar/js-xdr` v5, and **every XDR value now has a different API** ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)). The wire format is unchanged: bytes and base64 written by older SDKs still decode, and vice versa. Any code that reads or builds `xdr.*` values must be updated. The main shifts:
  * **Start here: [`docs/migration/xdr-migration.md`](./docs/migration/xdr-migration.md) covers every change below with before/after examples and a quick-reference table.**
  * Unions are discriminated classes. `.switch()` becomes a `.type` string literal, arm getters like `.contractData()` become properties, and `new xdr.LedgerEntryData(disc, val)` becomes a factory call such as `xdr.LedgerEntryData.contractData(val)`.
  * Enums are singletons, not factory calls: `xdr.ContractDataDurability.persistent()` becomes `xdr.ContractDataDurability.persistent`.
  * Primitives are plain JS values. Integers are `number` or `bigint` instead of class wrappers, anonymous `opaque` fields are `Uint8Array`, `LargeInt` subclasses are gone, and fields are `readonly`.
  * Named byte aliases (`Hash`, `Signature`, `AssetCode4`, `PoolId`, `ContractId`, …) are classes wrapping the bytes, not bare `Uint8Array`. They take raw bytes or a string on the way in and validate length at construction; read the bytes back with `.toBytes()`. The string form is hex, except for `AssetCode4` / `AssetCode12`, which take the asset code as ASCII text and zero-pad it (`new xdr.AssetCode4("USD")`). This includes `uint256`, whose class is named `Uint256Bytes` because `xdr.Uint256` is the bigint wrapper over `Uint256Parts` — it covers the ed25519 keys, salts, and nonces on `PublicKey` (and its alias `AccountId`), `SignerKey`, `MuxedAccount`, `MuxedAccountMed25519`, `MuxedEd25519Account`, `TransactionV0`, `SignerKeyEd25519SignedPayload`, `ContractIdPreimageFromAddress`, `ClaimOfferAtomV0`, and the `Hello`, `DontHave`, and `StellarMessage` overlay messages. A wrapper is not a `Uint8Array`: it has no `.length`, and `Array.from()` on one returns `[]`, so compare two of them with `.equals()`.
  * Absent optional fields decode to `null` instead of `undefined`, so `=== undefined` checks silently stop matching. Prefer `== null`.
  * Acronyms in method names collapse to single-initial-cap form, with no back-compat aliases (e.g. `validateXDR()` is now `validateXdr()`). This reaches beyond the `xdr` namespace to the wrapper classes: `Transaction.toXDR()`, `TransactionBuilder.fromXDR()`, `Operation.fromXDRObject()`, `Asset.toXDRObject()`, `contract.AssembledTransaction.toXDR()` and others all gained the `Xdr` spelling.
  * Struct field names are unchanged, but a few type names moved: `UInt128Parts` / `UInt256Parts` are now `Uint128Parts` / `Uint256Parts`, `ThresholdIndices` is now `ThresholdIndexes`, and the typedef aliases `Duration`, `TimePoint`, `SequenceNumber`, `ScVec`, `ScMap`, `LedgerEntryChanges`, `ContractCostParams`, `SorobanAuthorizationEntries`, `ScString`, `ScSymbol`, `String32`, `String64`, and `SponsorshipDescriptor` are gone in favor of what they stood for.
  * New: `toJson()` / `fromJson()` for [SEP-0051](https://stellar.org/protocol/sep-51) JSON, `toXdrObject()` / `fromXdrObject()` on XDR values, and `equals()` for structural comparison. Failures throw `xdr.XdrError`, which is now exported.
  * Removed: `Reader` and `Writer`; the v4 runtime type constructors (`Hyper`, `UnsignedHyper`, `Option`, `Opaque`, `VarOpaque`, `XDRArray`, `XDRString`, `Bool`, `SignedInt`, `UnsignedInt`), plus top-level `Hyper` / `UnsignedHyper` / `cereal`; and `xdr.scvSortedMap` (use the top-level `scvSortedMap`).
  * `ScInt` and `XdrLargeInt` lost their `.int` property; read `.value` (a `bigint`) instead, and note `valueOf()` now returns a `bigint`.

* Rebuilding the XDR layer changed a few SDK-level behaviors that don't involve typing `xdr.` yourself. Most of these fail silently, so they won't surface as compile errors ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)):
  * [`scValToNative`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#scvaltonative) returns a `Uint8Array` for an `scvString` whose contents aren't valid UTF-8. It previously always returned a string, substituting U+FFFD — its byte-returning branch was unreachable. Guards like `typeof result === "string"` and calls like `result.startsWith(...)` are now data-dependent. (`scvSymbol` follows the same rule, but the host restricts symbols to `[_0-9A-Za-z]`, so a symbol that came off the network always decodes to a string.) The same applies to [`contract.Spec.scValToNative`](https://stellar.github.io/js-stellar-sdk/reference/contracts-client/#specscvaltonativescv-typedef) and [`contract.Spec.funcResToNative`](https://stellar.github.io/js-stellar-sdk/reference/contracts-client/#specfuncrestonativename-val_or_base64) for `Bytes` / `BytesN`, which return `Uint8Array`; those are generically typed, so TypeScript won't flag it.
  * [`Operation.fromXdrObject`](https://stellar.github.io/js-stellar-sdk/reference/core-transactions/#operationfromxdrobjectoperation) decodes `manageData`'s `name`, `setOptions`'s `homeDomain`, and `revokeSponsorship`'s data-entry name as UTF-8 rather than ASCII. Only bytes ≥ `0x80` decode differently, and stellar-core rejects those in all three fields, so no valid operation is affected — but snapshots taken over synthetic or forged XDR will change (`[0xC3, 0xA9]` now decodes to `"é"`, was `"C)"`). See the migration guide for the round-trip details.
  * `SorobanDataBuilder` still chains, and its setters still mutate the builder. What changed is one level down: because XDR fields are `readonly` now, [`setReadOnly`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetreadonlyreadonly) / [`setReadWrite`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetreadwritereadwrite) / [`setResources`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildersetresourcescpuinstrs-diskreadbytes-writebytes) replace the internal data rather than edit it in place. Two consequences: a footprint you captured from [`getFootprint()`](https://stellar.github.io/js-stellar-sdk/reference/core-soroban-primitives/#sorobandatabuildergetfootprint) before one of those calls is a stale snapshot, so re-read it afterward; and you can no longer configure the builder *through* that object (`builder.getFootprint().readOnly(keys)`) — call the setters instead.
  * [`MuxedAccount.setId`](https://stellar.github.io/js-stellar-sdk/reference/core-transactions/#muxedaccountsetidid) no longer mutates an `xdr.MuxedAccount` you already obtained from `toXdrObject()`; call it again after `setId`.

* `HorizonApi.TransactionFailedExtras`'s `result_codes.operations` is now optional (`operations?: string[]`). Horizon omits the field when a transaction fails a transaction-level check (e.g. `tx_bad_seq`) and no operations were evaluated, so the type now matches the wire format. Under `strictNullChecks`, unguarded reads of the raw response (`extras.result_codes.operations.map(...)`) no longer compile; guard them, or use `TransactionFailedError.getResultCodes()`, which normalizes the omitted field to `[]` ([#1527](https://github.com/stellar/js-stellar-sdk/issues/1527)).

### Added
- `rpc.Server.getExternalRefWasmHash(ref)`: resolves a CAP-85 external executable reference to the 32-byte Wasm hash it names by reading the persistent tag entry on the owner contract ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- The XDR schema covers [CAP-83](https://stellar.org/protocol/cap-83) (empty transaction set values), adding a `stellarValueEmptyTxSet` arm to `xdr.StellarValueType` ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- The XDR schema covers [CAP-85](https://stellar.org/protocol/cap-85) (external contract executables), adding a `contractExecutableExternalRef` arm to `xdr.ContractExecutableType` — an `executableOwner` address plus a `tag` — and an `scvExecutableTag` arm to `xdr.ScValType` ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).

### Changed
- `scValToNative` converts an `scvExecutableTag` to its tag: a string when the bytes are valid UTF-8, otherwise the raw bytes (same rule as `scvString`) ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `buildInvocationTree` renders CAP-85 external-executable creations instead of throwing. `CreateInvocation.type` gains an `"external"` case, whose details live in a new `external` field (`owner`, `tag`, `address`, `salt`, and `constructorArgs` for `CREATE_CONTRACT_V2`). `tag` is `string | Uint8Array` — an executable tag is an unbounded `SCString`, so a binary one is returned as raw bytes rather than lossily decoded ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `StrKey.decode*` and the underlying `decodeCheck` now validate the encoded string's length against the requested strkey type before decoding it. Two consequences: a long attacker-supplied string is rejected up front instead of driving a full base32 decode plus canonical re-encode, and a strkey whose payload is the wrong size for its type now throws instead of returning a mis-sized buffer (previously, a 37-byte payload encoded as an `ed25519PublicKey` strkey decoded to 37 bytes and only failed later, if at all). Inputs that were already invalid may now report a length error rather than a checksum or version-byte error ([#1583](https://github.com/stellar/js-stellar-sdk/pull/1583)).
- `contract.Client.from` and `rpc.Server.getContractWasmByContractId` support contracts created from a CAP-85 external executable reference. The reference names an owner contract and a tag; the owner holds a persistent contract data entry keyed by that tag whose value is the Wasm hash, so both methods resolve that entry and then load the Wasm as usual ([#1577](https://github.com/stellar/js-stellar-sdk/pull/1577)).
- `contract.Client.txFromJSON` is now `txFromJson`, and generated bindings' `fromJSON` is now `fromJson`, matching the `toJson`/`fromJson` naming used across the XDR layer. Both keep a deprecated alias, so existing calls still work ([#1422](https://github.com/stellar/js-stellar-sdk/pull/1422)).

### Fixed
- `StrKey.decodeSignedPayload` and `StrKey.isValidSignedPayload` now validate the framing inside a `P...` strkey: the declared payload length must be 1-64, must match the number of payload bytes present, and the padding must be zero. The three [SEP-23](https://stellar.org/protocol/sep-23) invalid signed-payload test cases — length prefix shorter than the payload, longer than the payload, and missing zero padding — were previously accepted ([#1588](https://github.com/stellar/js-stellar-sdk/pull/1588)).
- `StrKey.decodeClaimableBalance` and `StrKey.isValidClaimableBalance` now validate the discriminant byte that leads a `B...` strkey. `CLAIMABLE_BALANCE_ID_TYPE_V0` (0) is the only case `ClaimableBalanceID` declares, so the XDR decoder has always refused anything else — but the strkey checksum covers whatever byte is present, so a `B...` key with an unknown discriminant was decoded and reported valid.
- The published type declarations no longer reference types the package doesn't provide, so the SDK compiles under `skipLibCheck: false` with no `@types` packages installed. `@types/json-schema` moved from `devDependencies` to `dependencies`, since `contract.Spec.jsonSchema` returns a `JSONSchema7` (previously `Cannot find module 'json-schema'`); and `contract.SentTransaction.Errors`' three error classes are declared instead of inlined, which stops TypeScript emitting their inferred static side and with it a `NodeJS.CallSite` reference from `@types/node` (previously `Cannot find namespace 'NodeJS'`). No runtime or API change ([#1626](https://github.com/stellar/js-stellar-sdk/issues/1626)).

## [v16.2.0](https://github.com/stellar/js-stellar-sdk/compare/v16.1.0...v16.2.0)

### Added
- `rpc.Server.simulateTransaction` accepts an optional `useUpgradedAuth` flag, and `contract.AssembledTransaction` accepts it as a method option (`useUpgradedAuth`) or per-call (`tx.simulate({ useUpgradedAuth: true })`). When set, RPC simulation records v2 address credentials (CAP-71) instead of the legacy v1 credentials. It only affects the recording auth modes and is silently ignored on hosts that cannot emit v2 credentials. The flag is deprecated from the start: it is transitional and becomes a no-op once the network returns v2 credentials by default (protocol 28) ([#1562](https://github.com/stellar/js-stellar-sdk/issues/1562)).
- `@stellar/stellar-sdk/base` subpath export: import offline primitives like `StrKey` and `Keypair` without loading Horizon, RPC, or the SEP helpers and their networking dependencies ([#1550](https://github.com/stellar/js-stellar-sdk/pull/1550)).
- `authorizeEntry` / `authorizeInvocation` signing callbacks now receive the 32-byte signing payload (`hash(preimage.toXDR())`) as a second argument alongside the preimage, so signers — including HSMs and remote signers that only accept a digest — never have to re-derive it. Existing single-argument callbacks are unaffected ([#1532](https://github.com/stellar/js-stellar-sdk/issues/1532)).
- `authorizeEntry` / `authorizeInvocation` now support non-Ed25519 signers: the signing callback may return `{ signatureScVal: xdr.ScVal, address?: string }`, and the given `ScVal` is written verbatim as the credentials' signature — no Ed25519 verification, no `{public_key, signature}` map, no `scvVec` wrapping. This lets smart-wallet / custom-account contracts (whose `__check_auth` expects its own signature structure) use the helper instead of hand-rolling preimage construction and credential assembly. The optional `address` routes the signature to a specific credential node, like `forAddress` ([#1530](https://github.com/stellar/js-stellar-sdk/issues/1530)).
- `contract.Signer`: an interface pairing an `address` with the SEP-43 `signTransaction` and optional `signAuthEntry` methods, plus `contract.KeypairSigner`, a `Keypair`-backed implementation. The `signTransaction` and `signAuthEntry` options — on `ClientOptions`, `MethodOptions`, and `AssembledTransaction`'s `sign` / `signAndSend` / `signAuthEntries` — now accept a `Signer` or a bare `Keypair` in addition to a callback. Adds the `contract.SignTransactionLike` and `contract.SignAuthEntryLike` types. When `signAuthEntries` gets a `Signer` or `Keypair`, its default target `address` is now the signer's own address rather than `publicKey`. Existing callbacks work unchanged; one type-only caveat: the option fields are no longer plain function types, so derive callback shapes from `contract.SignTransaction` / `contract.SignAuthEntry` instead of the option field ([#1567](https://github.com/stellar/js-stellar-sdk/pull/1567), closes [#1462](https://github.com/stellar/js-stellar-sdk/issues/1462) and [#1063](https://github.com/stellar/js-stellar-sdk/issues/1063)).
- `contract.Spec` now reads SEP-48 event declarations: `events()` and `findEvent(name, occurrence?)` list a contract's declared events, `parseEvent(topics, data)` decodes a fired event into `{ name, data }`, with topic-carried params merged into `data` (returns `undefined` when nothing matches), and `eventTopicFilter(name, topicValues?, occurrence?)` builds a `getEvents` filter row, with `"*"` for any topic param left unset. Generated client bindings gain a typed `<Name>Event` interface per event, a `ContractEvent` union, a `parseEvent()` method, and per-event `<name>EventFilter()` methods. A contract may declare the same event name more than once (composed modules each emitting their own `transfer`); each declaration gets its own interface and filter method, and `occurrence` — a 0-based index in declaration order — selects among them. Generated names receive a numeric suffix when needed to avoid a collision, and `stellar-sdk bindings` warns about duplicate declarations and renames. Adds the `contract.ParsedEvent` type ([#1556](https://github.com/stellar/js-stellar-sdk/pull/1556), [#1565](https://github.com/stellar/js-stellar-sdk/pull/1565), [#1572](https://github.com/stellar/js-stellar-sdk/pull/1572)).

### Fixed
- `Spec.scValToNative` now handles contract values typed as `Val`
  (`scSpecTypeVal`) by delegating to the generic `scValToNative` converter,
  mirroring the encoding-side support added in [#1485]. Decoding a response
  containing a `Val`-typed string, symbol, vec, or map — e.g. a struct with a
  `Vec<Val>` field — no longer throws
  `ScSpecType scSpecTypeVal was not string or symbol`; each value decodes to
  its natural native representation (`Address` → string, `u32` → number,
  `Symbol` → string, vecs/maps recurse).
  ([#1551](https://github.com/stellar/js-stellar-sdk/pull/1551))

## [v16.1.0](https://github.com/stellar/js-stellar-sdk/compare/v16.0.1...v16.1.0)

### Added
- `inspectAuthEntry(entry)`: decodes a `xdr.SorobanAuthorizationEntry` into a typed summary — credential type, authorizing address, nonce, `signatureExpirationLedger`, and a `signers` list covering top-level credentials and CAP-71 delegates. Adds the `AuthEntryInfo`, `AuthEntrySigner`, `AuthEntrySignature`, and `AuthEntryCredentialType` types ([#1529](https://github.com/stellar/js-stellar-sdk/pull/1529)).
- `checkAuthEntryReadiness(entry, currentLedgerSeq)`: reports whether an auth entry is ready to submit — `{ ready, expired, unsignedBy }` — as a pure decode with no network call ([#1529](https://github.com/stellar/js-stellar-sdk/pull/1529)).
- `Spec.nativeToScVal` now supports contract parameters typed as `Val` (`scSpecTypeVal`), so raw JS values can be passed to `Val`-typed arguments without building `xdr.ScVal` objects by hand ([#1485](https://github.com/stellar/js-stellar-sdk/pull/1485)).
- `rpc.Server.queryContract<T>(contractId, method, args?, networkPassphrase?)`: a one-line read-only contract call that returns `{ result, isReadCall }`, no transaction assembly or signing. Works for Wasm contracts and built-in Stellar Asset Contracts (SACs) ([#1502](https://github.com/stellar/js-stellar-sdk/pull/1502)).
- `rpc.Server.getContractMethods(contractId, networkPassphrase?)`: lists a contract's callable methods and their signatures. Adds the `Api.ContractMethod` and `Api.ContractMethodInput` types ([#1502](https://github.com/stellar/js-stellar-sdk/pull/1502)).
- `rpc.Server.getContractInstance(contractId)`: returns a contract's `xdr.ScContractInstance` ([#1501](https://github.com/stellar/js-stellar-sdk/pull/1501)).
- `contract.Client.from`, `fromWasm`, and `fromWasmHash` are now generic (`<T>`) and return `Client & T`, giving typed contract methods without code generation. `T` defaults to `unknown`, so untyped calls are unchanged ([#1502](https://github.com/stellar/js-stellar-sdk/pull/1502)).
- `ClientOptions.server`: pass an existing `rpc.Server` to `contract.Client.from` to reuse its transport instead of building a new one ([#1502](https://github.com/stellar/js-stellar-sdk/pull/1502)).
- `Keypair.signMessage(message)` and `Keypair.verifyMessage(message, signature)`: sign and verify arbitrary messages per [SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md), matching the Python and Java SDKs and stellar-cli ([#1513](https://github.com/stellar/js-stellar-sdk/pull/1513)).
- `TransactionFailedError`: raised by `Horizon.Server.submitTransaction` and `submitAsyncTransaction` when Horizon rejects a transaction with result codes. Extends `BadResponseError` and adds `getResultCodes()` and `getTransactionResult()` ([#1526](https://github.com/stellar/js-stellar-sdk/pull/1526)).

### Changed
- `HorizonApi.TransactionFailedResultCodes` gained the transaction result codes it was missing: `tx_bad_sponsorship`, `tx_bad_min_seq_age_or_gap`, `tx_malformed`, `tx_soroban_invalid`, and `tx_frozen_key_accessed` ([#1526](https://github.com/stellar/js-stellar-sdk/pull/1526)).
- `contract.Client.from` now supports built-in Stellar Asset Contracts (SACs), building the client from the embedded SAC spec instead of downloading Wasm ([#1501](https://github.com/stellar/js-stellar-sdk/pull/1501)).
- `rpc.Server.getContractWasmByContractId` now rejects a SAC with a structured `{ code: 400 }` error pointing to `contract.Client.from`. The not-found rejection is now `{ code: 404, message: "Could not obtain contract instance from server" }` ([#1501](https://github.com/stellar/js-stellar-sdk/pull/1501)).
- The UMD (`dist/`) build now sets `inlineDynamicImports` so the single-file bundle stays whole despite the SAC spec's lazy `import()` ([#1501](https://github.com/stellar/js-stellar-sdk/pull/1501)).

### Fixed
- `Horizon.ManageDataOperationResponse.value` is now typed as `string`, matching what Horizon actually returns (a base64 string in JSON, which the SDK never decodes). It was previously mistyped as `Buffer` ([#1564](https://github.com/stellar/js-stellar-sdk/pull/1564)).
- `Horizon.Server.submitTransaction` and `submitAsyncTransaction` now reject with
  SDK error types on HTTP failures, as documented: a `TransactionFailedError` for
  Horizon result codes, a `BadResponseError` otherwise. The wrapping branch used
  to be unreachable, so failures leaked through as raw HTTP-client errors.
  `err.response.data` and `err.response.status` are unchanged; the original error
  is now preserved as `err.cause` ([#1526](https://github.com/stellar/js-stellar-sdk/pull/1526)).
- `Federation.Server` resolution methods (`resolveAddress`, `resolveAccountId`, `resolveTransactionId`, `forDomain`) had the same unreachable branch and now reject HTTP failures with `BadResponseError` ([#1526](https://github.com/stellar/js-stellar-sdk/pull/1526)).
- `contract.AssembledTransaction.needsNonInvokerSigningBy` now treats an empty `scvVec` signature as unsigned, matching the existing `scvVoid` check. Such entries used to count as already signed and were left off the list ([#1529](https://github.com/stellar/js-stellar-sdk/pull/1529)).
- `Spec.nativeToScVal` no longer misclassifies plain objects that have a `constructor` key, and handles null-prototype objects (`Object.create(null)`) ([#1485](https://github.com/stellar/js-stellar-sdk/pull/1485)).

## [v16.0.1](https://github.com/stellar/js-stellar-sdk/compare/v16.0.0...v16.0.1)

### Fixed
- Fixed the ESM library build so the inlined `@stellar/js-xdr` source resolves
  correctly under Yarn PnP (and Node's native ESM resolver). Because the build
  preserves modules, Rollup emits js-xdr's source into a nested package scope,
  but js-xdr does not declare `type: "module"`, so Node and Yarn PnP parsed those
  preserved files as CommonJS and failed to resolve them. Rollup now marks the
  emitted js-xdr package as `type: "module"` so its source is parsed as ESM
  [#1484](https://github.com/stellar/js-stellar-sdk/pull/1484).

## [v16.0.0](https://github.com/stellar/js-stellar-sdk/compare/v15.1.0...v16.0.0)

There are a few major updates in this release:

- JS Stellar Base (`@stellar/stellar-base`) was rewritten
  in TypeScript, which provides proper type definitions and fixes
  inconsistencies caused by manual type declarations. ([#1399])
- JS Stellar Base is now merged into the JS Stellar SDK. Everything lives in one
  place now. ([#1399])
- The JS SDK now has better tree-shaking, which should result in a lighter
  bundle size. ([#1397])
- Protocol 27 support: the XDR was regenerated for CAP-71, and the Soroban
  authorization helpers can build and sign the new address-bound
  (`SOROBAN_CREDENTIALS_ADDRESS_V2`) and delegated
  (`SOROBAN_CREDENTIALS_ADDRESS_WITH_DELEGATES`) credential types. The legacy
  `SOROBAN_CREDENTIALS_ADDRESS` (V1) credential remains the default;
  `ADDRESS_V2` is opt-in (see below), as it is only valid on networks that have
  activated CAP-71. ([#1429], [#1450])

### 1. Breaking Changes

These break code, builds, or installs until you change something.

#### Install & runtime

- **Drop `@stellar/stellar-base` from your dependencies** if you were importing
  it manually. It is now bundled into `@stellar/stellar-sdk`. Remove the package
  and switch all imports from `@stellar/stellar-base` to `@stellar/stellar-sdk`.
  ([#1399])
- **Upgrade to Node 22 or later.** `engines.node` is now `>=22.0.0`; CI tests
  against `[22, 24]`. ([#1408])
- **Stop using the default import.**
  `import StellarBase from '@stellar/stellar-sdk'` no longer works. Use
  `import * as StellarBase` or named imports. ([#1396])
- **Adjust deep `lib/` imports.** Library output paths moved:
  - ESM at `lib/esm/`,
  - CJS at `lib/cjs/`,
  - axios variants at `lib/axios/esm/` and `lib/axios/cjs/`,
  - type declarations alongside the ESM output at `lib/esm/` (e.g.
    `lib/esm/index.d.ts`).

  The `dist/` UMD bundle filenames are unchanged. ([#1397])
- **The package.json `browser` field and browser export conditions were
  removed.** Bundlers no longer auto-substitute the prebuilt UMD bundle for the
  package entry — they bundle the ESM/CJS source directly. Load the UMD build
  from its explicit `dist/` path if you need it. ([#1396], [#1397])

#### HTTP client

- **Default HTTP client switched from axios to fetch.** If you rely on axios
  behavior (interceptors, adapters, regression fallback), import from the
  alternative entry point `@stellar/stellar-sdk/axios` instead. ([#1394])
- **The `no-eventsource` build variant is gone.** `eventsource` was upgraded to
  v4, which uses `fetch` internally and works in every supported runtime (Node
  22+, browsers, Deno, Bun, `workerd`). Remove any `no-eventsource`
  build/import; the default build covers all environments. ([#1395])
- **The `/no-axios` and `/minimal` subpath exports are removed**, along with
  their `/contract` and `/rpc` variants. Axios is now opt-in through the
  `@stellar/stellar-sdk/axios` family (`/axios`, `/axios/contract`,
  `/axios/rpc`, and `@stellar/stellar-sdk/http-client/axios`); the minimal build
  no longer exists. ([#1394])
- **`Horizon.Server.serverURL` and `rpc.Server.serverURL` are now native `URL`
  objects** (and `readonly`) instead of `urijs` `URI` instances. Code that called
  urijs methods on them (`server.serverURL.protocol()`, `.clone()`, `.segment()`,
  `.query()`) must move to the WHATWG `URL` API (e.g.
  `serverURL.protocol === "https:"`, `serverURL.hostname`). ([#1402])

#### `Transaction` & `TransactionBuilder`

- **`Transaction.minAccountSequenceAge` is now `bigint`.** The underlying XDR
  type is 64-bit; consuming code must switch from `number` to native `bigint`
  (the runtime value is no longer an `xdr.UnsignedHyper` object either). ([#1399])

- **`TransactionBuilder.setMinAccountSequenceAge` requires `bigint`.** Pass
  `60n` instead of `60`. `TransactionBuilderOptions.minAccountSequenceAge` is
  also `bigint`. ([#1399])
- **`Transaction.extraSigners` is now `xdr.SignerKey[]`.** It always was at
  runtime — only the type was wrong. Use `SignerKey.encodeSignerKey()` to get
  StrKey strings. ([#1399])
- **`Transaction` is no longer generic.** Remove `<TMemo, TOps>` parameters
  (e.g., `Transaction<Memo<MemoType.Text>>` no longer compiles). ([#1399])
- **`Operation.isValidAmount()`, `Operation.constructAmountRequirementsError()`,
  and `Operation.setSourceAccount()` are no longer on the runtime `Operation`
  class.** JavaScript callers that reached for these need to drop them — they
  remain only as internal helpers in `src/base/util/operations.ts`. ([#1399])
- **Revoke-sponsorship operation `type` is split into seven strings.**
  `"revokeSponsorship"` is replaced by `"revokeAccountSponsorship"`,
  `"revokeTrustlineSponsorship"`, `"revokeOfferSponsorship"`,
  `"revokeDataSponsorship"`, `"revokeClaimableBalanceSponsorship"`,
  `"revokeLiquidityPoolSponsorship"`, `"revokeSignerSponsorship"`. The runtime
  always returned the specific strings; consumers that switched on `type` should
  update their cases. ([#1399])

#### `Asset`, `Keypair`, signing helpers

- **`Asset.code` and `Asset.issuer` are now `readonly`.** Stop mutating them in
  place — construct a new `Asset` instead. ([#1399])
- **`Asset.issuer` is typed as `string | undefined`.** Native assets have no
  issuer; add nullish checks. ([#1399])
- **`FastSigning` constant removed.** Signing now goes through
  `@noble/ed25519` exclusively — drop the import. ([#1401])
- **`TransactionI` removed.** Use `TransactionBase` instead. ([#1399])
- **`authorizeInvocation()` takes a single object parameter.** Switch from
  `authorizeInvocation(signer, validUntilLedgerSeq, invocation, publicKey, networkPassphrase)`
  to
  `authorizeInvocation({ signer, validUntilLedgerSeq, invocation, networkPassphrase, publicKey })`.
  ([#1399])
- **`authorizeEntry()` no longer defaults `networkPassphrase` to
  `Networks.FUTURENET`.** Pass the network passphrase explicitly at every call
  site. ([#1399])

### 2. Should know (type-only or behavior changes that may surface)

Won't fail at install. May fail at compile time, or change behavior at runtime,
depending on how you use the API.

#### TypeScript-only

- **`CreateInvocation.token` renamed to `CreateInvocation.asset`** in the type
  declarations — runtime was already `.asset`. ([#1399])
- **`ScIntType` adds `'timepoint'` and `'duration'`.** Exhaustive switches on
  `ScIntType` need new cases. ([#1399])
- **`XdrLargeInt.getType()` returns `ScIntType | undefined`** instead of a raw
  lowercased string; non-integer types yield `undefined`. ([#1399])
- **`SorobanDataBuilder.fromXDR` return type corrected** to
  `xdr.SorobanTransactionData`. Runtime always returned this — only the type was
  wrong. ([#1399])
- **`SetOptions.clearFlags` / `setFlags` accept arbitrary numeric bitmasks.**
  The type was widened from `AuthFlag` to `AuthFlags` (`AuthFlag | (number & {})`),
  so you can now pass combined flag values without a cast. This is a widening —
  existing code keeps compiling. ([#1399])
- **`supportMuxing` parameter removed** from `decodeAddressToMuxedAccount` /
  `encodeMuxedAccountToAddress` type declarations. It was silently ignored at
  runtime. ([#1399])

#### Runtime behavior

- **`Keypair.rawSecretKey()` throws on public-key-only instances** with
  `Error("no secret seed available")` instead of returning `undefined`. ([#1399])
- **`TransactionBase.tx` returns a defensive copy — mutating it is now a SILENT
  no-op.** `tx` no longer returns the live XDR object, so setting fields through
  it (`tx.tx.fee(…)`, `tx.tx.operations(…)`, `tx.tx.cond(…)`, etc.) mutates a
  throwaway copy and has **no effect** on the transaction that gets signed or
  serialized. It does **not** throw and no types change, so code that relied on
  in-place mutation keeps compiling and running while silently signing the
  unmodified transaction. Rebuild instead via `TransactionBuilder` /
  `TransactionBuilder.cloneFrom`. ([#1399])
- **`TransactionBuilder` constructor preserves `0n` for
  `minAccountSequenceAge`** instead of coercing falsy values to `null`. This may
  flip `hasV2Preconditions()` to `true` when the field is set to `0n`. ([#1399])
- **`toXDRPrice` rejects more bad input earlier.** Zero/negative/`NaN`/
  `Infinity` numeric prices now throw `"price must be positive"` before reaching
  `best_r()`. Zero denominators also rejected (`d <= 0`). ([#1399])
- **Constructor and input validation now throw where the SDK was previously
  lenient.** `MuxedAccount` validates uint64 IDs; `Claimant` rejects falsy
  destinations; `Account` rejects `NaN` sequences; `Memo` is fully immutable and
  throws on invalid types instead of returning `null`; `Memo.id()` rejects
  non-plain-digit strings; `allow_trust` throws when `authorize` is missing;
  `setTrustLineFlags` rejects non-boolean flag values; `Asset.getAssetType()`
  throws for unknown types instead of returning `"unknown"`. (`set_options` also
  no longer mutates the caller's signer fields.) ([#1399])
- **`TransactionBuilder` now validates and throws.** `build()` throws on
  total-fee overflow past `uint32` max; `cloneFrom()` throws on zero-operation
  inputs; the constructor rejects negative or inverted `timebounds` /
  `ledgerbounds`. ([#1399])
- **`TransactionBuilder.cloneFrom` excludes the Soroban resource fee when
  deriving the per-operation base fee.** Previously the resource fee was treated
  as part of the inclusion fee and re-added on `build()`, doubling it (or
  overflowing `uint32` and throwing). If a malformed transaction declares a
  resource fee that meets or exceeds its total fee, the subtraction is skipped
  and the full fee is used as-is. ([#1478])
- **`Operation.setOptions()` rejects malformed numeric strings.** Flag, weight,
  and threshold fields (`setFlags`, `clearFlags`, `masterWeight`, the signer
  weight, and the `*Threshold` options) now reject values like `"123abc"` that
  `parseFloat()` previously accepted by reading only the leading digits. ([#1399])
- **`XdrLargeInt` / `ScInt` built from an array of limbs now decode correctly.**
  Passing multiple big-endian integer parts (for `i128`/`u128`/`i256`/`u256`)
  previously wrapped them in a nested array and produced wrong values; the limbs
  are now passed through correctly. ([#1399])
- **Large-integer conversions reject out-of-range / malformed input.**
  `nativeToScVal` bounds-checks `u32`/`i32` values and rejects non-numeric
  strings like `"123abc"`; `XdrLargeInt.toI128()` / `toI256()` reject unsigned
  values exceeding the signed range instead of silently flipping the sign bit.
  ([#1399])
- **`bignumber.js` upgraded to v11; v9's `DEBUG` guard replaced by `STRICT`
  mode.** Invalid values (non-numeric strings, unsupported types) still throw, as
  before. The behavior that changed: v11 dropped v9's "more than 15 significant
  digits" check, so a high-precision JS `number` passed as an amount or price no
  longer throws — it is silently rounded to floating-point precision instead.
  Pass such values as strings or `bigint` to avoid quiet precision loss.
  ([#1401])
- **`eventsource` v4 no longer swallows exceptions thrown inside stream
  callbacks.** A throw inside a `CallBuilder.stream()` `onmessage`/`onerror`
  handler now surfaces as an uncaught exception (v4's spec-compliant
  `EventTarget` no longer discards it); make those callbacks handle their own
  errors. ([#1395])
- **CAP-71 `SOROBAN_CREDENTIALS_ADDRESS_V2` auth is opt-in; the default stays
  legacy `SOROBAN_CREDENTIALS_ADDRESS` (V1).** `ADDRESS_V2` entries are only
  valid on networks that have activated CAP-71, so the default keeps submissions
  safe before activation. `authorizeInvocation` gained an optional `authV2`
  field (default `false`) on its params object, selecting between `ADDRESS` and
  `ADDRESS_V2` credentials. The default will flip to V2 in protocol 28 ([#1429], [#1450])

#### Internal-detail shifts (low likelihood of impact)

- `uri.js` replaced with native `URL` / `URLSearchParams` for internal request
  building (the consumer-visible part is the `serverURL` type change noted under
  Breaking Changes → HTTP client). ([#1402])
- Root `tsconfig.json` moved from `config/tsconfig.json` to project root —
  matters if your tooling references the old path. ([#1401])

### 3. Quietly improved (no caller action needed)

These are robustness and correctness gains rolled up by theme.

- **`nativeToScVal` robustness.** Plain-object detection, per-key type lookups,
  prefixed numeric inputs, and map-key sorting are more predictable.
  (Caller-visible new throws are listed under Should know → Runtime behavior.)
  ([#1399])
- **`TransactionBuilder.addSacTransferOperation` accepts muxed addresses.** Both
  the destination and source may now be muxed (`M...`) addresses. ([#1399])
- **`ScInt` auto-type classification fixed for negative boundary values.**
  `-(2^63)` is now classified as `i64`, not `i128`. (The related `toI128()` /
  `toI256()` range rejections are listed under Should know → Runtime behavior.)
  ([#1399])
- **Round-trip fidelity with `Operation.fromXDRObject`.** `changeTrust` accepts
  `line` as a fallback for `asset`; `manageData` accepts `undefined` for
  `opts.value` as a delete; `ed25519SignedPayload` signer keys are now decoded
  instead of throwing in the default case. ([#1399])
- **Soroban-specific fixes.** Token amount formatting, custom-contract errors,
  claimable-balance addresses, sorted-map comparisons, and `best_r` edge cases
  are more reliable. ([#1399])
- **Horizon call builders.** Asset-filtered queries (offers, order book, paths,
  trade aggregations) no longer emit `*_asset_code`/`*_asset_issuer` parameters
  for issuerless assets, avoiding `undefined` values in the outgoing request.
  ([#1402])
- **Misc.** `Transaction` construction avoids unnecessary copy overhead,
  `authorizeInvocation` has a clearer missing-`publicKey` error, and a `signHashX`
  error-message typo was fixed. ([#1399])

#### Newly typed / newly available (the `Added` section, summarized)

`Address`, `hash`, `sign`, `verify`, `Keypair.xdrMuxedAccount(id)`,
`SorobanDataBuilder`, `Memo.return()`, `revokeSignerSponsorship`, and
`Operation.fromXDRObject` have more complete types or signer support.
`scvSortedMap` is now exported. New type exports: `NativeToScValOpts`,
`WasmCreateDetails`, and `OperationRecord`. Contract-create/upload operations now
accept an `auth` array. ([#1399])

For protocol 27 / CAP-71 Soroban authorization, `authorizeEntry()` now signs the
new address-bound and delegated credential types, accepts `forAddress`, and
exports `buildAuthorizationEntryPreimage()`, `buildWithDelegatesEntry()`,
`DelegateSignature`, and `BuildWithDelegatesParams`. ([#1429])

### 4. Internal / FYI (no consumer-visible effect)

Toolchain modernization that consumers won't notice but is worth knowing if you
build the SDK from source or maintain forks.

- **Build switched from Webpack + Babel to Rollup.** One `rollup.config.mjs`
  now produces library + UMD output, with a single `tsc` types pass. ([#1397])
- **Dual ESM + CJS package layout.** `package.json` declares `"type": "module"`;
  CJS output lives under `lib/cjs/`, and internal relative imports now use
  explicit `.js` extensions. ([#1396])
- **Dependency swaps for smaller footprint.** `randombytes` removed (randomness
  now comes from `crypto.getRandomValues` / `@noble/ed25519`); `sha.js` →
  `@noble/hashes`; `@noble/curves` Ed25519 → `@noble/ed25519`; `toml` →
  `smol-toml`. ([#1401])
- **`eventsource` v2 → v4.** Native `fetch` transport under the hood; the
  dependency contributes well under 2 KB to bundles. ([#1395])

[#1394]: https://github.com/stellar/js-stellar-sdk/pull/1394
[#1395]: https://github.com/stellar/js-stellar-sdk/pull/1395
[#1396]: https://github.com/stellar/js-stellar-sdk/pull/1396
[#1397]: https://github.com/stellar/js-stellar-sdk/pull/1397
[#1399]: https://github.com/stellar/js-stellar-sdk/pull/1399
[#1401]: https://github.com/stellar/js-stellar-sdk/pull/1401
[#1402]: https://github.com/stellar/js-stellar-sdk/pull/1402
[#1408]: https://github.com/stellar/js-stellar-sdk/pull/1408
[#1429]: https://github.com/stellar/js-stellar-sdk/pull/1429
[#1450]: https://github.com/stellar/js-stellar-sdk/pull/1450
[#1485]: https://github.com/stellar/js-stellar-sdk/pull/1485
[#1478]: https://github.com/stellar/js-stellar-sdk/pull/1478

## [v16.0.0-rc.2](https://github.com/stellar/js-stellar-sdk/compare/v16.0.0-rc.1...v16.0.0-rc.2)

### Changed

- Soroban auth defaults back to the legacy `SOROBAN_CREDENTIALS_ADDRESS` (V1)
  credential, with the CAP-71 `SOROBAN_CREDENTIALS_ADDRESS_V2` credential now
  available behind an opt-in instead of forced on. `ADDRESS_V2` is only valid on
  networks that have activated CAP-71, so emitting it before activation would
  fail submission; the opt-in keeps the default safe while letting you exercise
  V2 against networks that already support it. The default will flip to V2 once
  the protocol makes it mandatory. ([#1450](https://github.com/stellar/js-stellar-sdk/pull/1450))
  - `rpc.Server.simulateTransaction` gained a 4th optional argument,
    `authV2` (default `false`). When `true`, the `authV2` request flag is sent so
    simulation returns `ADDRESS_V2` auth entries; otherwise the flag is omitted
    and legacy `ADDRESS` entries are returned.
  - `authorizeInvocation` gained an optional `authV2` field on its params object
    (default `false`) selecting between `ADDRESS` and `ADDRESS_V2` credentials.
  - `contract.Client` / `AssembledTransaction` accept `authV2` in
    `MethodOptions`, threaded through to simulation.

### Fixed
- Resolved a performance regression in Keypair.random() [#1449](https://github.com/stellar/js-stellar-sdk/pull/1449).


## [v16.0.0-rc.1](https://github.com/stellar/js-stellar-sdk/compare/v15.0.1...v16.0.0-rc.1)

There are a few major updates in this release:

- JS Stellar Base (`@stellar/stellar-base`) was rewritten
  in TypeScript, which provides proper type definitions and fixes
  inconsistencies caused by manual type declarations. ([#1399])
- JS Stellar Base is now merged into the JS Stellar SDK. Everything lives in one
  place now. ([#1399])
- The JS SDK now has better tree-shaking, which should result in a lighter
  bundle size. ([#1397])
- Protocol 27 support: the XDR was regenerated for CAP-71, and the Soroban
  authorization helpers now build and sign the new address-bound
  (`SOROBAN_CREDENTIALS_ADDRESS_V2`) and delegated
  (`SOROBAN_CREDENTIALS_ADDRESS_WITH_DELEGATES`) credential types. ([#1429])

### 1. Breaking Changes

These break code, builds, or installs until you change something.

#### Install & runtime

- **Drop `@stellar/stellar-base` from your dependencies** if you were importing
  it manually. It is now bundled into `@stellar/stellar-sdk`. Remove the package
  and switch all imports from `@stellar/stellar-base` to `@stellar/stellar-sdk`.
  ([#1399])
- **Upgrade to Node 22 or later.** `engines.node` is now `>=22.0.0`; CI tests
  against `[22, 24]`. ([#1408])
- **Stop using the default import.**
  `import StellarBase from '@stellar/stellar-sdk'` no longer works. Use
  `import * as StellarBase` or named imports. ([#1396])
- **Adjust deep `lib/` imports.** Library output paths moved:
  - ESM at `lib/esm/`,
  - CJS at `lib/cjs/`,
  - axios variants at `lib/axios/esm/` and `lib/axios/cjs/`,
  - type declarations alongside the ESM output at `lib/esm/` (e.g.
    `lib/esm/index.d.ts`).

  The `dist/` UMD bundle filenames are unchanged. ([#1397])
- **The package.json `browser` field and browser export conditions were
  removed.** Bundlers no longer auto-substitute the prebuilt UMD bundle for the
  package entry — they bundle the ESM/CJS source directly. Load the UMD build
  from its explicit `dist/` path if you need it. ([#1396], [#1397])

#### HTTP client

- **Default HTTP client switched from axios to fetch.** If you rely on axios
  behavior (interceptors, adapters, regression fallback), import from the
  alternative entry point `@stellar/stellar-sdk/axios` instead. ([#1394])
- **The `no-eventsource` build variant is gone.** `eventsource` was upgraded to
  v4, which uses `fetch` internally and works in every supported runtime (Node
  22+, browsers, Deno, Bun, `workerd`). Remove any `no-eventsource`
  build/import; the default build covers all environments. ([#1395])
- **The `/no-axios` and `/minimal` subpath exports are removed**, along with
  their `/contract` and `/rpc` variants. Axios is now opt-in through the
  `@stellar/stellar-sdk/axios` family (`/axios`, `/axios/contract`,
  `/axios/rpc`, and `@stellar/stellar-sdk/http-client/axios`); the minimal build
  no longer exists. ([#1394])
- **`Horizon.Server.serverURL` and `rpc.Server.serverURL` are now native `URL`
  objects** (and `readonly`) instead of `urijs` `URI` instances. Code that called
  urijs methods on them (`server.serverURL.protocol()`, `.clone()`, `.segment()`,
  `.query()`) must move to the WHATWG `URL` API (e.g.
  `serverURL.protocol === "https:"`, `serverURL.hostname`). ([#1402])

#### `Transaction` & `TransactionBuilder`

- **`Transaction.minAccountSequenceAge` is now `bigint`.** The underlying XDR
  type is 64-bit; consuming code must switch from `number` to native `bigint`
  (the runtime value is no longer an `xdr.UnsignedHyper` object either). ([#1399])

- **`TransactionBuilder.setMinAccountSequenceAge` requires `bigint`.** Pass
  `60n` instead of `60`. `TransactionBuilderOptions.minAccountSequenceAge` is
  also `bigint`. ([#1399])
- **`Transaction.extraSigners` is now `xdr.SignerKey[]`.** It always was at
  runtime — only the type was wrong. Use `SignerKey.encodeSignerKey()` to get
  StrKey strings. ([#1399])
- **`Transaction` is no longer generic.** Remove `<TMemo, TOps>` parameters
  (e.g., `Transaction<Memo<MemoType.Text>>` no longer compiles). ([#1399])
- **`Operation.isValidAmount()`, `Operation.constructAmountRequirementsError()`,
  and `Operation.setSourceAccount()` are no longer on the runtime `Operation`
  class.** JavaScript callers that reached for these need to drop them — they
  remain only as internal helpers in `src/base/util/operations.ts`. ([#1399])
- **Revoke-sponsorship operation `type` is split into seven strings.**
  `"revokeSponsorship"` is replaced by `"revokeAccountSponsorship"`,
  `"revokeTrustlineSponsorship"`, `"revokeOfferSponsorship"`,
  `"revokeDataSponsorship"`, `"revokeClaimableBalanceSponsorship"`,
  `"revokeLiquidityPoolSponsorship"`, `"revokeSignerSponsorship"`. The runtime
  always returned the specific strings; consumers that switched on `type` should
  update their cases. ([#1399])

#### `Asset`, `Keypair`, signing helpers

- **`Asset.code` and `Asset.issuer` are now `readonly`.** Stop mutating them in
  place — construct a new `Asset` instead. ([#1399])
- **`Asset.issuer` is typed as `string | undefined`.** Native assets have no
  issuer; add nullish checks. ([#1399])
- **`FastSigning` constant removed.** Signing now goes through
  `@noble/ed25519` exclusively — drop the import. ([#1401])
- **`TransactionI` removed.** Use `TransactionBase` instead. ([#1399])
- **`authorizeInvocation()` takes a single object parameter.** Switch from
  `authorizeInvocation(signer, validUntilLedgerSeq, invocation, publicKey, networkPassphrase)`
  to
  `authorizeInvocation({ signer, validUntilLedgerSeq, invocation, networkPassphrase, publicKey })`.
  ([#1399])
- **`authorizeEntry()` no longer defaults `networkPassphrase` to
  `Networks.FUTURENET`.** Pass the network passphrase explicitly at every call
  site. ([#1399])

### 2. Should know (type-only or behavior changes that may surface)

Won't fail at install. May fail at compile time, or change behavior at runtime,
depending on how you use the API.

#### TypeScript-only

- **`CreateInvocation.token` renamed to `CreateInvocation.asset`** in the type
  declarations — runtime was already `.asset`. ([#1399])
- **`ScIntType` adds `'timepoint'` and `'duration'`.** Exhaustive switches on
  `ScIntType` need new cases. ([#1399])
- **`XdrLargeInt.getType()` returns `ScIntType | undefined`** instead of a raw
  lowercased string; non-integer types yield `undefined`. ([#1399])
- **`SorobanDataBuilder.fromXDR` return type corrected** to
  `xdr.SorobanTransactionData`. Runtime always returned this — only the type was
  wrong. ([#1399])
- **`SetOptions.clearFlags` / `setFlags` accept arbitrary numeric bitmasks.**
  The type was widened from `AuthFlag` to `AuthFlags` (`AuthFlag | (number & {})`),
  so you can now pass combined flag values without a cast. This is a widening —
  existing code keeps compiling. ([#1399])
- **`supportMuxing` parameter removed** from `decodeAddressToMuxedAccount` /
  `encodeMuxedAccountToAddress` type declarations. It was silently ignored at
  runtime. ([#1399])

#### Runtime behavior

- **`Keypair.rawSecretKey()` throws on public-key-only instances** with
  `Error("no secret seed available")` instead of returning `undefined`. ([#1399])
- **`TransactionBase.tx` returns a defensive copy — mutating it is now a SILENT
  no-op.** `tx` no longer returns the live XDR object, so setting fields through
  it (`tx.tx.fee(…)`, `tx.tx.operations(…)`, `tx.tx.cond(…)`, etc.) mutates a
  throwaway copy and has **no effect** on the transaction that gets signed or
  serialized. It does **not** throw and no types change, so code that relied on
  in-place mutation keeps compiling and running while silently signing the
  unmodified transaction. Rebuild instead via `TransactionBuilder` /
  `TransactionBuilder.cloneFrom`. ([#1399])
- **`TransactionBuilder` constructor preserves `0n` for
  `minAccountSequenceAge`** instead of coercing falsy values to `null`. This may
  flip `hasV2Preconditions()` to `true` when the field is set to `0n`. ([#1399])
- **`toXDRPrice` rejects more bad input earlier.** Zero/negative/`NaN`/
  `Infinity` numeric prices now throw `"price must be positive"` before reaching
  `best_r()`. Zero denominators also rejected (`d <= 0`). ([#1399])
- **Constructor and input validation now throw where the SDK was previously
  lenient.** `MuxedAccount` validates uint64 IDs; `Claimant` rejects falsy
  destinations; `Account` rejects `NaN` sequences; `Memo` is fully immutable and
  throws on invalid types instead of returning `null`; `Memo.id()` rejects
  non-plain-digit strings; `allow_trust` throws when `authorize` is missing;
  `setTrustLineFlags` rejects non-boolean flag values; `Asset.getAssetType()`
  throws for unknown types instead of returning `"unknown"`. (`set_options` also
  no longer mutates the caller's signer fields.) ([#1399])
- **`TransactionBuilder` now validates and throws.** `build()` throws on
  total-fee overflow past `uint32` max; `cloneFrom()` throws on zero-operation
  inputs; the constructor rejects negative or inverted `timebounds` /
  `ledgerbounds`. ([#1399])
- **`Operation.setOptions()` rejects malformed numeric strings.** Flag, weight,
  and threshold fields (`setFlags`, `clearFlags`, `masterWeight`, the signer
  weight, and the `*Threshold` options) now reject values like `"123abc"` that
  `parseFloat()` previously accepted by reading only the leading digits. ([#1399])
- **`XdrLargeInt` / `ScInt` built from an array of limbs now decode correctly.**
  Passing multiple big-endian integer parts (for `i128`/`u128`/`i256`/`u256`)
  previously wrapped them in a nested array and produced wrong values; the limbs
  are now passed through correctly. ([#1399])
- **Large-integer conversions reject out-of-range / malformed input.**
  `nativeToScVal` bounds-checks `u32`/`i32` values and rejects non-numeric
  strings like `"123abc"`; `XdrLargeInt.toI128()` / `toI256()` reject unsigned
  values exceeding the signed range instead of silently flipping the sign bit.
  ([#1399])
- **`bignumber.js` upgraded to v11; v9's `DEBUG` guard replaced by `STRICT`
  mode.** Invalid values (non-numeric strings, unsupported types) still throw, as
  before. The behavior that changed: v11 dropped v9's "more than 15 significant
  digits" check, so a high-precision JS `number` passed as an amount or price no
  longer throws — it is silently rounded to floating-point precision instead.
  Pass such values as strings or `bigint` to avoid quiet precision loss.
  ([#1401])
- **`eventsource` v4 no longer swallows exceptions thrown inside stream
  callbacks.** A throw inside a `CallBuilder.stream()` `onmessage`/`onerror`
  handler now surfaces as an uncaught exception (v4's spec-compliant
  `EventTarget` no longer discards it); make those callbacks handle their own
  errors. ([#1395])
- **`authorizeInvocation()` now builds `SOROBAN_CREDENTIALS_ADDRESS_V2`
  credentials** instead of legacy `SOROBAN_CREDENTIALS_ADDRESS` (CAP-71-02), so
  the signature payload is now address-bound
  (`ENVELOPE_TYPE_SOROBAN_AUTHORIZATION_WITH_ADDRESS`). This is transparent if
  you sign and submit through the SDK, but the entries it produces are only
  valid on protocol 27+; code that asserts on the credential type, or targets a
  pre-protocol-27 network, must account for the new type. ([#1429])

#### Internal-detail shifts (low likelihood of impact)

- `uri.js` replaced with native `URL` / `URLSearchParams` for internal request
  building (the consumer-visible part is the `serverURL` type change noted under
  Breaking Changes → HTTP client). ([#1402])
- Root `tsconfig.json` moved from `config/tsconfig.json` to project root —
  matters if your tooling references the old path. ([#1401])

### 3. Quietly improved (no caller action needed)

These are robustness and correctness gains rolled up by theme.

- **`nativeToScVal` robustness.** Plain-object detection, per-key type lookups,
  prefixed numeric inputs, and map-key sorting are more predictable.
  (Caller-visible new throws are listed under Should know → Runtime behavior.)
  ([#1399])
- **`TransactionBuilder.addSacTransferOperation` accepts muxed addresses.** Both
  the destination and source may now be muxed (`M...`) addresses. ([#1399])
- **`ScInt` auto-type classification fixed for negative boundary values.**
  `-(2^63)` is now classified as `i64`, not `i128`. (The related `toI128()` /
  `toI256()` range rejections are listed under Should know → Runtime behavior.)
  ([#1399])
- **Round-trip fidelity with `Operation.fromXDRObject`.** `changeTrust` accepts
  `line` as a fallback for `asset`; `manageData` accepts `undefined` for
  `opts.value` as a delete; `ed25519SignedPayload` signer keys are now decoded
  instead of throwing in the default case. ([#1399])
- **Soroban-specific fixes.** Token amount formatting, custom-contract errors,
  claimable-balance addresses, sorted-map comparisons, and `best_r` edge cases
  are more reliable. ([#1399])
- **Horizon call builders.** Asset-filtered queries (offers, order book, paths,
  trade aggregations) no longer emit `*_asset_code`/`*_asset_issuer` parameters
  for issuerless assets, avoiding `undefined` values in the outgoing request.
  ([#1402])
- **Misc.** `Transaction` construction avoids unnecessary copy overhead,
  `authorizeInvocation` has a clearer missing-`publicKey` error, and a `signHashX`
  error-message typo was fixed. ([#1399])

#### Newly typed / newly available (the `Added` section, summarized)

`Address`, `hash`, `sign`, `verify`, `Keypair.xdrMuxedAccount(id)`,
`SorobanDataBuilder`, `Memo.return()`, `revokeSignerSponsorship`, and
`Operation.fromXDRObject` have more complete types or signer support.
`scvSortedMap` is now exported. New type exports: `NativeToScValOpts`,
`WasmCreateDetails`, and `OperationRecord`. Contract-create/upload operations now
accept an `auth` array. ([#1399])

For protocol 27 / CAP-71 Soroban authorization, `authorizeEntry()` now signs the
new address-bound and delegated credential types, accepts `forAddress`, and
exports `buildAuthorizationEntryPreimage()`, `buildWithDelegatesEntry()`,
`DelegateSignature`, and `BuildWithDelegatesParams`. ([#1429])

### 4. Internal / FYI (no consumer-visible effect)

Toolchain modernization that consumers won't notice but is worth knowing if you
build the SDK from source or maintain forks.

- **Build switched from Webpack + Babel to Rollup.** One `rollup.config.mjs`
  now produces library + UMD output, with a single `tsc` types pass. ([#1397])
- **Dual ESM + CJS package layout.** `package.json` declares `"type": "module"`;
  CJS output lives under `lib/cjs/`, and internal relative imports now use
  explicit `.js` extensions. ([#1396])
- **Dependency swaps for smaller footprint.** `randombytes` removed (randomness
  now comes from `crypto.getRandomValues` / `@noble/ed25519`); `sha.js` →
  `@noble/hashes`; `@noble/curves` Ed25519 → `@noble/ed25519`; `toml` →
  `smol-toml`. ([#1401])
- **`eventsource` v2 → v4.** Native `fetch` transport under the hood; the
  dependency contributes well under 2 KB to bundles. ([#1395])

[#1394]: https://github.com/stellar/js-stellar-sdk/pull/1394
[#1395]: https://github.com/stellar/js-stellar-sdk/pull/1395
[#1396]: https://github.com/stellar/js-stellar-sdk/pull/1396
[#1397]: https://github.com/stellar/js-stellar-sdk/pull/1397
[#1399]: https://github.com/stellar/js-stellar-sdk/pull/1399
[#1401]: https://github.com/stellar/js-stellar-sdk/pull/1401
[#1402]: https://github.com/stellar/js-stellar-sdk/pull/1402
[#1408]: https://github.com/stellar/js-stellar-sdk/pull/1408
[#1429]: https://github.com/stellar/js-stellar-sdk/pull/1429

## [v15.1.0](https://github.com/stellar/js-stellar-sdk/compare/v15.0.1...v15.1.0)

### Fixed
* Security: `FederationServer.createForDomain` and the `FederationServer` constructor now validate domains per RFC 1035, rejecting malformed domains before issuing federation or `stellar.toml` requests. Port numbers are also accepted ([#1393](https://github.com/stellar/js-stellar-sdk/pull/1393)).
* `RpcServer.pollTransaction` off-by-one: the polling loop used `<` instead of `<=`, causing one fewer attempt than configured([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `requestAirdrop` error path: fixed incorrect property access (`error.response.detail` instead of `error.response.data.detail`) when checking for `createAccountAlreadyExist` ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* Operator precedence bug in `parseSuccessful`: `sim.results?.length ?? 0 > 0` was parsed as `?? (0 > 0)`, causing simulation results and state changes to never be included in the parsed response ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `Spec.typeRef` now properly handles `scSpecTypeResult` by returning the JSON schema for the `okType`, instead of silently breaking out of the switch ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `structToJsonSchema` now places `additionalProperties: false` on the schema object itself rather than incorrectly nesting it inside `properties` ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* Fixed bigint-to-U32/I32 conversion in `Spec` using `Number(val)` instead of `val as number` (a no-op for bigints) ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* Fixed missing template literal `$` in two `Spec` error messages that were not interpolated ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* WASM custom section parser: when a section was skipped (invalid name length), the offset was not advanced, causing an infinite loop or incorrect parsing of subsequent sections ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `FederationServer` URL mutation: `resolveAddress`, `resolveAccountId`, and `resolveTransactionId` mutated the shared `serverURL` by appending query params on each call. Fixed by cloning the URL before modifying ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `CallBuilder.stream()` URL mutation: `stream()` mutated the shared `this.url` by adding query params, corrupting the builder for subsequent calls. Fixed by cloning the URL ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `AssembledTransaction` restore path: when `buildWithOp` was used and automatic state restoration was needed, the rebuild incorrectly reconstructed the operation via `contract.call()` instead of reusing the original operation ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `SERVER_TIME_MAP` port collision: the Horizon time-sync cache keyed entries by hostname only, so two servers on different ports of the same host shared a cache entry. Fixed by including the port in the key ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `Spec.funcResToNative` now correctly returns an `Err` instance when a contract function with a `Result` return type returns an error, instead of throwing while decoding it as the `Ok` type ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* SEP-10: `verifyChallengeTxSigners` now rejects challenges signed only by the server and `client_domain` key with no actual client signer, instead of returning an empty signers list ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).
* `getAssetBalance` used incorrect flag bitmask constants (`AuthRequiredFlag`, `AuthRevocableFlag`, `AuthClawbackEnabledFlag`) which are account-level flags, not trustline-level flags. Replaced with the correct trustline flag bitmasks (`0x1`, `0x2`, `0x4`) ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).
* `AssembledTransaction.simulate` did not clear `this.built` before re-simulating after a state restoration rebuild, causing it to assemble stale transaction data ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).
* `AssembledTransaction.signAndSend` mutated the shared `this.options.submit` flag to prevent double submission. Replaced with a wrapper around `signTransaction` that injects `submit: false` without mutating shared state ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).
* Fetch HTTP client: async request interceptors were not awaited — the synchronous `try/catch` loop passed unresolved promise objects as the config. Replaced with a proper `.then()` chain matching Axios interceptor semantics ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).
* Fetch HTTP client: cancellation now preserves custom cancel reasons and `isCancel` no longer depends on exact error-message text ([#1390](https://github.com/stellar/js-stellar-sdk/pull/1390)).
* Fetch HTTP client: instance default headers and params now merge correctly with per-request overrides on the no-axios / minimal builds, including requests that use bounded options ([#1390](https://github.com/stellar/js-stellar-sdk/pull/1390)).
* Fetch HTTP client: `maxRedirects` and `maxContentLength` were silently ignored on the no-axios / minimal builds, turning SDK-set SSRF and DoS guards (`StellarToml.Resolver.resolve`, `FederationServer`) into no-ops. A new bounded adapter activates when either option is set, refusing redirects past `maxRedirects` and streaming the response body with a running-total check so oversized responses abort mid-stream ([#1390](https://github.com/stellar/js-stellar-sdk/pull/1390)).
* Fetch HTTP client: the no-axios bounded path now more closely matches Axios behavior for object request bodies, `baseURL`, timeout errors, redirect method/body handling, and stripping credential-bearing headers on cross-origin redirects ([#1390](https://github.com/stellar/js-stellar-sdk/pull/1390)).
* `src/bindings/config.ts` imported `../../package.json` with a relative path that resolved incorrectly for the `lib/no-axios/` and `lib/minimal/` build outputs, making those libs unloadable. Replaced with the `__PACKAGE_VERSION__` compile-time define ([#1390](https://github.com/stellar/js-stellar-sdk/pull/1390)).
* Updated the production `axios` dependency from `1.14.0` to `1.15.0` ([#1381](https://github.com/stellar/js-stellar-sdk/pull/1381)).

### Added
* `AccountResponse` constructor now uses explicit field-by-field assignment instead of `Object.entries` dynamic assignment for type safety ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* Added `transactions` collection to `Api.AccountRecord` and `AccountResponse` ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* Added range checks for U32/I32 values in `Spec`: bigint values are now validated against min/max bounds before conversion, throwing a `RangeError` instead of silently truncating ([#1373](https://github.com/stellar/js-stellar-sdk/pull/1373)).
* `rpc.Server.getLatestLedger()` now includes `closeTime`, `headerXdr`, and `metadataXdr` in the typed response, with `headerXdr`/`metadataXdr` parsed into XDR objects instead of raw base64 strings ([#1389](https://github.com/stellar/js-stellar-sdk/pull/1389)).

### Deprecated
* `BalanceResponse.revocable` is deprecated in favor of `authorizedToMaintainLiabilities`, which correctly reflects the trustline flag semantics ([#1372](https://github.com/stellar/js-stellar-sdk/pull/1372)).


## [v15.0.1](https://github.com/stellar/js-stellar-sdk/compare/v15.0.0...v15.0.1)

### Fixed
* Pin axios to a specific version.


## [v15.0.0](https://github.com/stellar/js-stellar-sdk/compare/v14.6.1...v15.0.0)

### Breaking Changes
* XDR has been upgraded to support **Protocol 26**, please refer to the [`@stellar/stellar-base`](https://github.com/stellar/js-stellar-base/releases/tag/v15.0.0) release notes for details and other breaking changes.

### Fixed
* Sanitize identifiers and escape string literals in generated TypeScript bindings to prevent code injection via malicious contract spec names. `sanitizeIdentifier` now strips non-identifier characters, and a new `escapeStringLiteral` helper escapes quotes and newlines in string contexts ([#1345](https://github.com/stellar/js-stellar-sdk/pull/1345)).
* `AssembledTransaction.fromXDR()` and `fromJSON()` now validate that the deserialized transaction targets the expected contract, rejecting mismatched contract IDs and non-invokeContract operations. ([#1349](https://github.com/stellar/js-stellar-sdk/pull/1349)).

## [v14.6.1](https://github.com/stellar/js-stellar-sdk/compare/v14.6.0...v14.6.1)

### Fixed
* Fix `assembleTransaction` double-counting the resource fee when the input transaction already has Soroban data attached (e.g. when re-assembling a previously simulated transaction) ([#1343](https://github.com/stellar/js-stellar-sdk/pull/1343)).
* Removed adding `resourceFee` in `assembleTransaction` as it's now handled by `TransactionBuilder.build()` ([#1343](https://github.com/stellar/js-stellar-sdk/pull/1343)).

## [v14.6.0](https://github.com/stellar/js-stellar-sdk/compare/v14.5.0...v14.6.0)

### Added
* Upgraded underlying `@stellar/stellar-base` library to include its new features and fixes ([release notes](https://github.com/stellar/js-stellar-base/releases/tag/v14.1.0)).

## [v14.5.0](https://github.com/stellar/js-stellar-sdk/compare/v14.4.3...v14.5.0)

### Added
* Introduced CLI functionality for generating smart contract bindings ([#1287](https://github.com/stellar/js-stellar-sdk/pull/1287)).
* Added `BindingGeneration` class for parsing contract specs into fully typed TypeScript libraries for calling contract methods ([#1287](https://github.com/stellar/js-stellar-sdk/pull/1287)).
* Introduced `rpc.Server.fundAddress` that supports funding contract and account addresses via Friendbot ([#1314](https://github.com/stellar/js-stellar-sdk/pull/1314)).
* Updated the `StellarToml` interface with SEP 45 fields `WEB_AUTH_FOR_CONTRACTS_ENDPOINT` and `WEB_AUTH_CONTRACT_ID` ([#1326](https://github.com/stellar/js-stellar-sdk/pull/1326)).

### Fixed
* X-App-Name and X-App-Version headers are now included when using `CallBuilder.stream()` ([#1317](https://github.com/stellar/js-stellar-sdk/pull/1317)).
* `CallBuilder` now correctly uses the configured server URL for all requests, including pagination and linked resources. Previously, URLs returned by Horizon in `_links` would bypass reverse proxies ([#1318](https://github.com/stellar/js-stellar-sdk/pull/1318)).

### Deprecated
* `rpc.Server.requestAirdrop` is deprecated in favor of `rpc.Server.fundAddress` ([#1314](https://github.com/stellar/js-stellar-sdk/pull/1314)).

## [v14.4.3](https://github.com/stellar/js-stellar-sdk/compare/v14.4.2...v14.4.3)

### Fixed
* Upgraded underlying `@stellar/stellar-base` library to include its fixes ([release notes](https://github.com/stellar/js-stellar-base/releases/tag/v14.0.4)).


## [v14.4.2](https://github.com/stellar/js-stellar-sdk/compare/v14.4.1...v14.4.2)

### Fixed
* Fixed package installation for Windows environments ([#1306](https://github.com/stellar/js-stellar-sdk/pull/1306))

## [v14.4.1](https://github.com/stellar/js-stellar-sdk/compare/v14.4.0...v14.4.1)

### Fixed
* Set `Api.GetEventsRequest.endLedger` to be optional to align with RPC behavior ([#1304](https://github.com/stellar/js-stellar-sdk/pull/1304/))
* Added back `Typepoint` and marked it _deprecated_ in favor of `Timepoint` ([#1303](https://github.com/stellar/js-stellar-sdk/pull/1303))

## [v14.4.0](https://github.com/stellar/js-stellar-sdk/compare/v14.3.3...v14.4.0)

### Added
* Introduced an `rpc.Server.getAssetBalance()` helper to fetch asset balances both for contracts and accounts ([#1286](https://github.com/stellar/js-stellar-sdk/pull/1286/)).
* `rpc.Api.BalanceResponse` now can include a `revocable` field in its `balanceEntry` for when trustlines are fetched ([#1286](https://github.com/stellar/js-stellar-sdk/pull/1286/)).
* Added Timepoint and Duration support to `Spec` ([#1288](https://github.com/stellar/js-stellar-sdk/pull/1288))
* `Api.GetHealthResponse` interface now includes `latestLedger`, `ledgerRetentionWindow`, and `oldestLedger` fields ([#1297](https://github.com/stellar/js-stellar-sdk/pull/1297)).
* Added `publicKey`, `signTransaction`, and `signAuthEntry` as optional fields to `contract.MethodOptions` ([#1293](https://github.com/stellar/js-stellar-sdk/pull/1293)).

### Fixed
* `Api.RawEventResponse.topics` is now optional to reflect topicless events ([#1292](https://github.com/stellar/js-stellar-sdk/pull/1292)).
* `parseRawEvents` correctly checks if `Api.RawEventResponse.topics` is undefined ([#1292](https://github.com/stellar/js-stellar-sdk/pull/1292)).
* Remove `WebAssembly` usage in favor of manual wasm parsing ([#1300](https://github.com/stellar/js-stellar-sdk/pull/1300)).
* Fixed URL contamination in `Horizon.Server` methods ([#1296](https://github.com/stellar/js-stellar-sdk/pull/1296)).

## [v14.3.3](https://github.com/stellar/js-stellar-sdk/compare/v14.3.2...v14.3.3)

### Added
* `Spec.nativeToScVal` supports parsing Muxed Address([#1274](https://github.com/stellar/js-stellar-sdk/pull/1274)),

## [v14.3.2](https://github.com/stellar/js-stellar-sdk/compare/v14.3.1...v14.3.2)

### Added
* `AssembledTransaction.sign()` throws an error if `publicKey` was not provided when instantiated ([#1269](https://github.com/stellar/js-stellar-sdk/pull/1269)).

## [v14.3.1](https://github.com/stellar/js-stellar-sdk/compare/v14.3.0...v14.3.1)

### Added
*  Added optional `server: rpc.Server` field to `ClientOption` for HttpClient reuse. ([#1234](https://github.com/stellar/js-stellar-sdk/pull/1234)).

### Fixed
* Replaced global `HttpClient` with per-instance clients in `horizon.Server` and `rpc.Server` to prevent cross-instance header contamination ([#1234](https://github.com/stellar/js-stellar-sdk/pull/1234)).

## [v14.3.0](https://github.com/stellar/js-stellar-sdk/compare/v14.2.0...v14.3.0)

### Added
* `Spec.scValToNative` now supports parsing `Option`s ([#1228](https://github.com/stellar/js-stellar-sdk/pull/1228)).
*  Added `getLedgers` method to `rpc.Server` for retreiving ledger data. ([#1231](https://github.com/stellar/js-stellar-sdk/pull/1231)).

### Fixed
* `Spec.scValToNative` returns `null` for `void`s or `Option`als instead of the ambiguous `undefined` ([#1228](https://github.com/stellar/js-stellar-sdk/pull/1228)).
* The `getEvents` API now requires either a start and end ledger or a cursor to be provided ([#1231](https://github.com/stellar/js-stellar-sdk/pull/1231)).

### Deprecated
* `GetEventsRequest` interface moved from `server.ts` to `api.ts` ([#1231](https://github.com/stellar/js-stellar-sdk/pull/1231)).

## [v14.2.0](https://github.com/stellar/js-stellar-sdk/compare/v14.1.1...v14.2.0)

### Added
* `rpc.Server` now includes `getAccountEntry`, `getTrustlineEntry`, and `getClaimableBalance` methods to facilitate retrieving those entries without manually constructing the ledger keys ([#1218](https://github.com/stellar/js-stellar-sdk/pull/1218), [#1221](https://github.com/stellar/js-stellar-sdk/pull/1221)).

### Fixed
* The `getTransactions` API no longer requires `startLedger` when providing `cursor` because they are mutually exclusive ([#1192](https://github.com/stellar/js-stellar-sdk/pull/1192)).
* Updated `@stellar/stellar-base` to latest patch (see its [release notes](https://github.com/stellar/js-stellar-base/releases/tag/v14.0.1), [#1221](https://github.com/stellar/js-stellar-sdk/pull/1221)).


## [v14.1.1](https://github.com/stellar/js-stellar-sdk/compare/v14.1.0...v14.1.1)

### Fixed
* Added missing `transactionIndex` and `operationIndex` to `getEvents` return schema ([#1206](https://github.com/stellar/js-stellar-sdk/pull/1206)).
* Remove previously-deprecated and now-removed `pagingToken` from `getEvents` (use `id` instead or the top-level `cursor`, depending on pagination needs) ([#1207](https://github.com/stellar/js-stellar-sdk/pull/1207)).


## [v14.1.0](https://github.com/stellar/js-stellar-sdk/compare/v14.0.0...v14.1.0)

### Added
* Add support to `new contract.Spec(...)` for constructing from a stream of `ScSpecEntry` XDR entries (base64, or binary) ([#1198](https://github.com/stellar/js-stellar-sdk/pull/1198)).
* Add `contract.Spec.fromWasm(wasmFile)` for extracting contract spec from contract Wasm files. ([#1198](https://github.com/stellar/js-stellar-sdk/pull/1198)).

## [v14.0.0](https://github.com/stellar/js-stellar-sdk/compare/v13.1.0...v14.0.0)

### Breaking Changes
* **This package requires Node 20.**
* XDR has been upgraded to support **Protocol 23**, please refer to the [`@stellar/stellar-base`](https://github.com/stellar/js-stellar-base/releases/tag/v14.0.0-rc.1) release notes for details and other breaking changes.
* Removes the defunct `destination_muxed_id_type` field for Horizon balance changes ([#1187](https://github.com/stellar/js-stellar-sdk/pull/1187)).

### Added
* The Horizon API's `BalanceChange` object for operations now optionally has details about muxed information if the invocation involved a muxed destination address:
```typescript
export type MuxedIdType = "uint64" | "string" | "bytes";
export interface BalanceChange {
  // ...
  destination_muxed_id_type?: MuxedIdType;
  destination_muxed_id?: string;
}
```
* The RPC server's `getTransaction` and `getTransactions` responses now include a top-level `events` object containing a disjoint breakdown of the events:
```typescript
export interface TransactionEvents {
  transactionEventsXdr: xdr.TransactionEvent[];
  contractEventsXdr: xdr.ContractEvent[][];
}
```
* The RPC server's `getEvents` now includes retention state information:
```typescript
export interface GetEventsResponse {
  // ...
  oldestLedger: number;
  latestLedgerCloseTime: string;
  oldestLedgerCloseTime: string;
}
```
* The RPC server's `simulateTransaction` method now includes an optional `authMode` parameter to specify the type of authorization to simulate:
```typescript
export type SimulationAuthMode = "enforce" | "record" | "record_allow_nonroot";
```
* `AssembledTransaction#signAndSend` now takes a `watcher` argument ([#1174](https://github.com/stellar/js-stellar-sdk/pull/1174)). This `watcher` is an abstract class with two optional methods:
  - `onSubmitted`: called with the return value from the `sendTransaction` call that submits the transaction to the network for processing
  - `onProgress`: called with each return value of `getTransaction` that checks on the ongoing status of the transaction

For example, a `watcher` like this:
```typescript
await tx.signAndSend({ watcher: {
  onSubmitted: ({ status, hash, latestLedger }) => {
    console.log({ status, hash, latestLedger });
  },
  onProgress: ({ status, txHash, latestLedger }) => {
    console.log({ status, txHash, latestLedger });
  }
}});
```

...will result in output like:

```
{
  status: 'PENDING',
  hash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
  latestLedger: 25076
}
{
  status: 'NOT_FOUND',
  txHash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
  latestLedger: 25076
}
{
  status: 'SUCCESS',
  txHash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
  latestLedger: 25077
}
```

### Fixed
* Fixed type for Horizon streaming endpoints, namely `EventSourceOptions.onmessage` now extends `CollectionPage` ([#1100](https://github.com/stellar/js-stellar-sdk/pull/1100)).
* Fix the issue of transaction submission failure in a no axios environment ([#1176](https://github.com/stellar/js-stellar-sdk/pull/1176)).


## [v14.0.0-rc.3](https://github.com/stellar/js-stellar-sdk/compare/v13.1.0...v14.0.0-rc.3)

### Fixed
* Fixes a bug in `Rpc.Server.getTransaction` where either `transactionEventsXdr` and/or `contractEventsXdr` may not be present in the new `events` field.


## [v14.0.0-rc.2](https://github.com/stellar/js-stellar-sdk/compare/v13.1.0...v14.0.0-rc.2)

### Breaking Changes
* The RPC server's `getTransaction` and `getTransactions` responses have dropped the `events.diagnosticEventsXdr` field ([#1183](https://github.com/stellar/js-stellar-sdk/pull/1183)):
```diff
export interface TransactionEvents {
-  diagnosticEventsXdr: xdr.DiagnosticEvent[];
  transactionEventsXdr: xdr.TransactionEvent[];
}
```

### Fixed
* Fixed type for Horizon streaming endpoints, namely `EventSourceOptions.onmessage` now extends `CollectionPage` ([#1100](https://github.com/stellar/js-stellar-sdk/pull/1100)).


## [v14.0.0-rc.1](https://github.com/stellar/js-stellar-sdk/compare/v13.1.0...v14.0.0-rc.1)

### Breaking Changes
* **This package requires Node 20.**
* XDR has been upgraded to support **Protocol 23**, please refer to the [`@stellar/stellar-base`](https://github.com/stellar/js-stellar-base/releases/tag/v14.0.0-rc.1) release notes for details and other breaking changes.
* **Deprecated**: `getTransaction` and `getTransactions` top-level `diagnosticEventsXdr` field.

### Added
* The Horizon API's `BalanceChange` object for operations now optionally has details about muxed information if the invocation involved a muxed destination address:
```typescript
export type MuxedIdType = "uint64" | "string" | "bytes";
export interface BalanceChange {
  // ...
  destination_muxed_id_type?: MuxedIdType;
  destination_muxed_id?: string;
}
```
* The RPC server's `getTransaction` and `getTransactions` responses now include a top-level `events` object containing a disjoint breakdown of the events:
```typescript
export interface TransactionEvents {
  diagnosticEventsXdr: xdr.DiagnosticEvent[];
  transactionEventsXdr: xdr.TransactionEvent[];
  contractEventsXdr: xdr.ContractEvent[][];
}
```
* The RPC server's `getEvents` now includes retention state information:
```typescript
export interface GetEventsResponse {
  // ...
  oldestLedger: number;
  latestLedgerCloseTime: string;
  oldestLedgerCloseTime: string;
}
```
* The RPC server's `simulateTransaction` method now includes an optional `authMode` parameter to specify the type of authorization to simulate:
```typescript
export type SimulationAuthMode = "enforce" | "record" | "record_allow_nonroot";
```
* `AssembledTransaction#signAndSend` now takes a `watcher` argument ([#1174](https://github.com/stellar/js-stellar-sdk/pull/1174)). This `watcher` is an abstract class with two optional methods:

  - `onSubmitted`: called with the return value from the `sendTransaction` call that submits the transaction to the network for processing
  - `onProgress`: called with each return value of `getTransaction` that checks on the ongoing status of the transaction

  For example, a `watcher` like this:

  ```ts
  await tx.signAndSend({ watcher: {
    onSubmitted: ({ status, hash, latestLedger }) => {
      console.log({ status, hash, latestLedger });
    },
    onProgress: ({ status, txHash, latestLedger }) => {
      console.log({ status, txHash, latestLedger });
    }
  }});
  ```

  ...will result in output like:

  ```
  {
    status: 'PENDING',
    hash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
    latestLedger: 25076
  }
  {
    status: 'NOT_FOUND',
    txHash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
    latestLedger: 25076
  }
  {
    status: 'SUCCESS',
    txHash: '8239a5c6a3248966291a202bab2ba393dabc872947b5ee4224921b071850b021',
    latestLedger: 25077
  }
  ```

### Fixed
* Fix the issue of transaction submission failure in a no axios environment ([#1176](https://github.com/stellar/js-stellar-sdk/pull/1176)).


## [v13.3.0](https://github.com/stellar/js-stellar-sdk/compare/v13.2.0...v13.3.0)

### Added
* Add `includeFailed` to `PaymentCallBuilder` for including failed transactions in calls ([#1168](https://github.com/stellar/js-stellar-sdk/pull/1168)).

### Fixed
* Ensure that `rpc.Api.GetTransactionsResponse.transactions` is always a valid array ([#1162](https://github.com/stellar/js-stellar-sdk/pull/1162)).


## [v13.2.0](https://github.com/stellar/js-stellar-sdk/compare/v13.1.0...v13.2.0)

### Added
* Support passing in an optional `options.address` to the `contract.Client.deploy` method ([#1158](https://github.com/stellar/js-stellar-sdk/pull/1158)).

### Fixed
* Extend support for parsing contract specifications in environments that don't have WebAssembly compilers ([#1157](https://github.com/stellar/js-stellar-sdk/pull/1157)).
* Upgraded `@stellar/stellar-base` dependency to latest version ([#1159](https://github.com/stellar/js-stellar-sdk/pull/1159)).


## [v13.1.0](https://github.com/stellar/js-stellar-sdk/compare/v13.0.0...v13.1.0)

### Added
* Added `Horizon.Server.root` to obtain information from the Horizon root endpoint ([#1122](https://github.com/stellar/js-stellar-sdk/pull/1122/)).

### Fixed
* When using a friendbot that points to a Horizon instance that has ledger metadata disabled, you can no longer extract the account sequence from the response. Instead, we hit RPC directly ([#1107](https://github.com/stellar/js-stellar-sdk/pull/1107/)).
* `rpc.Server.getEvents()` now correctly returns the `cursor` field at the top-level response ([#1124](https://github.com/stellar/js-stellar-sdk/pull/1124)).


## [v13.0.0](https://github.com/stellar/js-stellar-sdk/compare/v12.3.0...v13.0.0)
This is a direct re-tag of rc.2 with the only change being an upgrade to the `stellar-base` library to incorporate a patch release. Nonetheless, the entire changelog from the prior major version here is replicated for a comprehensive view on what's broken, added, and fixed.

### Breaking Changes
- We stopped supporting Node 18 explicitly a while ago, but now the Babelification of the codebase will transform to Node 18 instead of 16.

#### TypeScript Bindings: the `contract` module.
- `contract.AssembledTransaction#signAuthEntries` now takes an `address` instead of a `publicKey`. This brings the API more inline with its actual functionality: It can be used to sign all the auth entries for a particular _address_, whether that is the address of an account (public key) or a contract. ([#1044](https://github.com/stellar/js-stellar-sdk/pull/1044)).
- The `ClientOptions.signTransaction` type has been updated to reflect the latest [SEP-43](https://stellar.org/protocol/sep-43#wallet-interface-format) protocol, which matches the latest major version of Freighter and other wallets. It now accepts `address`, `submit`, and `submitUrl` options, and it returns a promise containing the `signedTxXdr` and the `signerAddress`. It now also returns an `Error` type if an error occurs during signing.
  * `basicNodeSigner` has been updated to reflect this new type.
- `ClientOptions.signAuthEntry` type has been updated to reflect the [SEP-43](https://stellar.org/protocol/sep-43#wallet-interface-format) protocol, which returns a promise containing the `signerAddress` in addition to the `signAuthEntry` that was returned previously. It also can return an `Error` type.
- `SentTransaction.init` and `new SentTransaction` now take _one_ (1) argument instead of _two_ (2). The first argument had previously been deprecated and ignored. To update:
```diff
-SentTransaction(nonsense, realStuff)
+SentTransaction(realStuff)
-new SentTransaction(nonsense, realStuff)
+new SentTransaction(realStuff)
```

#### Server APIs: the `rpc` and `Horizon` modules.
- Deprecated RPC APIs have been removed ([#1084](https://github.com/stellar/js-stellar-sdk/pull/1084)):
  * `simulateTransaction`'s `cost` field is removed
  * `rpc.Server.getEvents`'s `pagingToken` field is deprecated, use `cursor` instead
- Deprecated Horizon APIs have been removed (deprecated since [v10.0.1](https://github.com/stellar/js-stellar-sdk/releases/tag/v10.0.1), []()):
  * removed fields `transaction_count`, `base_fee`, and `base_reserve`
  * removed fields `num_accounts` and `amount` from assets
- The `SorobanRpc` import, previously deprecated, has been removed. You can import `rpc` instead:
```diff
-import { SorobanRpc } from '@stellar/stellar-sdk'
+import { rpc } from '@stellar/stellar-sdk'
// alternatively, you can also import from the `rpc` entrypoint:
import { Server } from '@stellar/stellar-sdk/rpc'
```

### Added

#### TypeScript Bindings: the `contract` module.
* `contract.Client` now has a static `deploy` method that can be used to deploy a contract instance from an existing uploaded/"installed" Wasm hash. The first arguments to this method are the arguments for the contract's `__constructor` method in accordance with [CAP-42](https://stellar.org/protocol/cap-42) ([#1086](https://github.com/stellar/js-stellar-sdk/pull/1086/)). For example, using the `increment` test contract as modified in https://github.com/stellar/soroban-test-examples/pull/2/files#diff-8734809100be3803c3ce38064730b4578074d7c2dc5fb7c05ca802b2248b18afR10-R45:
```typescript
const tx = await contract.Client.deploy(
  { counter: 42 },
  {
    networkPassphrase,
    rpcUrl,
    wasmHash: uploadedWasmHash,
    publicKey: someKeypair.publicKey(),
    ...basicNodeSigner(someKeypair, networkPassphrase),
  },
);
const { result: client } = await tx.signAndSend();
const t = await client.get();
expect(t.result, 42);
```
* `contract.AssembledTransaction#signAuthEntries` now allows you to override `authorizeEntry`. This can be used to streamline novel workflows using cross-contract auth. ([#1044](https://github.com/stellar/js-stellar-sdk/pull/1044)).

#### Server modules: the `rpc`, `Horizon`, and `stellartoml` modules.
* `Horizon.ServerApi` now has an `EffectType` exported so that you can compare and infer effect types directly ([#1099](https://github.com/stellar/js-stellar-sdk/pull/1099)).
* `Horizon.ServerApi.Trade` type now has a `type_i` field for type inference ([#1099](https://github.com/stellar/js-stellar-sdk/pull/1099)).
* All effects now expose their type as an exact string ([#947](https://github.com/stellar/js-stellar-sdk/pull/947)).
* `stellartoml.Resolver.resolve` now has a `allowedRedirects` option to configure the number of allowed redirects to follow when resolving a stellar toml file.
* `rpc.Server.getEvents` now returns a `cursor` field that matches `pagingToken` and `id`
* `rpc.Server.getTransactions` now returns a `txHash` field
* `rpc.Server` has two new methods:
  - `pollTransaction` to retry transaction retrieval ([#1092]https://github.com/stellar/js-stellar-sdk/pull/1092), and
  - `getSACBalance` to fetch the balance of a built-in Stellar Asset Contract token held by a contract ([#1046](https://github.com/stellar/js-stellar-sdk/pull/1046)), returning this schema:
```typescript
export interface BalanceResponse {
  latestLedger: number;
  /** present only on success, otherwise request malformed or no balance */
  balanceEntry?: {
    /** a 64-bit integer */
    amount: string;
    authorized: boolean;
    clawback: boolean;

    lastModifiedLedgerSeq?: number;
    liveUntilLedgerSeq?: number;
  };
}
```

#### New bundles without dependencies
- You can now build the browser bundle without various dependencies:
  * Set `USE_AXIOS=false` to build without the `axios` dependency: this will build `stellar-sdk-no-axios.js` and `stellar-sdk-no-axios.min.js` in the `dist/` directory, or just run `yarn build:browser:no-axios` to generate these files.
  * You can import Node packages without the `axios` dependency via `@stellar/stellar-sdk/no-axios`. For Node environments that don't support modern imports, use `@stellar/stellar-sdk/lib/no-axios/index`.
  * Set `USE_EVENTSOURCE=false` to build without the `eventsource` dependency: this will build `stellar-sdk-no-eventsource.js` and `stellar-sdk-no-eventsource.min.js` in the `dist/` directory, or just run `yarn build:browser:no-eventsource` to generate these files.
  * You can import Node packages without the `eventsource` dependency via `@stellar/stellar-sdk/no-eventsource`. For Node.js environments that don't support modern imports, use `@stellar/stellar-sdk/lib/no-eventsource/index`.
  * To use a minimal build without both Axios and EventSource, use `stellar-sdk-minimal.js` for the browser build and import from `@stellar/stellar-sdk/minimal` for the Node package.

### Fixed
- `contract.AssembledTransaction#nonInvokerSigningBy` now correctly returns contract addresses, in instances of cross-contract auth, rather than throwing an error. `sign` will ignore these contract addresses, since auth happens via cross-contract call ([#1044](https://github.com/stellar/js-stellar-sdk/pull/1044)).
- `buildInvocationTree` now correctly handles V2 contract creation and displays constructor args ([js-stellar-base#785](https://github.com/stellar/js-stellar-base/pull/785)).


## [v13.0.0-rc.2](https://github.com/stellar/js-stellar-sdk/compare/v13.0.0-rc.1...v13.0.0-rc.2)

### Breaking Changes
- The `ClientOptions.signTransaction` type has been updated to reflect the latest [SEP-43](https://stellar.org/protocol/sep-43#wallet-interface-format) protocol, which matches the latest major version of Freighter and other wallets. It now accepts `address`, `submit`, and `submitUrl` options, and it returns a promise containing the `signedTxXdr` and the `signerAddress`. It now also returns an `Error` type if an error occurs during signing.
  * `basicNodeSigner` has been updated to reflect the new type.
- `ClientOptions.signAuthEntry` type has also been updated to reflect the [SEP-43](https://stellar.org/protocol/sep-43#wallet-interface-format) protocol, which also returns a promise containing the `signerAddress` in addition to the `signAuthEntry` that was returned previously. It also can return an `Error` type.

### Added
* `contract.Client` now has a static `deploy` method that can be used to deploy a contract instance from an existing uploaded/"installed" Wasm hash. The first arguments to this method are the arguments for the contract's `__constructor` method in accordance with CAP-42 ([#1086](https://github.com/stellar/js-stellar-sdk/pull/1086/)).

For example, using the `increment` test contract as modified in https://github.com/stellar/soroban-test-examples/pull/2/files#diff-8734809100be3803c3ce38064730b4578074d7c2dc5fb7c05ca802b2248b18afR10-R45:
```typescript
  const tx = await contract.Client.deploy(
    { counter: 42 },
    {
      networkPassphrase,
      rpcUrl,
      wasmHash: uploadedWasmHash,
      publicKey: someKeypair.publicKey(),
      ...basicNodeSigner(someKeypair, networkPassphrase),
    },
  );
  const { result: client } = await tx.signAndSend();
  const t = await client.get();
  expect(t.result, 42);
```
* `Horizon.ServerApi` now has an `EffectType` exported so that you can compare and infer effect types directly ([#1099](https://github.com/stellar/js-stellar-sdk/pull/1099)).
* `Horizon.ServerApi.Trade` type now has a `type_i` field for type inference.
* All effects now expose their type as an exact string ([#947](https://github.com/stellar/js-stellar-sdk/pull/947)).
* `stellartoml-Resolver.resolve` now has a `allowedRedirects` option to configure the number of allowed redirects to follow when resolving a stellar toml file.


## [v13.0.0-rc.1](https://github.com/stellar/js-stellar-sdk/compare/v13.0.0-beta.1...v13.0.0-rc.1)

### Breaking Changes
- Deprecated RPC APIs have been removed ([#1084](https://github.com/stellar/js-stellar-sdk/pull/1084)):
  * `simulateTransaction`'s `cost` field is removed
  * `getEvents` returns a `cursor` field that matches `pagingToken` and `id`
  * `getTransactions` returns a `txHash` field
- Horizon Server API types: removed fields `transaction_count`, `base_fee`, and `base_reserve` (deprecated since [v10.0.1](https://github.com/stellar/js-stellar-sdk/releases/tag/v10.0.1))
- `SentTransaction.init` and `new SentTransaction` now take _one_ (1) argument instead of _two_ (2). The first argument had previously been deprecated and ignored. To update:
  ```diff
  -SentTransaction(nonsense, realStuff)
  +SentTransaction(realStuff)
  -new SentTransaction(nonsense, realStuff)
  +new SentTransaction(realStuff)
  ```
- `SorobanRpc` import, previously deprecated, has been removed. You can import `rpc` instead:
  ```diff
  -import { SorobanRpc } from '@stellar/stellar-sdk'
  +import { rpc } from '@stellar/stellar-sdk'
  ```

  As an alternative, you can also import from the `rpc` entrypoint:

  ```ts
  import { Server } from '@stellar/stellar-sdk/rpc'
  ```


### Added
- `rpc.Server` now has a `pollTransaction` method to retry transaction retrieval ([#1092]https://github.com/stellar/js-stellar-sdk/pull/1092).


## [v13.0.0-beta.1](https://github.com/stellar/js-stellar-sdk/compare/v12.3.0...v13.0.0-beta.1)

### Breaking Changes
- `contract.AssembledTransaction#signAuthEntries` now takes an `address` instead of a `publicKey`. This brings the API more inline with its actual functionality: It can be used to sign all the auth entries for a particular _address_, whether that is the address of an account (public key) or a contract. ([#1044](https://github.com/stellar/js-stellar-sdk/pull/1044)).
- The Node.js code will now Babelify to Node 18 instead of Node 16, but we stopped supporting Node 16 long ago so this shouldn't be a breaking change.

### Added
- You can now build the browser bundle without various dependencies:
  * Set `USE_AXIOS=false` to build without the `axios` dependency: this will build `stellar-sdk-no-axios.js` and `stellar-sdk-no-axios.min.js` in the `dist/` directory, or just run `yarn build:browser:no-axios` to generate these files.
  * You can import Node packages without the `axios` dependency via `@stellar/stellar-sdk/no-axios`. For Node environments that don't support modern imports, use `@stellar/stellar-sdk/lib/no-axios/index`.
  * Set `USE_EVENTSOURCE=false` to build without the `eventsource` dependency: this will build `stellar-sdk-no-eventsource.js` and `stellar-sdk-no-eventsource.min.js` in the `dist/` directory, or just run `yarn build:browser:no-eventsource` to generate these files.
  * You can import Node packages without the `eventsource` dependency via `@stellar/stellar-sdk/no-eventsource`. For Node.js environments that don't support modern imports, use `@stellar/stellar-sdk/lib/no-eventsource/index`.
  * To use a minimal build without both Axios and EventSource, use `stellar-sdk-minimal.js` for the browser build and import from `@stellar/stellar-sdk/minimal` for the Node package.
- `contract.AssembledTransaction#signAuthEntries` now allows you to override `authorizeEntry`. This can be used to streamline novel workflows using cross-contract auth. (#1044)
- `rpc.Server` now has a `getSACBalance` helper which lets you fetch the balance of a built-in Stellar Asset Contract token held by a contract ([#1046](https://github.com/stellar/js-stellar-sdk/pull/1046)):
```typescript
export interface BalanceResponse {
  latestLedger: number;
  /** present only on success, otherwise request malformed or no balance */
  balanceEntry?: {
    /** a 64-bit integer */
    amount: string;
    authorized: boolean;
    clawback: boolean;

    lastModifiedLedgerSeq?: number;
    liveUntilLedgerSeq?: number;
  };
}
```

### Fixed
- `contract.AssembledTransaction#nonInvokerSigningBy` now correctly returns contract addresses, in instances of cross-contract auth, rather than throwing an error. `sign` will ignore these contract addresses, since auth happens via cross-contract call ([#1044](https://github.com/stellar/js-stellar-sdk/pull/1044)).


## [v12.3.0](https://github.com/stellar/js-stellar-sdk/compare/v12.2.0...v12.3.0)

### Added
- `rpc.Server` now has a `getTransactions`, which has the same response schema as `getTransactions` except with bundles of transactions ([#1037](https://github.com/stellar/js-stellar-sdk/pull/1037)).
- `rpc.Server` now has a `getVersionInfo` method which reports version information of the RPC instance it is connected to ([#1028](https://github.com/stellar/js-stellar-sdk/issues/1028)):

```typescript
export interface GetVersionInfoResponse {
  version: string;
  commit_hash: string;
  build_time_stamp: string;
  captive_core_version: string;
  protocol_version: number;
}
```

### Fixed
- Lower authorization entry's default signature expiration to ~8min for security reasons ([#1023](https://github.com/stellar/js-stellar-sdk/pull/1023)).
- Remove `statusText` error check to broaden compatibility ([#1001](https://github.com/stellar/js-stellar-sdk/pull/1001)).
- Upgraded `stellar-base` which includes various fixes ([release notes](https://github.com/stellar/js-stellar-base/releases/tag/v12.1.1), [#1045](https://github.com/stellar/js-stellar-sdk/pull/1045)).


## [v12.2.0](https://github.com/stellar/js-stellar-sdk/compare/v12.1.0...v12.2.0)

### Fixed
- `@stellar/stellar-base` and its underlying dependency `@stellar/js-xdr` have been upgraded to their latest versions; reference their release notes ([v12.1.0](https://github.com/stellar/js-stellar-base/releases/tag/v12.1.0) and [v3.1.2](https://github.com/stellar/js-xdr/releases/tag/v3.1.2), respectively) for details ([#1013](https://github.com/stellar/js-stellar-sdk/pull/1013)).

### Added
- You can now pass custom headers to both `rpc.Server` and `Horizon.Server` ([#1013](https://github.com/stellar/js-stellar-sdk/pull/1013)):
```typescript
import { Server } from "@stellar/stellar-sdk/rpc";

const s = new Server("<some URL>", { headers: { "X-Custom-Header": "hello" }})
```
- `Horizon.Server` now supports the new `POST /transactions_async` endpoint via the `submitAsyncTransaction` method ([#989](https://github.com/stellar/js-stellar-sdk/pull/989)). Its purpose is to provide an immediate response to the submission rather than waiting for Horizon to determine its status. The response schema is as follows:
```typescript
interface SubmitAsyncTransactionResponse {
  // the submitted transaction hash
  hash: string;
  // one of "PENDING", "DUPLICATE", "TRY_AGAIN_LATER", or "ERROR"
  tx_status: string;
  // a base64-encoded xdr.TransactionResult iff `tx_status` is "ERROR"
  error_result_xdr: string;
}
```
- `rpc.Server` now has a `getFeeStats` method which retrieves fee statistics for a previous chunk of ledgers to provide users with a way to provide informed decisions about getting their transactions included in the following ledgers ([#998](https://github.com/stellar/js-stellar-sdk/issues/998)):
```typescript
export interface GetFeeStatsResponse {
  sorobanInclusionFee: FeeDistribution;
  inclusionFee: FeeDistribution;
  latestLedger: number; // uint32
}

interface FeeDistribution {
  max: string;  // uint64
  min: string;  // uint64
  mode: string; // uint64
  p10: string;  // uint64
  p20: string;  // uint64
  p30: string;  // uint64
  p40: string;  // uint64
  p50: string;  // uint64
  p60: string;  // uint64
  p70: string;  // uint64
  p80: string;  // uint64
  p90: string;  // uint64
  p95: string;  // uint64
  p99: string;  // uint64
  transactionCount: string; // uint32
  ledgerCount: number;      // uint32
}
```


## [v12.1.0](https://github.com/stellar/js-stellar-sdk/compare/v12.0.1...v12.1.0)

### Added
- `contract` now exports the `DEFAULT_TIMEOUT` ([#984](https://github.com/stellar/js-stellar-sdk/pull/984)).
- `contract.AssembledTransaction` now has:
  - `toXDR` and `fromXDR` methods for serializing the transaction to and from XDR. These methods should be used in place of `AssembledTransaction.toJSON` and `AssembledTransaction.fromJSON`for multi-auth signing. The JSON methods are now deprecated. **Note:** you must now call `simulate` on the transaction before the final `signAndSend` call after all required signatures are gathered when using the XDR methods ([#977](https://github.com/stellar/js-stellar-sdk/pull/977)).
  - a `restoreFootprint` method which accepts the `restorePreamble` returned when a simulation call fails due to some contract state that has expired. When invoking a contract function, one can now set `restore` to `true` in the `MethodOptions`. When enabled, a `restoreFootprint` transaction will be created and await signing when required ([#991](https://github.com/stellar/js-stellar-sdk/pull/991)).
  - separate `sign` and `send` methods so that you can sign a transaction without sending it (`signAndSend` still works as before; [#922](https://github.com/stellar/js-stellar-sdk/pull/992)).
- `contract.Client` now has a `txFromXDR` method which should be used in place of `txFromJSON` for multi-auth signing ([#977](https://github.com/stellar/js-stellar-sdk/pull/977)).

### Deprecated
- In `contract.AssembledTransaction`, `toJSON` and `fromJSON` should be replaced with `toXDR` and `fromXDR`.
- In `contract.Client`, `txFromJSON` should be replaced with `txFromXDR`.

### Fixed
- If you edit an `AssembledTransaction` with `tx.raw = cloneFrom(tx.build)`, the `tx.simulationData` will now be updated correctly ([#985](https://github.com/stellar/js-stellar-sdk/pull/985)).


## [v12.0.1](https://github.com/stellar/js-stellar-sdk/compare/v11.3.0...v12.0.1)

- This is a re-tag of `v12.0.0-rc.3` with dependency updates and a single new feature.

### Added
- `rpc.server.simulateTransaction` now supports an optional `stateChanges?: LedgerEntryChange[]` field ([#963](https://github.com/stellar/js-stellar-sdk/pull/963)):
  * If `Before` is omitted, it constitutes a creation, if `After` is omitted, it constitutes a deletions, note that `Before` and `After` cannot be omitted at the same time. Each item follows this schema:

```typescript
interface LedgerEntryChange {
  type: number;
  key: xdr.LedgerKey;
  before: xdr.LedgerEntry | null;
  after: xdr.LedgerEntry | null;
}
```


## [v12.0.0-rc.3](https://github.com/stellar/js-stellar-sdk/compare/v11.3.0...v12.0.0-rc.3)

### Breaking Changes

- `ContractClient` functionality previously added in [v11.3.0](https://github.com/stellar/js-stellar-sdk/releases/tag/v11.3.0) was exported in a non-standard way. You can now import it as any other `stellar-sdk` module ([#962](https://github.com/stellar/js-stellar-sdk/pull/962)):

```diff
-import { ContractClient } from '@stellar/stellar-sdk/lib/contract_client'
+import { contract } from '@stellar/stellar-sdk'
+const { Client } = contract
```

  Note that this top-level `contract` export is a container for ContractClient and related functionality. The `ContractClient` class is now available at `contract.Client`, as shown. Further note that there is a capitalized `Contract` export as well, which comes [from stellar-base](https://github.com/stellar/js-stellar-base/blob/b96281b9b3f94af23a913f93bdb62477f5434ccc/src/contract.js#L6-L19). You can remember which is which because capital-C `Contract` is a class, whereas lowercase-c `contract` is a container/module with a bunch of classes, functions, and types.

  Additionally, this is available from the `/contract` entrypoint, if your version of Node [and TypeScript](https://stackoverflow.com/a/70020984/249801) support [the `exports` declaration](https://nodejs.org/api/packages.html#exports). Finally, some of its exports have been renamed:

```diff
import {
-  ContractClient,
+  Client,
   AssembledTransaction,
-  ContractClientOptions,
+  ClientOptions,
   SentTransaction,
-} from '@stellar/stellar-sdk/lib/contract_client'
+} from '@stellar/stellar-sdk/contract'
```

- The `ContractSpec` class is now nested under the `contract` module, and has been **renamed** to `Spec` ([#962](https://github.com/stellar/js-stellar-sdk/pull/962)). Alternatively, you can import this from the `contract` entrypoint, if your version of Node [and TypeScript](https://stackoverflow.com/a/70020984/249801) support [the `exports` declaration](https://nodejs.org/api/packages.html#exports):

```diff
-import { ContractSpec } from '@stellar/stellar-sdk'
+import { contract } from '@stellar/stellar-sdk'
+const { Spec } = contract
// OR
+import { Spec } from '@stellar/stellar-sdk/contract'
```

- Previously, `AssembledTransaction.signAndSend()` would return a `SentTransaction` even if the transaction was never finalized. That is, if it successfully sent the transaction to the network, but the transaction was still `status: 'PENDING'`, then it would `console.error` an error message, but return the indeterminate transaction anyhow. **It now throws** a `SentTransaction.Errors.TransactionStillPending` error with that error message instead ([#962](https://github.com/stellar/js-stellar-sdk/pull/962)).

### Deprecated

- `SorobanRpc` module is now also exported as `rpc` ([#962](https://github.com/stellar/js-stellar-sdk/pull/962)). You can import it with either name for now, but `SorobanRpc` will be removed in a future release:

```diff
-import { SorobanRpc } from '@stellar/stellar-sdk'
+import { rpc } from '@stellar/stellar-sdk'
```

  You can also now import it at the `/rpc` entrypoint, if your version of Node [and TypeScript](https://stackoverflow.com/a/70020984/249801) support [the `exports` declaration](https://nodejs.org/api/packages.html#exports).

```diff
-import { SorobanRpc } from '@stellar/stellar-sdk'
-const { Api } = SorobanRpc
+import { Api } from '@stellar/stellar-sdk/rpc'
```

### Added
* New methods on `contract.Client` ([#960](https://github.com/stellar/js-stellar-sdk/pull/960)):
  - `from(opts: ContractClientOptions)` instantiates `contract.Client` by fetching the `contractId`'s WASM from the network to fill out the client's `ContractSpec`.
  - `fromWasm` and `fromWasmHash` methods to instantiate a `contract.Client` when you already have the WASM bytes or hash alongside the `contract.ClientOptions`.
* New methods on `rpc.Server` ([#960](https://github.com/stellar/js-stellar-sdk/pull/960)):
  - `getContractWasmByContractId` and `getContractWasmByHash` to retrieve a contract's WASM bytecode via its `contractId` or `wasmHash`, respectively.

### Fixed
* The breaking changes above (strictly speaking, they are not breaking changes because importing from the inner guts of the SDK is not supported) enable the `contract` module to be used in non-Node environments.


## [v12.0.0-rc.2](https://github.com/stellar/js-stellar-sdk/compare/v11.3.0...v12.0.0-rc.2)

**This update supports Protocol 21**. It is an additive change to the protocol so there are no true backwards incompatibilities, but your software may break if you encounter new unexpected fields from this Protocol ([#949](https://github.com/stellar/js-stellar-sdk/pull/949)).

### Breaking Changes
* The **default timeout for transaction calls is now set to 300 seconds (5 minutes)** from the previous default of 10 seconds. 10 seconds is often not enough time to review transactions before signing, especially in Freighter or using a hardware wallet like a Ledger, which would cause a `txTooLate` error response from the server. Five minutes is also the value used by the CLI, so this brings the two into alignment ([#956](https://github.com/stellar/js-stellar-sdk/pull/956)).

### Fixed
* Dependencies have been properly updated to pull in Protocol 21 XDR ([#959](https://github.com/stellar/js-stellar-sdk/pull/959)).


## [v12.0.0-rc.1](https://github.com/stellar/js-stellar-sdk/compare/v11.3.0...v12.0.0-rc.1)

### Breaking Changes
* **This update supports Protocol 21**. It is an additive change to the protocol so there are no true backwards incompatibilities, but your software may break if you encounter new unexpected fields from this Protocol ([#949](https://github.com/stellar/js-stellar-sdk/pull/949)).

### Fixed
* Each item in the `GetEventsResponse.events` list will now have a `txHash` item corresponding to the transaction hash that triggered a particular event ([#939](https://github.com/stellar/js-stellar-sdk/pull/939)).
* `ContractClient` now properly handles methods that take no arguments by making `MethodOptions` the only parameter, bringing it inline with the types generated by Soroban CLI's `soroban contract bindings typescript` ([#940](https://github.com/stellar/js-stellar-sdk/pull/940)).
* `ContractClient` now allows `publicKey` to be undefined ([#941](https://github.com/stellar/js-stellar-sdk/pull/941)).
* `SentTransaction` will only pass `allowHttp` if (and only if) its corresponding `AssembledTransaction#options` config allowed it ([#952](https://github.com/stellar/js-stellar-sdk/pull/952)).
* `SentTransaction` will now modify the time bounds of the transaction to be `timeoutInSeconds` seconds after the transaction has been simulated. Previously this was set when the transaction is built, before the simulation. This makes the time bounds line up with the timeout retry logic in `SentTransaction`.

## [v11.3.0](https://github.com/stellar/js-stellar-sdk/compare/v11.2.2...v11.3.0)

### Added
* Introduces an entire suite of helpers to assist with interacting with smart contracts ([#929](https://github.com/stellar/js-stellar-sdk/pull/929)):
  - `ContractClient`: generate a class from the contract specification where each Rust contract method gets a matching method in this class. Each method returns an `AssembledTransaction` that can be used to modify, simulate, decode results, and possibly sign, & submit the transaction.
  - `AssembledTransaction`: used to wrap a transaction-under-construction and provide high-level interfaces to the most common workflows, while still providing access to low-level transaction manipulation.
  - `SentTransaction`: transaction sent to the Soroban network, in two steps - initial submission and waiting for it to finalize to get the result (retried with exponential backoff)

### Fixed
* Upgrade underlying dependencies, including `@stellar/js-xdr` which should broaden compatibility to pre-ES2016 environments ([#932](https://github.com/stellar/js-stellar-sdk/pull/932), [#930](https://github.com/stellar/js-stellar-sdk/pull/930)).


### Fixed
* `SorobanRpc`: remove all instances of array-based parsing to conform to future breaking changes in Soroban RPC ([#924](https://github.com/stellar/js-stellar-sdk/pull/924)).


## [v11.2.2](https://github.com/stellar/js-stellar-sdk/compare/v11.2.1...v11.2.2)

### Fixed
* Event streaming tests now pass on Node 20, which seems to have tighter conformance to the spec ([#917](https://github.com/stellar/js-stellar-sdk/pull/917)).
* `@stellar/stellar-base` has been upgraded to its latest major version ([#918](https://github.com/stellar/js-stellar-sdk/pull/918), see [v11.0.0](https://github.com/stellar/js-stellar-base/releases/tag/v11.0.0) for release notes).


## [v11.2.1](https://github.com/stellar/js-stellar-sdk/compare/v11.2.0...v11.2.1)

### Fixed
* An unnecessary dependency has been removed which was causing a TypeScript error in certain environments ([#912](https://github.com/stellar/js-stellar-sdk/pull/912)).
* Dependencies have been upgraded (see [`stellar-base@v10.0.2`](https://github.com/stellar/js-stellar-base/releases/tag/v10.0.2) for release notes, [#913](https://github.com/stellar/js-stellar-sdk/pull/913)).


## [v11.2.0](https://github.com/stellar/js-stellar-sdk/compare/v11.1.0...v11.2.0)

### Added
* Support for the new, optional `diagnosticEventsXdr` field on the `SorobanRpc.Server.sendTransaction` method. The raw field will be present when using the `_sendTransaction` method, while the normal method will have an already-parsed `diagnosticEvents: xdr.DiagnosticEvent[]` field, instead ([#905](https://github.com/stellar/js-stellar-sdk/pull/905)).
* A new exported interface `SorobanRpc.Api.EventResponse` so that developers can type-check individual events ([#904](https://github.com/stellar/js-stellar-sdk/pull/904)).

### Updated
* Dependencies have been updated to their latest versions ([#906](https://github.com/stellar/js-stellar-sdk/pull/906), [#908](https://github.com/stellar/js-stellar-sdk/pull/908)).


## [v11.1.0](https://github.com/stellar/js-stellar-sdk/compare/v11.0.1...v11.1.0)

### Added
* `SorobanRpc.Server.simulateTransaction` now supports an optional `addlResources` parameter to allow users to specify additional resources that they want to include in a simulation ([#896](https://github.com/stellar/js-stellar-sdk/pull/896)).
* `ContractSpec` now has a `jsonSchema()` method to generate a [JSON Schema](https://json-schema.org/) for a particular contract specification ([#889](https://github.com/stellar/js-stellar-sdk/pull/889)).

### Fixed
* All dependencies have been updated to their latest versions, including `stellar-base` to [v10.0.1](https://github.com/stellar/js-stellar-base/releases/tag/v10.0.1) which included a small patch ([#897](https://github.com/stellar/js-stellar-sdk/pull/897)).


## [v11.0.1](https://github.com/stellar/js-stellar-sdk/compare/v10.2.1...v11.0.0)

### Fixed
* `SorobanRpc.Server.getEvents` uses the correct type for the start ledger.


## [v11.0.0](https://github.com/stellar/js-stellar-sdk/compare/v10.2.1...v11.0.0)

### Breaking Changes

* The package has been renamed to `@stellar/stellar-sdk`.
* The new minimum supported version is Node 18.
* The `PaymentCallBuilder` was incorrectly indicating that it would return a collection of `Payment` records, while [in reality](https://developers.stellar.org/api/horizon/resources/list-all-payments) it can return a handful of "payment-like" records ([#885](https://github.com/stellar/js-stellar-sdk/pull/885)).

### Fixed
* The `SorobanRpc.Server.getEvents` method now correctly parses responses without a `contractId` field set. The `events[i].contractId` field on an event is now optional, omitted if there was no ID for the event (e.g. system events;  ([#883](https://github.com/stellar/js-stellar-sdk/pull/883))).


## [v11.0.0-beta.6](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.5...v11.0.0-beta.6)

### Fixed
* The `stellar-base` library has been upgraded to `beta.4` which contains a bugfix for large sequence numbers ([#877](https://github.com/stellar/js-stellar-sdk/pull/877)).
* The `SorobanRpc.Server.getTransaction()` method will now return the full response when encountering a `FAILED` transaction result ([#872](https://github.com/stellar/js-stellar-sdk/pull/872)).
* The `SorobanRpc.Server.getEvents()` method will correctly parse the event value (which is an `xdr.ScVal` rather than an `xdr.DiagnosticEvent`, see the modified `SorobanRpc.Api.EventResponse.value`; [#876](https://github.com/stellar/js-stellar-sdk/pull/876)).


## [v11.0.0-beta.5](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.4...v11.0.0-beta.5)

### Breaking Changes
* The `soroban-client` library ([stellar/js-soroban-client](https://github.com/stellar/js-soroban-client)) has been merged into this package, causing significant breaking changes in the module structure ([#860](https://github.com/stellar/js-stellar-sdk/pull/860)):
  - The namespaces have changed to move each server-dependent component into its own module. Shared components (e.g. `TransactionBuilder`) are still in the top level, Horizon-specific interactions are in the `Horizon` namespace (i.e. `Server` is now `Horizon.Server`), and new Soroban RPC interactions are in the `SorobanRpc` namespace.
  - There is a [detailed migration guide](https://gist.github.com/Shaptic/5ce4f16d9cce7118f391fbde398c2f30) available to outline both the literal (i.e. necessary code changes) and philosophical (i.e. how to find certain functionality) changes needed to adapt to this merge.
* The `SorobanRpc.Server.prepareTransaction` and `SorobanRpc.assembleTransaction` methods no longer need an optional `networkPassphrase` parameter, because it is implicitly part of the transaction already ([#870](https://github.com/stellar/js-stellar-sdk/pull/870)).


## [v11.0.0-beta.4](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.3...v11.0.0-beta.4)

### Fixed
- The `stellar-base` dependency has been pinned to a specific version to avoid incorrect semver resolution ([#867](https://github.com/stellar/js-stellar-sdk/pull/867)).


## [v11.0.0-beta.3](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.2...v11.0.0-beta.3)

### Fixed
- Fix a webpack error preventing correct exports of the SDK for browsers ([#862](https://github.com/stellar/js-stellar-sdk/pull/862)).


## [v11.0.0-beta.2](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.1...v11.0.0-beta.2)

### Breaking Changes
- Certain effects have been renamed to align better with the "tense" that other structures have ([#844](https://github.com/stellar/js-stellar-sdk/pull/844)):
  * `DepositLiquidityEffect` -> `LiquidityPoolDeposited`
  * `WithdrawLiquidityEffect` -> `LiquidityPoolWithdrew`
  * `LiquidityPoolTradeEffect` -> `LiquidityPoolTrade`
  * `LiquidityPoolCreatedEffect` -> `LiquidityPoolCreated`
  * `LiquidityPoolRevokedEffect` -> `LiquidityPoolRevoked`
  * `LiquidityPoolRemovedEffect` -> `LiquidityPoolRemoved`

### Add
- New effects have been added to support Protocol 20 (Soroban) ([#842](https://github.com/stellar/js-stellar-sdk/pull/842)):
  * `ContractCredited` occurs when a Stellar asset moves **into** its corresponding Stellar Asset Contract instance
  * `ContractDebited` occurs when a Stellar asset moves **out of** its corresponding Stellar Asset Contract instance
- Asset stat records (`ServerApi.AssetRecord`) contain two new fields to support the Protocol 20 (Soroban) release ([#841](https://github.com/stellar/js-stellar-sdk/pull/841)):
  * `num_contracts` - the integer quantity of contracts that hold this asset
  * `contracts_amount` - the total units of that asset held by contracts
- New operation responses ([#845](https://github.com/stellar/js-stellar-sdk/pull/845)):
  * `invokeHostFunction`: see `Horizon.InvokeHostFunctionOperationResponse`
  * `bumpFootprintExpiration`: see `Horizon.BumpFootprintExpirationOperationResponse`
  * `restoreFootprint`: see `Horizon.RestoreFootprintOperationResponse`
  * You can refer to the actual definitions for details, but the gist of the schemas is below:
```ts
interface InvokeHostFunctionOperationResponse {
  function: string;
  parameters: {
    value: string;
    type: string;
  }[];
  address: string;
  salt: string;
  asset_balance_changes: {
    type: string;
    from: string;
    to: string;
    amount: string;
  }[];
}
interface BumpFootprintExpirationOperationResponse {
  ledgersToExpire: string;
}
interface RestoreFootprintOperationResponse {};
```

### Fixed
- Some effect definitions that were missing have been added ([#842](https://github.com/stellar/js-stellar-sdk/pull/842)):
  * `ClaimableBalanceClawedBack` is now defined
  * `type EffectRecord` now has all of the effect types
- The `stellar-base` library has been upgraded to support the latest Protocol 20 XDR schema and all Soroban functionality ([]()).


## [v11.0.0-beta.1](https://github.com/stellar/js-stellar-sdk/compare/v11.0.0-beta.0...v11.0.0-beta.1)

### Update

- Bundle size has decreased by dropping unnecessary dependencies (`lodash`: [#822](https://github.com/stellar/js-stellar-sdk/pull/822), `es6-promise`: [#823](https://github.com/stellar/js-stellar-sdk/pull/823), polyfills: [#825](https://github.com/stellar/js-stellar-sdk/pull/825), `detect-node`: [#831](https://github.com/stellar/js-stellar-sdk/issues/831)).
- Dependencies (including `stellar-base`) have been updated to their latest versions ([#825](https://github.com/stellar/js-stellar-sdk/pull/825), [#827](https://github.com/stellar/js-stellar-sdk/pull/827)).


## [v11.0.0-beta.0](https://github.com/stellar/js-stellar-sdk/compare/v10.4.1...v11.0.0-beta.0)

This version is marked by a major version bump because of the significant upgrades to underlying dependencies. While there should be no noticeable API changes from a downstream perspective, there may be breaking changes in the way that this library is bundled.

### Update

- Build system has been overhauled to support Webpack 5 ([#814](https://github.com/stellar/js-stellar-sdk/pull/814)).
- `stellar-base` has been updated to its corresponding overhaul ([#818](https://github.com/stellar/js-stellar-sdk/pull/818)).

### Fix

- Missing fields have been added to certain API responses ([#801](https://github.com/stellar/js-stellar-sdk/pull/801) and [#797](https://github.com/stellar/js-stellar-sdk/pull/797)).


## [v10.4.1](https://github.com/stellar/js-stellar-sdk/compare/v10.4.0...v10.4.1)

### Update

- Bumps `stellar-base` version to [v8.2.2](https://github.com/stellar/js-stellar-base/releases/tag/v8.2.2) to include latest fix: enabling fast signing in service workers ([#806](https://github.com/stellar/js-stellar-sdk/pull/806)).


## [v10.4.0](https://github.com/stellar/js-stellar-sdk/compare/v10.3.0...v10.4.0)

### Add

- Add [SEP-1](https://stellar.org/protocol/sep-1) fields to `StellarTomlResolver` for type checks ([#794](https://github.com/stellar/js-stellar-sdk/pull/794)).
- Add support for passing `X-Auth-Token` as a custom header ([#795](https://github.com/stellar/js-stellar-sdk/pull/795)).

### Update

- Bumps `stellar-base` version to [v8.2.1](https://github.com/stellar/js-stellar-base/releases/tag/v8.2.1) to include latest fixes.


## [v10.3.0](https://github.com/stellar/js-stellar-sdk/compare/v10.2.0...v10.3.0)

### Fix

- Adds `successful` field to transaction submission response ([#790](https://github.com/stellar/js-stellar-sdk/pull/790)).

### Update

- Bumps `stellar-base` version to [v8.2.0](https://github.com/stellar/js-stellar-base/releases/tag/v8.2.0) to include CAP-40 support in `Operation.setOptions`.


## [v10.2.0](https://github.com/stellar/js-stellar-sdk/compare/v10.1.2...v10.2.0)

### Fix

- Adds the missing `successful` field to transaction responses ([#790](https://github.com/stellar/js-stellar-sdk/pull/790)).

### Update

- Bumps `stellar-base` version to [v8.1.0](https://github.com/stellar/js-stellar-base/releases/tag/v8.1.0) to include bug fixes and latest XDR changes.


## [v10.1.2](https://github.com/stellar/js-stellar-sdk/compare/v10.1.1...v10.1.2)

### Fix

- Upgrades the `eventsource` dependency to fix a critical security vulnerability ([#783](https://github.com/stellar/js-stellar-sdk/pull/783)).


## [v10.1.1](https://github.com/stellar/js-stellar-sdk/compare/v10.1.0...v10.1.1)

### Fix

- Reverts a change from [v10.1.0](#v10.1.0) which caused streams to die prematurely ([#780](https://github.com/stellar/js-stellar-sdk/pull/780)).
- Bumps `stellar-base` version to [v8.0.1](https://github.com/stellar/js-stellar-base/releases/tag/v8.0.1) to include latest bugfixes.


## [v10.1.0](https://github.com/stellar/js-stellar-sdk/compare/v10.0.1...v10.1.0-beta.0)

This is a promotion from the beta version without changes, besides upgrading the underlying [stellar-base@v8.0.0](https://github.com/stellar/js-stellar-base/releases/tag/v8.0.0) to its stable release.


## [v10.1.0-beta.0](https://github.com/stellar/js-stellar-sdk/compare/v10.0.1...v10.1.0-beta.0)

### Add

- Add a way to filter offers by seller: `OfferCallBuilder.seller(string)`, corresponding to `GET /offers?seller=<string>` ([#773](https://github.com/stellar/js-stellar-sdk/pull/773)).

### Add

- Support for Protocol 19 ([#775](https://github.com/stellar/js-stellar-sdk/pull/775)):
  * new precondition fields on a `TransactionResponse`
  * new account fields on `AccountResponse` and `AccountRecord`
  * bumping `stellar-base` to the latest beta version

### Fix

- Add missing field to account responses: `last_modified_time` which is the time equivalent of the existing `last_modified_ledger` ([#770](https://github.com/stellar/js-stellar-sdk/pull/770)).
- Stop opening extra connections when SSE streams receive `event: close` events ([#772](https://github.com/stellar/js-stellar-sdk/pull/772)).
- Fix SSE streams not loading under React Native (thank you, @hunterpetersen!) ([#761](https://github.com/stellar/js-stellar-sdk/pull/761)).


## [v10.0.1](https://github.com/stellar/js-stellar-sdk/compare/v10.0.0...v10.0.1)

### Fix

- Add missing fields to the `LedgerRecord`: `successful_transaction_count` and `failed_transaction_count` ([#740](https://github.com/stellar/js-stellar-sdk/pull/740)). Note that this also marks several fields as _deprecated_ because they don't actually exist in the Horizon API response:
  * `transaction_count`: superceded by the sum of the aforementioned fields
  * `base_fee`: superceded by the `base_fee_in_stroops` field
  * `base_reserve`: superceded by the `base_reserve_in_stroops` field

These deprecated fields will be removed in the next major version. It's unlikely that this breaking change should affect anyone, as these fields have likely been missing/invalid for some time.

### Update
- Update a number of dependencies that needed various security updates:
  * several dependencies bumped their patch version ([#736](https://github.com/stellar/js-stellar-sdk/pull/736), [#684](https://github.com/stellar/js-stellar-sdk/pull/684), [#672](https://github.com/stellar/js-stellar-sdk/pull/672), [#666](https://github.com/stellar/js-stellar-sdk/pull/666), [#644](https://github.com/stellar/js-stellar-sdk/pull/644), [#622](https://github.com/stellar/js-stellar-sdk/pull/622))
  * axios has been bumped to 0.25.0 without causing breaking changes ([#742](https://github.com/stellar/js-stellar-sdk/pull/742))
  * the `karma` suite of packages has been updated to the latest major version ([#743](https://github.com/stellar/js-stellar-sdk/pull/743))

All of the dependencies in question besides `axios` were _developer_ dependencies, so there never was downstream security impact nor will there be downstream upgrade impact.


## [v10.0.0](https://github.com/stellar/js-stellar-sdk/compare/v9.1.0...v10.0.0)

This release introduces breaking changes from `stellar-base`. It adds **unconditional support for muxed accounts**. Please refer to the corresponding [release notes](https://github.com/stellar/js-stellar-base/releases/tag/v7.0.0) for details on the breaking changes there.

### Breaking Updates

- Upgrades the stellar-base library to v7.0.0 ([#735](https://github.com/stellar/js-stellar-sdk/pull/735)).

- Removes the `AccountResponse.createSubaccount` method since this is also gone from the underlying `Account` interface. The `stellar-base` release notes describe alternative construction methods ([#735](https://github.com/stellar/js-stellar-sdk/pull/735)).

### Fix

- Use the right string for liquidity pool trades ([#734](https://github.com/stellar/js-stellar-sdk/pull/734)).


## [v9.1.0](https://github.com/stellar/js-stellar-sdk/compare/v9.0.1...v9.1.0)

### Add

- Adds a way to filter liquidity pools by participating account: `server.liquidityPools.forAccount(id)` ([#727](https://github.com/stellar/js-stellar-sdk/pull/727)).

### Updates

- Updates the following SEP-10 utility functions to include [client domain verification](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0010.md#verifying-the-client-domain) functionality ([#720](https://github.com/stellar/js-stellar-sdk/pull/720)):
  - `Utils.buildChallengeTx()` accepts the `clientDomain` and `clientSigningKey` optional parameters
  - `Utils.readChallengeTx()` parses challenge transactions containing a `client_domain` ManageData operation
  - `Utils.verifyChallengeTxSigners()` verifies an additional signature from the `clientSigningKey` keypair if a `client_domain` Manage Data operation is included in the challenge

- Bumps `stellar-base` version to [v6.0.6](https://github.com/stellar/js-stellar-base/releases/tag/v6.0.6).

### Fix

- Fixes the `type_i` enumeration field to accurately reflect liquidity pool effects ([#723](https://github.com/stellar/js-stellar-sdk/pull/723)).

- Upgrades axios dependency to v0.21.4 to alleviate security concern ([GHSA-cph5-m8f7-6c5x](https://github.com/advisories/GHSA-cph5-m8f7-6c5x), [#724](https://github.com/stellar/js-stellar-sdk/pull/724)).

- Publish Bower package to [stellar/bower-js-stellar-sdk](https://github.com/stellar/bower-js-stellar-sdk) ([#725](https://github.com/stellar/js-stellar-sdk/pull/725)).


## [v9.0.1](https://github.com/stellar/js-stellar-sdk/compare/v9.0.0-beta.1...v9.0.1)

This stable release adds **support for Protocol 18**. For details, you can refer to [CAP-38](https://stellar.org/protocol/cap-38) for XDR changes and [this document](https://docs.google.com/document/d/1pXL8kr1a2vfYSap9T67R-g72B_WWbaE1YsLMa04OgoU/view) for changes to the Horizon API.

Refer to the release notes for the betas (e.g. [v9.0.0-beta.0](https://github.com/stellar/js-stellar-sdk/releases/v9.0.0-beta.0)) for a comprehensive list of changes to this library.

### Fix

- Corrects the `reserves` field on `LiquidityPoolRecord`s to be an array ([#715](https://github.com/stellar/js-stellar-sdk/pull/715)).
- Bumps the `stellar-base` dependency to [v6.0.4](https://github.com/stellar/js-stellar-base/releases/tag/v6.0.4) ([#715](https://github.com/stellar/js-stellar-sdk/pull/715)).


## [v9.0.0-beta.1](https://github.com/stellar/js-stellar-sdk/compare/v9.0.0-beta.0...v9.0.0-beta.1)

### Add

- Add `/liquidity_pools/:id/trades` endpoint ([#710](https://github.com/stellar/js-stellar-sdk/pull/710))

### Updates

- Updates the following SEP-10 utility functions to be compliant with the protocols ([#709](https://github.com/stellar/js-stellar-sdk/pull/709/), [stellar-protocol/#1036](https://github.com/stellar/stellar-protocol/pull/1036))
    - Updated `utils.buildChallengeTx()` to accept muxed accounts (`M...`) for client account IDs
    - Updated `utils.buildChallengeTx()` to accept a `memo` parameter to attach to the challenge transaction
    - Updated `utils.readChallengeTx()` to provide a `memo` property in the returned object
    - Updated `utils.readChallengeTx()` to validate challenge transactions with muxed accounts (`M...`) as the client account ID

### Fix

- Drops the `chai-http` dependency to be only for developers ([#707](https://github.com/stellar/js-stellar-sdk/pull/707)).

## [v9.0.0-beta.0](https://github.com/stellar/js-stellar-sdk/compare/v8.2.5...v9.0.0-beta.0)

This beta release adds **support for Automated Market Makers**. For details, you can refer to [CAP-38](https://stellar.org/protocol/cap-38) for XDR changes and [this document](https://docs.google.com/document/d/1pXL8kr1a2vfYSap9T67R-g72B_WWbaE1YsLMa04OgoU/view) for detailed changes to the Horizon API.

### Add

- Introduced a `LiquidityPoolCallBuilder` to make calls to a new endpoint:
  * `/liquidity_pools[?reserves=...]` - a collection of liquidity pools, optionally filtered by one or more assets ([#682](https://github.com/stellar/js-stellar-sdk/pull/682))
  * `/liquidity_pools/:id` - a specific liquidity pool ([#687](https://github.com/stellar/js-stellar-sdk/pull/687))

- Expanded the `TransactionCallBuilder`, `OperationCallBuilder`, and `EffectsCallBuilder`s to apply to specific liquidity pools ([#689](https://github.com/stellar/js-stellar-sdk/pull/689)). This corresponds to the following new endpoints:
  * `/liquidity_pools/:id/transactions`
  * `/liquidity_pools/:id/operations`
  * `/liquidity_pools/:id/effects`

- Expanded the `TradesCallBuilder` to support fetching liquidity pool trades and accepts a new `trade_type` filter ([#685](https://github.com/stellar/js-stellar-sdk/pull/685)):
  * `/trades?trade_type={orderbook,liquidity_pools,all}`. By default, the filter is `all`, including both liquidity pool and orderbook records.
  * A liquidity pool trade contains the following fields:
    - `liquidity_pool_fee_bp`: LP fee expressed in basis points, and *either*
    - `base_liquidity_pool_id` or `counter_liquidity_pool_id`

- Added new effects related to liquidity pools ([#690](https://github.com/stellar/js-stellar-sdk/pull/690)):
  * `DepositLiquidityEffect`
  * `WithdrawLiquidityEffect`
  * `LiquidityPoolTradeEffect`
  * `LiquidityPoolCreatedEffect`
  * `LiquidityPoolRemovedEffect`
  * `LiquidityPoolRevokedEffect`

- Added new responses related to liquidity pool operations ([#692](https://github.com/stellar/js-stellar-sdk/pull/692)):
  * `DepositLiquidityOperationResponse`
  * `WithdrawLiquidityOperationResponse`

### Updates

- Updated the underlying `stellar-base` library to [v6.0.1](https://github.com/stellar/js-stellar-base/releases/tag/v6.0.1) to include CAP-38 changes ([#681](https://github.com/stellar/js-stellar-sdk/pull/681)).

- Updated various developer dependencies to secure versions ([#671](https://github.com/stellar/js-stellar-sdk/pull/671)).

- Updated `AccountResponse` to include liquidity pool shares in its `balances` field ([#688](https://github.com/stellar/js-stellar-sdk/pull/688)).

- Updated `AccountCallBuilder` to allow filtering based on participation in a certain liquidity pool ([#688](https://github.com/stellar/js-stellar-sdk/pull/688)), corresponding to the following new filter:
  * `/accounts?reserves=[...list of assets...]`

- Updated `RevokeSponsorshipOperationResponse` to contain an optional attribute `trustline_liquidity_pool_id`, for when a liquidity pool trustline is revoked ([#690](https://github.com/stellar/js-stellar-sdk/pull/690)).

### Breaking changes

- A `TradeRecord` can now correspond to two different types of trades and has changed ([#685](https://github.com/stellar/js-stellar-sdk/pull/685)):
  * `Orderbook` (the existing structure)
    - `counter_offer_id` and `base_offer_id` only show up in these records
    - the redundant `offer_id` field was removed; it matches `base_offer_id`
  * `LiquidityPool` (new)
    - `base_account` xor `counter_account` will appear in these records
  * `price` fields changed from `number`s to `string`s
  * The links to `base` and `counter` can now point to *either* an account or a liquidity pool

- An account's `balances` array can now include a new type ([#688](https://github.com/stellar/js-stellar-sdk/pull/688)):
  * `asset_type` can now be `liquidity_pool_shares`
  * The following fields are *not* included in pool share balances:
    - `buying_liabilities`
    - `selling_liabilities`
    - `asset_code`
    - `asset_issue`

- The `ChangeTrustOperationResponse` has changed ([#688](https://github.com/stellar/js-stellar-sdk/pull/688), [#692](https://github.com/stellar/js-stellar-sdk/pull/692)):
  * `asset_type` can now be `liquidity_pool_shares`
  * `asset_code`, `asset_issuer`, and `trustee` are now optional
  * `liquidity_pool_id` is a new optional field

- The trustline effects (`TrustlineCreated`, `TrustlineUpdated`, `TrustlineRevoked`) have changed ([#690](https://github.com/stellar/js-stellar-sdk/pull/690)):
  * the asset type can now be `liquidity_pool_shares`
  * they can optionally include a `liquidity_pool_id`

- Trustline sponsorship effects (`TrustlineSponsorshipCreated`, `TrustlineSponsorshipUpdated`, `TrustlineSponsorshipRemoved`) have been updated ([#690](https://github.com/stellar/js-stellar-sdk/pull/690)):
  * the `asset` field is now optional, and is replaced by
  * the `liquidity_pool_id` field for liquidity pools


## [v8.2.5](https://github.com/stellar/js-stellar-sdk/compare/v8.2.4...v8.2.5)

### Update
- The `js-stellar-base` library has been updated to [v5.3.2](https://github.com/stellar/js-stellar-base/releases/tag/v5.3.2), which fixes a muxed account bug and updates vulnerable dependencies ([#670](https://github.com/stellar/js-stellar-sdk/pull/670)).


## [v8.2.4](https://github.com/stellar/js-stellar-sdk/compare/v8.2.3...v8.2.4)

### Fix
- Utils.readTransactionTx now checks timebounds with a 5-minute grace period to account for clock drift.


## [v8.2.3](https://github.com/stellar/js-stellar-sdk/compare/v8.2.2...v8.2.3)

### Fix
- Fix server signature verification in `Utils.readChallengeTx`. The function was
not verifying the server account had signed the challenge transaction.


## [v8.2.2](https://github.com/stellar/js-stellar-sdk/compare/v8.2.1...v8.2.2)

### Fix
- Fixes a breaking bug introduced in v8.2.0 in which `AccountResponse` no longer conformed to the `StellarBase.Account` interface, which was updated in [stellar-base@v5.2.0](https://github.com/stellar/js-stellar-base/releases/tag/v5.2.0) [(#655)](https://github.com/stellar/js-stellar-sdk/pull/655).


## [v8.2.1](https://github.com/stellar/js-stellar-sdk/compare/v8.2.0...v8.2.1)

### Fix
- A defunct query paramater (`?c=[...]`) has been removed now that Horizon properly sends Cache-Control headers [(#652)](https://github.com/stellar/js-stellar-sdk/pull/652).


## [v8.2.0](https://github.com/stellar/js-stellar-sdk/compare/v8.1.1...v8.2.0)

### Add
- Added support for querying the relevant transactions and operations for a claimable balance [(#628)](https://github.com/stellar/js-stellar-sdk/pull/628):
  * `TransactionCallBuilder.forClaimableBalance()`: builds a query to `/claimable_balances/:id/transactions/`
  * `OperationCallBuilder.forClaimableBalance()`: builds a query to `/claimable_balances/:id/operations/`

- Added support for new stat fields on the `/assets` endpoint [(#628)](https://github.com/stellar/js-stellar-sdk/pull/628):
  * `accounts` - a breakdown of accounts using this asset by authorization type
  * `balances` - a breakdown of balances by account authorization type
  * `num_claimable_balances` - the number of pending claimable balances
  * `claimable_balances_amount` - the total balance of pending claimable balances

- Added types for all Effects supported as an enum, and moved `Trade`, `Asset`, `Offer`, and `Account` types to separate files [(#635)](https://github.com/stellar/js-stellar-sdk/pull/635).

### Update
- Upgraded `js-stellar-base` package to version `^5.2.1` from `^5.1.0`, refer to its [release notes](https://github.com/stellar/js-stellar-base/releases/tag/v5.2.0) for more [(#639)](https://github.com/stellar/js-stellar-sdk/pull/639):
  * opt-in **support for muxed accounts** ([SEP-23](https://stellar.org/protocol/sep-23))
  * exposing the `AuthClawbackEnabled` flag to Typescript to **complete Protocol 17 support**
  * fixing a public key parsing regression

- Exposed more Protocol 17 (CAP-35) operations [(#633)](https://github.com/stellar/js-stellar-sdk/pull/633):
  * The `/accounts` endpoint now resolves the `flags.auth_clawback_enabled` field.
  * The operation responses for `clawback`, `clawbackClaimableBalance`, and `setTrustLineFlags` are now defined.
  * The operation response for `setOptions` has been updated to show `auth_clawback_enabled`.

## [v8.1.1](https://github.com/stellar/js-stellar-sdk/compare/v8.1.0...v8.1.1)

### Fix

- Upgraded `js-stellar-base` package to version `^5.1.0` from `^5.0.0` to expose the Typescript hints for CAP-35 operations [(#629)](https://github.com/stellar/js-stellar-sdk/pull/629).


## [v8.1.0](https://github.com/stellar/js-stellar-sdk/compare/v8.0.0...v8.1.0)

### Update

- Upgraded `js-stellar-base` package to version `^5.0.0` from `^4.0.3` to support new CAP-35 operations [(#624)](https://github.com/stellar/js-stellar-sdk/pull/624)


## [v8.0.0](https://github.com/stellar/js-stellar-sdk/compare/v7.0.0...v8.0.0)

### Breaking

- Updates the SEP-10 utility function parameters to support [SEP-10 v3.1](https://github.com/stellar/stellar-protocol/commit/6c8c9cf6685c85509835188a136ffb8cd6b9c11c) [(#607)](https://github.com/stellar/js-stellar-sdk/pull/607)
  - A new required `webAuthDomain` parameter was added to the following functions
    - `utils.buildChallengeTx()`
    - `utils.readChallengeTx()`
    - `utils.verifyChallengeTxThreshold()`
    - `utils.verifyChallengeTxSigners()`
  - The `webAuthDomain` parameter is expected to match the value of the Manage Data operation with the 'web_auth_domain' key, if present

### Fix

- Fixes bug where the first Manage Data operation in a challenge transaction could have a null value [(#591)](https://github.com/stellar/js-stellar-sdk/pull/591)

### Update

- Upgraded `axios` package to version `^0.21.1` from `^0.19.0` to fix security vulnerabilities [(#608)](https://github.com/stellar/js-stellar-sdk/pull/608)

- Upgraded `js-stellar-base` package to version `^4.0.3` from `^4.0.0` to allow accounts with a balance of zero [(#616)](https://github.com/stellar/js-stellar-sdk/pull/616)

## [v7.0.0](https://github.com/stellar/js-stellar-sdk/compare/v6.2.0...v7.0.0)

This release includes a major-version increase due to breaking changes included.

### Breaking

- Updates the SEP-10 utility function parameters and return values to support [SEP-10 v3.0](https://github.com/stellar/stellar-protocol/commit/9d121f98fd2201a5edfe0ed2befe92f4bf88bfe4)
  - The following functions replaced the `homeDomain` parameter with `homeDomains` (note: plural):
    - `utils.readChallengeTx()`
    - `utils.verifyChallengeTxThreshold()`
    - `utils.verifyChallengeTxSigners()`
  - `utils.readChallengeTx()` now returns an additional object attribute, `matchedHomeDomain`

### Update

- Update challenge transaction helpers for SEP0010 v3.0.0. ([#596](https://github.com/stellar/js-stellar-sdk/pull/596))
   * Restore `homeDomain` validation in `readChallengeTx()`.

## [v6.2.0](https://github.com/stellar/js-stellar-sdk/compare/v6.1.0...v6.2.0)

### Update

- Update challenge transaction helpers for SEP0010 v2.1.0. ([#581](https://github.com/stellar/js-stellar-sdk/issues/581))
   * Remove verification of home domain.
   * Allow additional manage data operations that have the source account set as the server key.

## [v6.1.0](https://github.com/stellar/js-stellar-sdk/compare/v6.0.0...v6.1.0)

### Update

- Update claim predicate fields to match Horizon 1.9.1 ([#575](https://github.com/stellar/js-stellar-sdk/pull/575)).

## [v6.0.0](https://github.com/stellar/js-stellar-sdk/compare/v5.0.4...v6.0.0)

### Add

- Add support for claimable balances ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)).
Extend server class to allow loading claimable balances from Horizon. The following functions are available:

```
server.claimableBalances();
server.claimableBalances().claimant(claimant);
server.claimableBalances().sponsor(sponsorID);
server.claimableBalances().asset(asset);
server.claimableBalances().claimableBalance(balanceID);
```
-  Add the following attributes to `AccountResponse` ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)):
    * `sponsor?: string`
    * `num_sponsoring: number`
    * `num_sponsored: number`

- Add the optional attribute `sponsor` to `AccountSigner`, `BalanceLineAsset`, `ClaimableBalanceRecord`, and `OfferRecord` ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)).

- Add `sponsor` filtering support for `offers` and `accounts` ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)).
    * `server.offers().sponsor(accountID)`
    * `server.accounts().sponsor(accountID)`

- Extend operation responses to support new operations ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)).
    * `create_claimable_balance` with the following fields:
        * `asset` - asset available to be claimed (in canonical form),
        * `amount` - amount available to be claimed,
        * `claimants` - list of claimants with predicates (see below):
            * `destination` - destination account ID,
            * `predicate` - predicate required to claim a balance (see below).
    * `claim_claimable_balance` with the following fields:
        * `balance_id` - unique ID of balance to be claimed,
        * `claimant` - account ID of a claimant.
    * `begin_sponsoring_future_reserves` with the following fields:
        * `sponsored_id` - account ID for which future reserves will be sponsored.
    * `end_sponsoring_future_reserves` with the following fields:
        * `begin_sponsor` - account sponsoring reserves.
    * `revoke_sponsorship` with the following fields:
        * `account_id` - if account sponsorship was revoked,
        * `claimable_balance_id` - if claimable balance sponsorship was revoked,
        * `data_account_id` - if account data sponsorship was revoked,
        * `data_name` - if account data sponsorship was revoked,
        * `offer_id` - if offer sponsorship was revoked,
        * `trustline_account_id` - if trustline sponsorship was revoked,
        * `trustline_asset` - if trustline sponsorship was revoked,
        * `signer_account_id` - if signer sponsorship was revoked,
        * `signer_key` - if signer sponsorship was revoked.

- Extend effect responses to support new effects ([#572](https://github.com/stellar/js-stellar-sdk/pull/572)).
    * `claimable_balance_created` with the following fields:
        * `balance_id` - unique ID of claimable balance,
        * `asset` - asset available to be claimed (in canonical form),
        * `amount` - amount available to be claimed.
    * `claimable_balance_claimant_created` with the following fields:
        * `balance_id` - unique ID of a claimable balance,
        * `asset` - asset available to be claimed (in canonical form),
        * `amount` - amount available to be claimed,
        * `predicate` - predicate required to claim a balance (see below).
    * `claimable_balance_claimed` with the following fields:
        * `balance_id` - unique ID of a claimable balance,
        * `asset` - asset available to be claimed (in canonical form),
        * `amount` - amount available to be claimed,
    * `account_sponsorship_created` with the following fields:
        * `sponsor` - sponsor of an account.
    * `account_sponsorship_updated` with the following fields:
        * `new_sponsor` - new sponsor of an account,
        * `former_sponsor` - former sponsor of an account.
    * `account_sponsorship_removed` with the following fields:
        * `former_sponsor` - former sponsor of an account.
    * `trustline_sponsorship_created` with the following fields:
        * `sponsor` - sponsor of a trustline.
    * `trustline_sponsorship_updated` with the following fields:
        * `new_sponsor` - new sponsor of a trustline,
        * `former_sponsor` - former sponsor of a trustline.
    * `trustline_sponsorship_removed` with the following fields:
        * `former_sponsor` - former sponsor of a trustline.
    * `claimable_balance_sponsorship_created` with the following fields:
        * `sponsor` - sponsor of a claimable balance.
    * `claimable_balance_sponsorship_updated` with the following fields:
        * `new_sponsor` - new sponsor of a claimable balance,
        * `former_sponsor` - former sponsor of a claimable balance.
    * `claimable_balance_sponsorship_removed` with the following fields:
        * `former_sponsor` - former sponsor of a claimable balance.
    * `signer_sponsorship_created` with the following fields:
        * `signer` - signer being sponsored.
        * `sponsor` - signer sponsor.
    * `signer_sponsorship_updated` with the following fields:
        * `signer` - signer being sponsored.
        * `former_sponsor` - the former sponsor of the signer.
        * `new_sponsor` - the new sponsor of the signer.
    * `signer_sponsorship_removed` with the following fields:
        * `former_sponsor` - former sponsor of a signer.

### Breaking

- Update `stellar-base` to `v4.0.0` which introduces a breaking change in the internal XDR library.

The following functions were renamed:

- `xdr.OperationBody.setOption()` -> `xdr.OperationBody.setOptions()`
- `xdr.OperationBody.manageDatum()` -> `xdr.OperationBody.manageData()`
- `xdr.OperationType.setOption()` -> `xdr.OperationType.setOptions()`
- `xdr.OperationType.manageDatum()` -> `xdr.OperationType.manageData()`

The following enum values were renamed in `OperationType`:

- `setOption` -> `setOptions`
- `manageDatum` -> `manageData`


## [v5.0.4](https://github.com/stellar/js-stellar-sdk/compare/v5.0.3...v5.0.4)

### Update
- Add `tx_set_operation_count` to `ledger` resource ([#559](https://github.com/stellar/js-stellar-sdk/pull/559)).

## [v5.0.3](https://github.com/stellar/js-stellar-sdk/compare/v5.0.2...v5.0.3)

### Fix
- Fix regression on `server.offer().forAccount()` which wasn't allowing streaming ([#533](https://github.com/stellar/js-stellar-sdk/pull/553)).

## [v5.0.2](https://github.com/stellar/js-stellar-sdk/compare/v5.0.1...v5.0.2)

### Update

- Allow submitTransaction to receive a FeeBumpTransaction ([#548](https://github.com/stellar/js-stellar-sdk/pull/548)).

## [v5.0.1](https://github.com/stellar/js-stellar-sdk/compare/v5.0.0...v5.0.1)

### Update

- Skip SEP0029 (memo required check) for multiplexed accounts ([#538](https://github.com/stellar/js-stellar-sdk/pull/538)).

### Fix
- Fix missing documentation for `stellar-base` ([#544](https://github.com/stellar/js-stellar-sdk/pull/544)).
- Move dom-monkeypatch to root types and publish to npm ([#543](https://github.com/stellar/js-stellar-sdk/pull/543)).

## [v5.0.0](https://github.com/stellar/js-stellar-sdk/compare/v4.1.0...v5.0.0)

### Add
- Add fee bump related attributes to `TransactionResponse` ([#532](https://github.com/stellar/js-stellar-sdk/pull/532)):
    - `fee_account: string`.
    - `fee_bump_transaction: FeeBumpTransactionResponse`:
      ```js
      interface FeeBumpTransactionResponse {
        hash: string;
        signatures: string[];
      }
      ```
    - `inner_transaction: InnerTransactionResponse`:
      ```js
      interface InnerTransactionResponse {
        hash: string;
        signatures: string[];
        max_fee: string;
      }
      ```
- Add `memo_bytes: string` to `TransactionResponse` ([#532](https://github.com/stellar/js-stellar-sdk/pull/532)).
- Add `authorize_to_maintain_liabilities: boolean` to `AllowTrustOperation` ([#532](https://github.com/stellar/js-stellar-sdk/pull/532)).
- Add `is_authorized_to_maintain_liabilities: boolean` to `BalanceLineNative` ([#532](https://github.com/stellar/js-stellar-sdk/pull/532)).
- Add new result codes to `TransactionFailedResultCodes` ([#531](https://github.com/stellar/js-stellar-sdk/pull/531)).
  ```js
  TX_FEE_BUMP_INNER_SUCCESS = "tx_fee_bump_inner_success",
  TX_FEE_BUMP_INNER_FAILED = "tx_fee_bump_inner_failed",
  TX_NOT_SUPPORTED = "tx_not_supported",
  TX_SUCCESS = "tx_success",
  TX_TOO_EARLY = "tx_too_early",
  TX_TOO_LATE = "tx_too_late",
  TX_MISSING_OPERATION = "tx_missing_operation",
  TX_INSUFFICIENT_BALANCE = "tx_insufficient_balance",
  TX_NO_SOURCE_ACCOUNT = "tx_no_source_account",
  TX_INSUFFICIENT_FEE = "tx_insufficient_fee",
  TX_INTERNAL_ERROR = "tx_internal_error",
  ```

### Breaking changes
- The attributes `max_fee` and `fee_charged` in `TransactionResponse` can be now a `number` or a `string`.
  Update your code to handle both types since Horizon will start sending `string` in version `1.3.0` ([#528](https://github.com/stellar/js-stellar-sdk/pull/528)).
- Bump `stellar-base` to `v3.0.0`: This new version of stellar-base brings support for protocol 13, including multiple breaking changes which might affect your code, please review the list of breaking changes in [stellar-base@3.0.0](https://github.com/stellar/js-stellar-base/releases/tag/v3.0.0) release ([#524](https://github.com/stellar/js-stellar-sdk/pull/524)).
- Make `networkPassphrase` a required argument in `Utils.buildChallengeTx` and  `Utils.readChallengeTx` ([#524](https://github.com/stellar/js-stellar-sdk/pull/524)).
- Remove `Server.paths` ([#525](https://github.com/stellar/js-stellar-sdk/pull/525)).

## [v5.0.0-alpha.2](https://github.com/stellar/js-stellar-sdk/compare/v5.0.0-alpha.1..v5.0.0-alpha.2)

### Update
- Update `stellar-base` to `v3.0.0-alpha-1`.

## [v5.0.0-alpha.1](https://github.com/stellar/js-stellar-sdk/compare/v4.1.0...v5.0.0-alpha.1)

### Breaking changes
- Bump `stellar-base` to `v3.0.0-alpha-0`: This new version of stellar-base brings support for protocol 13, including multiple breaking changes which might affect your code, please review the list of breaking changes in [stellar-base@3.0.0-alpha.0](https://github.com/stellar/js-stellar-base/releases/tag/v3.0.0-alpha.0) release ([#524](https://github.com/stellar/js-stellar-sdk/pull/524)).
- Make `networkPassphrase` a required argument in `Utils.buildChallengeTx` and  `Utils.readChallengeTx` ([#524](https://github.com/stellar/js-stellar-sdk/pull/524)).
- Remove `Server.paths` ([#525](https://github.com/stellar/js-stellar-sdk/pull/525)).

## [v4.1.0](https://github.com/stellar/js-stellar-sdk/compare/v4.0.2...v4.1.0)

### Add
- Add SEP0029 (memo required) support. ([#516](https://github.com/stellar/js-stellar-sdk/issues/516))

  Extends `server.submitTransaction` to always run a memo required check before
  sending the transaction.  If any of the destinations require a memo and the
  transaction doesn't include one, then an `AccountRequiresMemoError` will be thrown.

  You can skip this check by passing `{skipMemoRequiredCheck: true}` to `server.submitTransaction`:

  ```
  server.submitTransaction(tx, {skipMemoRequiredCheck: true})
  ```

  The check runs for each operation of type:
   - `payment`
   - `pathPaymentStrictReceive`
   - `pathPaymentStrictSend`
   - `mergeAccount`

  If the transaction includes a memo, then memo required checking is skipped.

  See [SEP0029](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0029.md) for more information about memo required check.

## [v4.0.2](https://github.com/stellar/js-stellar-sdk/compare/v4.0.1...v4.0.2)

### Fix
- Fix URI TypeScript reference. ([#509](https://github.com/stellar/js-stellar-sdk/issues/509))
- Fix docs build. ([#503](https://github.com/stellar/js-stellar-sdk/issues/503))
- Fix documentation for method to filter offers by account. ([#507](https://github.com/stellar/js-stellar-sdk/issues/507))
- Fix types and add missing attribute to `account_response`. ([#504](https://github.com/stellar/js-stellar-sdk/issues/504))

## [v4.0.1](https://github.com/stellar/js-stellar-sdk/compare/v4.0.0...v4.0.1)

### Add
- Add `.offer` method to `OfferCallBuilder` which allows fetching a single offer by ID. ([#499](https://github.com/stellar/js-stellar-sdk/issues/499))

### Fix
- Fix broken link to Stellar logo+wordmark. ([#496](https://github.com/stellar/js-stellar-sdk/issues/496))
- Fix `_link` omition for AccountResponse class. ([#495](https://github.com/stellar/js-stellar-sdk/issues/495))

### Update
- Update challenge transaction helpers for SEP0010. ([#497](https://github.com/stellar/js-stellar-sdk/issues/497))

## [v4.0.0](https://github.com/stellar/js-stellar-sdk/compare/v3.3.0...v4.0.0)

### Added
- Add support for top-level offers endpoint with `seller`, `selling`, and `buying` filter. ([#485](https://github.com/stellar/js-stellar-sdk/issues/485))
  Horizon 1.0 includes a new `/offers` end-point, which allows you to list all offers, supporting filtering by `seller`, `selling`, or `buying` asset.

  You can fetch data from this endpoint by doing `server.offers()` and use any of the following filters:

  - `seller`: `server.offers().forAccount(accountId)`
  - `buying`: `server.offers().buying(asset)`
  - `selling`: `server.offers().selling(asset)`

  This introduced a breaking change since it modified the signature for the function `server.offers()`.

  Before, if you wanted to list all the offers for a given account, you'd do:

  ```
  server.offers('accounts', accountID)
  ```

  Starting on this version you'll need to do:

  ```
  server.offers().forAccount(accountId)
  ```

  You can do now things that were not possible before, like finding
  all offers for an account filtering by the selling or buying asset

  ```
  server.offers().forAccount(accountId).selling(assetA).buying(assetB)
  ```

- Add support for filtering accounts by `signer` or `asset` ([#474](https://github.com/stellar/js-stellar-sdk/issues/474))
  Horizon 1.0 includes a new `/accounts` end-point, which allows you to list all accounts who have another account as a signer or hold a given asset.

  You can fetch data from this endpoint by doing `server.accounts()` and use any of the following filters:

  - `accountID`: `server.accounts().accountId(accountId)`, returns a single account.
  - `forSigner`: `server.accounts().forSigner(accountId)`, returns accounts where `accountId` is a signer.
  - `forAsset`: `server.accounts().forAsset(asset)`, returns accounts which hold the `asset`.

- Add TypeScript typings for new fields in `fee_stats`. ([#462](https://github.com/stellar/js-stellar-sdk/issues/462))


### Changed
- Changed TypeScript typing for multiple operations "type", it will match the new value on Horizon. ([#477](https://github.com/stellar/js-stellar-sdk/issues/477))

### Fixed
- Fix fetchTimebounds() ([#487](https://github.com/stellar/js-stellar-sdk/issues/487))
- Clone the passed URI in CallBuilder constructor, to not mutate the outside ref ([#473](https://github.com/stellar/js-stellar-sdk/issues/473))
- Use axios CancelToken to ensure timeout ([#482](https://github.com/stellar/js-stellar-sdk/issues/482))

### Breaking
- Remove `fee_paid` field from transaction response. ([#476](https://github.com/stellar/js-stellar-sdk/issues/476))
- Remove all `*_accepted_fee` from FeeStatsResponse. ([#463](https://github.com/stellar/js-stellar-sdk/issues/463))
- Change function signature for `server.offers`. ([#485](https://github.com/stellar/js-stellar-sdk/issues/485))
  The signature for the function `server.offers()` was changed to bring suppport for other filters.

  Before, if you wanted to list all the offers for a given account, you'd do:

  ```
  server.offers('accounts', accountID)
  ```

  Starting on this version you'll need to do:

  ```
  server.offers().accountId(accountId)
  ```


## [v3.3.0](https://github.com/stellar/js-stellar-sdk/compare/v3.2.0...v3.3.0)

### Deprecated ⚠️

- Horizon 0.25.0 will change the data type for multiple attributes from `Int64` to
  `string`. When the JSON payload includes an `Int64`, there are
  scenarios where large number data can be incorrectly parsed, since JavaScript doesn't support
  `Int64` values. You can read more about it in [#1363](https://github.com/stellar/go/issues/1363).

  This release extends the data types for the following attributes to be of type `string` or `number`:

  - `EffectRecord#offer_id`
  - `EffectRecord#new_seq`
  - `OfferRecord#id`
  - `TradeAggregationRecord#timestamp`
  - `TradeAggregationRecord#trade_count`
  - `ManageOfferOperationResponse#offer_id`
  - `PassiveOfferOperationResponse#offer_id`

  We recommend you update your code to handle both `string` or `number` in
  the fields listed above, so that once Horizon 0.25.0 is released, your application
  will be able to handle the new type without breaking.

## [v3.2.0](https://github.com/stellar/js-stellar-sdk/compare/v3.1.2...v3.2.0)

### Add ➕

- Add `fee_charged` an `max_fee` to `TransactionResponse` interface. ([455](https://github.com/stellar/js-stellar-sdk/pull/455))

### Deprecated ⚠️

- Horizon 0.25 will stop sending the property `fee_paid` in the transaction response. Use `fee_charged` and `max_fee`, read more about it in [450](https://github.com/stellar/js-stellar-sdk/issues/450).

## [v3.1.2](https://github.com/stellar/js-stellar-sdk/compare/v3.1.1...v3.1.2)

### Change

- Upgrade `stellar-base` to `v2.1.2`. ([452](https://github.com/stellar/js-stellar-sdk/pull/452))

## [v3.1.1](https://github.com/stellar/js-stellar-sdk/compare/v3.1.0...v3.1.1)

### Change ⚠️

- Change arguments on [server.strictReceivePaths](https://stellar.github.io/js-stellar-sdk/Server.html#strictReceivePaths) since we included `destinationAccount` as an argument, but it is not longer required by Horizon. ([477](https://github.com/stellar/js-stellar-sdk/pull/447))

## [v3.1.0](https://github.com/stellar/js-stellar-sdk/compare/v3.0.0...v3.1.0)

### Add ➕

- Add `server.strictReceivePaths` which adds support for `/paths/strict-receive`. ([444](https://github.com/stellar/js-stellar-sdk/pull/444))
  This function takes a list of source assets or a source address, a destination
  address, a destination asset and a destination amount.

  You can call it passing a list of source assets:

  ```
  server.strictReceivePaths(sourceAssets,destinationAsset, destinationAmount)
  ```

  Or a by passing a Stellar source account address:

  ```
  server.strictReceivePaths(sourceAccount,destinationAsset, destinationAmount)
  ```

  When you call this function with a Stellar account address, it will look at the account’s trustlines and use them to determine all payment paths that can satisfy the desired amount.

- Add `server.strictSendPaths` which adds support for `/paths/strict-send`. ([444](https://github.com/stellar/js-stellar-sdk/pull/444))
  This function takes the asset you want to send, and the amount of that asset,
  along with either a list of destination assets or a destination address.

  You can call it passing a list of destination assets:

  ```
  server.strictSendPaths(sourceAsset, sourceAmount, [destinationAsset]).call()
  ```

  Or a by passing a Stellar account address:

  ```
  server.strictSendPaths(sourceAsset, sourceAmount, "GDRREYWHQWJDICNH4SAH4TT2JRBYRPTDYIMLK4UWBDT3X3ZVVYT6I4UQ").call()
  ```

  When you call this function with a Stellar account address, it will look at the account’s trustlines and use them to determine all payment paths that can satisfy the desired amount.

### Deprecated ⚠️

- [Server#paths](https://stellar.github.io/js-stellar-sdk/Server.html#paths) is deprecated in favor of [Server#strictReceivePaths](https://stellar.github.io/js-stellar-sdk/Server.html#strictReceivePaths). ([444](https://github.com/stellar/js-stellar-sdk/pull/444))

## [v3.0.1](https://github.com/stellar/js-stellar-sdk/compare/v3.0.0...v3.0.1)

### Add
- Add join method to call builder. ([#436](https://github.com/stellar/js-stellar-sdk/issues/436))

## [v3.0.0](https://github.com/stellar/js-stellar-sdk/compare/v2.3.0...v3.0.0)

### BREAKING CHANGES ⚠

- Drop Support for Node 6 since it has been end-of-lifed and no longer in LTS. We now require Node 10 which is the current LTS until April 1st, 2021. ([#424](https://github.com/stellar/js-stellar-sdk/pull/424)

## [v2.3.0](https://github.com/stellar/js-stellar-sdk/compare/v2.2.3...v2.3.0)

### Add
- Add feeStats support. ([#409](https://github.com/stellar/js-stellar-sdk/issues/409))

### Fix
- Fix Util.verifyChallengeTx documentation ([#405](https://github.com/stellar/js-stellar-sdk/issues/405))
- Fix: listen to stream events with addEventListener ([#408](https://github.com/stellar/js-stellar-sdk/issues/408))

## [v2.2.3](https://github.com/stellar/js-stellar-sdk/compare/v2.2.2...v2.2.3)

### Fix
- Fix ServerApi's OrderbookRecord type ([#401](https://github.com/stellar/js-stellar-sdk/issues/401))

### Set
- Set `name` in custom errors ([#403](https://github.com/stellar/js-stellar-sdk/issues/403))

## [v2.2.2](https://github.com/stellar/js-stellar-sdk/compare/v2.2.1...v2.2.2)

### Fix

- Fix manage data value in SEP0010 challenge builder. ([#396](https://github.com/stellar/js-stellar-sdk/issues/396))

### Add

- Add support for networkPassphrase in SEP0010 challenge builder. ([#397](https://github.com/stellar/js-stellar-sdk/issues/397))

## [v2.2.1](https://github.com/stellar/js-stellar-sdk/compare/v2.2.0...v2.2.1)

### Fix

- Fix [#391](https://github.com/stellar/js-stellar-sdk/issues/391): Remove instance check for MessageEvent on stream error. ([#392](https://github.com/stellar/js-stellar-sdk/issues/392))


## [v2.2.0](https://github.com/stellar/js-stellar-sdk/compare/v2.1.1...v2.2.0)

### Add
- Add helper `Utils.verifyChallengeTx` to verify SEP0010 "Challenge" Transaction. ([#388](https://github.com/stellar/js-stellar-sdk/issues/388))
- Add helper `Utils.verifyTxSignedBy` to verify that a transaction has been signed by a given account. ([#388](https://github.com/stellar/js-stellar-sdk/pull/388/commits/2cbf36891e529f63867d46bcf321b5bb76acef50))

### Fix
- Check for a global EventSource before deciding what to use. This allows you to inject polyfills in other environments like react-native. ([#389](https://github.com/stellar/js-stellar-sdk/issues/389))

## [v2.1.1](https://github.com/stellar/js-stellar-sdk/compare/v2.1.0...v2.1.1)

### Fix
- Fix CallBuilder onmessage type ([#385](https://github.com/stellar/js-stellar-sdk/issues/385))

## [v2.1.0](https://github.com/stellar/js-stellar-sdk/compare/v2.0.1...v2.1.0)

### Add
- Add single script to build docs and call it when combined with jsdoc. ([#380](https://github.com/stellar/js-stellar-sdk/issues/380))
- Add SEP0010 transaction challenge builder. ([#375](https://github.com/stellar/js-stellar-sdk/issues/375))
- Add `home_domain` to ServerApi.AccountRecord ([#376](https://github.com/stellar/js-stellar-sdk/issues/376))

### Bump
- Bump stellar-base to 1.0.3. ([#378](https://github.com/stellar/js-stellar-sdk/issues/378))
- Bump @stellar/tslint-config ([#377](https://github.com/stellar/js-stellar-sdk/issues/377))

### Fix
- Fix jsdoc's build in after_deploy ([#373](https://github.com/stellar/js-stellar-sdk/issues/373))
- Create new URI instead of passing serverUrl (Fix [#379](https://github.com/stellar/js-stellar-sdk/issues/379)). ([#382](https://github.com/stellar/js-stellar-sdk/issues/382))

## [v2.0.1](https://github.com/stellar/js-stellar-sdk/compare/v1.0.2...v2.0.1)

- **Breaking change** Port stellar-sdk to Typescript. Because we use a slightly
  different build process, there could be some unanticipated bugs. Additionally,
  some type definitions have changed:
  - Types that were once in the `Server` namespace but didn't actually deal with
    the `Server` class have been broken out into a new namespace, `ServerApi`.
    So, for example, `Server.AccountRecord` -> `ServerApi.AccountRecord`.
  - `Server.AccountResponse` is out of the `Server` namespace ->
    `AccountResponse`
  - `Server.*CallBuilder` is out of the `Server` namespace -> `*CallBuilder`
  - `HorizonResponseAccount` is now `Horizon.AccountResponse`
- Upgrade Webpack to v4.
- Add support for providing app name and version to request headers.
- (NPM wouldn't accept the 2.0.0 version, so we're publishing to 2.0.1.)

Many thanks to @Ffloriel and @Akuukis for their help with this release!

## [v1.0.5](https://github.com/stellar/js-stellar-sdk/compare/v1.0.4...v1.0.5)

- Make CallCollectionFunction return a CollectionPage.
- Update Horizon.AccountSigner[] types.

## [v1.0.4](https://github.com/stellar/js-stellar-sdk/compare/v1.0.3...v1.0.4)

- Automatically tag alpha / beta releases as "next" in NPM.

## [v1.0.3](https://github.com/stellar/js-stellar-sdk/compare/v1.0.2...v1.0.3)

- Upgrade axios to 0.19.0 to close a security vulnerability.
- Some type fixes.

## [v1.0.2](https://github.com/stellar/js-stellar-sdk/compare/v1.0.1...v1.0.2)

- Upgrade stellar-base to v1.0.2 to fix a bug with the browser bundle.

## [v1.0.1](https://github.com/stellar/js-stellar-sdk/compare/v1.0.0...v1.0.1)

- Upgrade stellar-base to v1.0.1, which makes available again the deprecated
  operation functions `Operation.manageOffer` and `Operation.createPassiveOffer`
  (with a warning).
- Fix the documentation around timebounds.

## [v1.0.0](https://github.com/stellar/js-stellar-sdk/compare/v0.15.4...v1.0.0)

- Upgrade stellar-base to
  [v1.0.0](https://github.com/stellar/js-stellar-base/releases/tag/v1.0.0),
  which introduces two breaking changes.
- Switch stellar-sdk's versioning to true semver! 🎉

## [v0.15.4](https://github.com/stellar/js-stellar-sdk/compare/v0.15.3...v0.15.4)

- Add types for LedgerCallBuilder.ledger.
- Add types for Server.operationFeeStats.
- Add types for the HorizonAxiosClient export.
- Move @types/\* from devDependencies to dependencies.
- Pass and use a stream response type to CallBuilders if it's different from the
  normal call response.
- Upgrade stellar-base to a version that includes types, and remove
  @types/stellar-base as a result.

## [v0.15.3](https://github.com/stellar/js-stellar-sdk/compare/v0.15.2...v0.15.3)

- In .travis.yml, try to switch from the encrypted API key to an environment
  var.

## [v0.15.2](https://github.com/stellar/js-stellar-sdk/compare/v0.15.1...v0.15.2)

- Fix Server.transactions and Server.payments definitions to properly return
  collections
- Renew the npm publish key

## [v0.15.1](https://github.com/stellar/js-stellar-sdk/compare/v0.15.0...v0.15.1)

- Add Typescript type definitions (imported from DefinitelyTyped).
- Make these changes to those definitions:
  - Add definitions for Server.fetchBaseFee and Server.fetchTimebounds
  - CallBuilder: No long always returns CollectionPaged results. Interfaces that
    extend CallBuilder should specify whether their response is a collection or
    not
  - CallBuilder: Add inflation_destination and last_modified_ledger property
  - OfferRecord: Fix the returned properties
  - TradeRecord: Fix the returned properties
  - TradesCallBuilder: Add forAccount method
  - TransactionCallBuilder: Add includeFailed method
  - Horizon.BalanceLineNative/Asset: Add buying_liabilities /
    selling_liabilities properties
- Fix documentation links.

## [v0.15.0](https://github.com/stellar/js-stellar-sdk/compare/v0.14.0...v0.15.0)

- **Breaking change**: `stellar-sdk` no longer ships with an `EventSource`
  polyfill. If you plan to support IE11 / Edge, please use
  [`event-source-polyfill`](https://www.npmjs.com/package/event-source-polyfill)
  to set `window.EventSource`.
- Upgrade `stellar-base` to a version that doesn't use the `crypto` library,
  fixing a bug with Angular 6
- Add `Server.prototype.fetchTimebounds`, a helper function that helps you set
  the `timebounds` property when initting `TransactionBuilder`. It bases the
  timebounds on server time rather than local time.

## [v0.14.0](https://github.com/stellar/js-stellar-sdk/compare/v0.13.0...v0.14.0)

- Updated some out-of-date dependencies
- Update documentation to explicitly set fees
- Add `Server.prototype.fetchBaseFee`, which devs can use to fetch the current
  base fee; we plan to add more functions to help suggest fees in future
  releases
- Add `includeFailed` to `OperationCallBuilder` for including failed
  transactions in calls
- Add `operationFeeStats` to `Server` for the new fee stats endpoint
- After submitting a transaction with a `manageOffer` operation, return a new
  property `offerResults`, which explains what happened to the offer. See
  [`Server.prototype.submitTransaction`](https://stellar.github.io/js-stellar-sdk/Server.html#submitTransaction)
  for documentation.

## 0.13.0

- Update `stellar-base` to `0.11.0`
- Added ESLint and Prettier to enforce code style
- Upgraded dependencies, including Babel to 6
- Bump local node version to 6.14.0

## 0.12.0

- Update `stellar-base` to `0.10.0`:
  - **Breaking change** Added
    [`TransactionBuilder.setTimeout`](https://stellar.github.io/js-stellar-base/TransactionBuilder.html#setTimeout)
    method that sets `timebounds.max_time` on a transaction. Because of the
    distributed nature of the Stellar network it is possible that the status of
    your transaction will be determined after a long time if the network is
    highly congested. If you want to be sure to receive the status of the
    transaction within a given period you should set the TimeBounds with
    `maxTime` on the transaction (this is what `setTimeout` does internally; if
    there's `minTime` set but no `maxTime` it will be added). Call to
    `TransactionBuilder.setTimeout` is required if Transaction does not have
    `max_time` set. If you don't want to set timeout, use `TimeoutInfinite`. In
    general you should set `TimeoutInfinite` only in smart contracts. Please
    check
    [`TransactionBuilder.setTimeout`](https://stellar.github.io/js-stellar-base/TransactionBuilder.html#setTimeout)
    docs for more information.
  - Fixed decoding empty `homeDomain`.
- Add `offset` parameter to TradeAggregationCallBuilder to reflect new changes
  to the endpoint in horizon-0.15.0

## 0.11.0

- Update `js-xdr` (by updating `stellar-base`) to support unmarshaling non-utf8
  strings.
- String fields returned by `Operation.fromXDRObject()` are of type `Buffer` now
  (except `SetOptions.home_domain` and `ManageData.name` - both required to be
  ASCII by stellar-core).

## 0.10.3

- Update `stellar-base` and xdr files.

## 0.10.2

- Update `stellar-base` (and `js-xdr`).

## 0.10.1

- Update `stellar-base` to `0.8.1`.

## 0.10.0

- Update `stellar-base` to `0.8.0` with `bump_sequence` support.

## 0.9.2

- Removed `.babelrc` file from the NPM package.

## 0.9.1

### Breaking changes

- `stellar-sdk` is now using native `Promise` instead of `bluebird`. The `catch`
  function is different. Instead of:

  ```js
  .catch(StellarSdk.NotFoundError, function (err) { /* ... */ })
  ```

  please use the following snippet:

  ```js
  .catch(function (err) {
    if (err instanceof StellarSdk.NotFoundError) { /* ... */ }
  })
  ```

- We no longer support IE 11, Firefox < 42, Chrome < 49.

### Changes

- Fixed `_ is undefined` bug.
- Browser build is around 130 KB smaller!

## 0.8.2

- Added `timeout` option to `StellarTomlResolver` and `FederationServer` calls
  (https://github.com/stellar/js-stellar-sdk/issues/158).
- Fixed adding random value to URLs multiple times
  (https://github.com/stellar/js-stellar-sdk/issues/169).
- Fixed jsdoc for classes that extend `CallBuilder`.
- Updated dependencies.
- Added `yarn.lock` file to repository.

## 0.8.1

- Add an allowed trade aggregation resolution of one minute
- Various bug fixes
- Improved documentation

## 0.8.0

- Modify `/trades` endpoint to reflect changes in horizon.
- Add `/trade_aggregations` support.
- Add `/assets` support.

## 0.7.3

- Upgrade `stellar-base`.

## 0.7.2

- Allow hex string in setOptions signers.

## 0.7.1

- Upgrade `stellar-base`.

## 0.7.0

- Support for new signer types: `sha256Hash`, `preAuthTx`.
- `StrKey` helper class with `strkey` encoding related methods.
- Removed deprecated methods: `Keypair.isValidPublicKey` (use `StrKey`),
  `Keypair.isValidSecretKey` (use `StrKey`), `Keypair.fromSeed`, `Keypair.seed`,
  `Keypair.rawSeed`.
- **Breaking changes**:
  - `Network` must be explicitly selected. Previously testnet was a default
    network.
  - `Operation.setOptions()` method `signer` param changed.
  - `Keypair.fromAccountId()` renamed to `Keypair.fromPublicKey()`.
  - `Keypair.accountId()` renamed to `Keypair.publicKey()`.
  - Dropping support for `End-of-Life` node versions.

## 0.6.2

- Updated `stellar.toml` location

## 0.6.1

- `forUpdate` methods of call builders now accept strings and numbers.
- Create a copy of attribute in a response if there is a link with the same name
  (ex. `transaction.ledger`, `transaction._links.ledger`).

## 0.6.0

- **Breaking change** `CallBuilder.stream` now reconnects when no data was
  received for a long time. This is to prevent permanent disconnects (more in:
  [#76](https://github.com/stellar/js-stellar-sdk/pull/76)). Also, this method
  now returns `close` callback instead of `EventSource` object.
- **Breaking change** `Server.loadAccount` now returns the `AccountResponse`
  object.
- **Breaking change** Upgraded `stellar-base` to `0.6.0`. `ed25519` package is
  now an optional dependency. Check `StellarSdk.FastSigning` variable to check
  if `ed25519` package is available. More in README file.
- New `StellarTomlResolver` class that allows getting `stellar.toml` file for a
  domain.
- New `Config` class to set global config values.

## 0.5.1

- Fixed XDR decoding issue when using firefox

## 0.5.0

- **Breaking change** `Server` and `FederationServer` constructors no longer
  accept object in `serverUrl` parameter.
- **Breaking change** Removed `AccountCallBuilder.address` method. Use
  `AccountCallBuilder.accountId` instead.
- **Breaking change** It's no longer possible to connect to insecure server in
  `Server` or `FederationServer` unless `allowHttp` flag in `opts` is set.
- Updated dependencies.

## 0.4.3

- Updated dependency (`stellar-base`).

## 0.4.2

- Updated dependencies.
- Added tests.
- Added `CHANGELOG.md` file.

## 0.4.1

- `stellar-base` bump. (c90c68f)

## 0.4.0

- **Breaking change** Bumped `stellar-base` to
  [0.5.0](https://github.com/stellar/js-stellar-base/blob/master/CHANGELOG.md#050).
  (b810aef)

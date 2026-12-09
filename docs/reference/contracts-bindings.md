---
title: Contracts / Bindings
description: Generate strongly-typed TypeScript bindings from a Soroban contract's WASM or interface metadata.
---

# Contracts / Bindings

## BindingGenerator

Generates TypeScript bindings for Stellar smart contracts.

This class creates fully-typed TypeScript client code from a contract's specification,
allowing developers to interact with Stellar smart contracts with full IDE support
and compile-time type checking.

```ts
class BindingGenerator {
  static fromContractId(contractId: string, rpcServer: rpc.Server): Promise<BindingGenerator>;
  static fromSpec(spec: Spec): BindingGenerator;
  static fromWasm(wasmBytes: Uint8Array): BindingGenerator;
  static fromWasmHash(wasmHash: string, rpcServer: rpc.Server): Promise<BindingGenerator>;
  generate(options: GenerateOptions): GeneratedBindings;
}
```

**Example**

```ts
// Create from a local WASM file
const wasmBytes = fs.readFileSync("./my_contract.wasm");
const generator = BindingGenerator.fromWasm(wasmBytes);
const bindings = generator.generate({ contractName: "my-contract" });
```

**Example**

```ts
// Create from a contract deployed on the network
const rpcServer = new rpc.Server("https://soroban-testnet.stellar.org");
const generator = await BindingGenerator.fromContractId(
  "CABC...XYZ",
  rpcServer
);
const bindings = generator.generate({ contractName: "my-contract" });
```

**Example**

```ts
// Create from a Spec object directly
const spec = new Spec(specEntries);
const generator = BindingGenerator.fromSpec(spec);
const bindings = generator.generate({ contractName: "my-contract" });
```

**Source:** [src/bindings/generator.ts:171](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L171)

### `BindingGenerator.fromContractId(contractId, rpcServer)`

Creates a BindingGenerator by fetching contract info from a deployed contract ID.

Retrieves the contract's WASM from the network using the contract ID,
then parses the specification. If the contract is a Stellar Asset Contract (SAC),
returns a generator with the standard SAC specification.

```ts
static fromContractId(contractId: string, rpcServer: rpc.Server): Promise<BindingGenerator>;
```

**Parameters**

- **`contractId`** — `string` (required) — The contract ID (C... address) of the deployed contract
- **`rpcServer`** — `rpc.Server` (required) — The Stellar RPC server instance

**Returns**

A Promise resolving to a new BindingGenerator instance

**Throws**

- If the contract cannot be found or fetched

**Example**

```ts
const generator = await BindingGenerator.fromContractId(
  "CABC123...XYZ",
  rpcServer
);
```

**Source:** [src/bindings/generator.ts:276](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L276)

### `BindingGenerator.fromSpec(spec)`

Creates a BindingGenerator from an existing Spec object.

Use this when you already have a parsed contract specification,
such as from manually constructed spec entries or from another source.

```ts
static fromSpec(spec: Spec): BindingGenerator;
```

**Parameters**

- **`spec`** — `Spec` (required) — The contract specification containing function and type definitions

**Returns**

A new BindingGenerator instance

**Example**

```ts
const spec = new Spec(specEntries);
const generator = BindingGenerator.fromSpec(spec);
```

**Source:** [src/bindings/generator.ts:198](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L198)

### `BindingGenerator.fromWasm(wasmBytes)`

Creates a BindingGenerator from a WASM binary buffer.

Parses the contract specification directly from the WASM file's custom section.
This is the most common method when working with locally compiled contracts.

```ts
static fromWasm(wasmBytes: Uint8Array): BindingGenerator;
```

**Parameters**

- **`wasmBytes`** — `Uint8Array` (required) — The raw WASM binary as a Uint8Array

**Returns**

A new BindingGenerator instance

**Throws**

- If the WASM file doesn't contain a valid contract spec
- If the WASM file has more than one `contractspecv0` section

**Example**

```ts
const wasmBytes = fs.readFileSync("./target/wasm32-unknown-unknown/release/my_contract.wasm");
const generator = BindingGenerator.fromWasm(wasmBytes);
```

**Source:** [src/bindings/generator.ts:219](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L219)

### `BindingGenerator.fromWasmHash(wasmHash, rpcServer)`

Creates a BindingGenerator by fetching WASM from the network using its hash.

Retrieves the WASM bytecode from Stellar RPC using the WASM hash,
then parses the contract specification from it. Useful when you know
the hash of an installed WASM but don't have the binary locally.

```ts
static fromWasmHash(wasmHash: string, rpcServer: rpc.Server): Promise<BindingGenerator>;
```

**Parameters**

- **`wasmHash`** — `string` (required) — The hex-encoded hash of the installed WASM blob
- **`rpcServer`** — `rpc.Server` (required) — The Stellar RPC server instance

**Returns**

A Promise resolving to a new BindingGenerator instance

**Throws**

- If the WASM cannot be fetched or doesn't contain a valid spec

**Example**

```ts
const rpcServer = new rpc.Server("https://soroban-testnet.stellar.org");
const generator = await BindingGenerator.fromWasmHash(
  "a1b2c3...xyz",
  rpcServer
);
```

**Source:** [src/bindings/generator.ts:245](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L245)

### `bindingGenerator.generate(options)`

Generates TypeScript bindings for the contract.

Produces all the files needed for a standalone npm package:
- `client.ts`: A typed Client class with methods for each contract function
- `types.ts`: TypeScript interfaces for all contract types (structs, enums, unions)
- `index.ts`: Barrel export file
- `package.json`, `tsconfig.json`, `README.md`, `.gitignore`: Package configuration

The generated code does not write to disk - use the returned strings
to write files as needed.

```ts
generate(options: GenerateOptions): GeneratedBindings;
```

**Parameters**

- **`options`** — `GenerateOptions` (required) — Configuration options for generation
    - `contractName`: Required. The name for the generated package (kebab-case recommended)
    - `contractId` and `networkPassphrase`: Optional. When both are set, `index.ts` exports `networks`

**Returns**

An object containing all generated file contents as strings

**Throws**

- If contractName is missing or empty

**Example**

```ts
const bindings = generator.generate({
  contractName: "my-token",
  contractId: "CABC...XYZ",
  networkPassphrase: Networks.TESTNET
});

// Write files to disk
fs.writeFileSync("./src/client.ts", bindings.client);
fs.writeFileSync("./src/types.ts", bindings.types);
```

**Source:** [src/bindings/generator.ts:320](https://github.com/stellar/js-stellar-sdk/blob/main/src/bindings/generator.ts#L320)

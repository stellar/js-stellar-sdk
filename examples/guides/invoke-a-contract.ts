/**
 * The code blocks for docs/guides/06-invoke-a-contract.md. The guide contains
 * only `<!-- snippet: invoke-a-contract.ts#name -->` markers; the docs build
 * replaces each marker with the matching `#region` below (see
 * config/snippets.ts), and test/guides/snippets.test.ts executes this file
 * top to bottom.
 *
 * This is ONE program. The guide's "Put it together" block is the `full`
 * region spanning it, and the connect, preview and send blocks are
 * overlapping views of the same lines. The guide assumes a deployed increment
 * contract and a token contract; hidden setup deploys the increment contract
 * and creates the native SAC if it is missing.
 */
// #region full
// #region connect
import { contract, Keypair, Networks } from "@stellar/stellar-sdk";
// #endregion connect
// #region query
import { rpc } from "@stellar/stellar-sdk";
// #endregion query
// #endregion full
// #region typed
import { Address } from "@stellar/stellar-sdk";
// #endregion typed
// #region diagnostics
// #region leeway-server
import { BASE_FEE, Contract, TransactionBuilder } from "@stellar/stellar-sdk";
// #endregion leeway-server
// #endregion diagnostics
import { Asset, Operation } from "@stellar/stellar-sdk";
import { deployWasm, submit } from "./setup/deploy.js";

// #region full
// #region connect
const rpcUrl = "https://soroban-testnet.stellar.org";
const networkPassphrase = Networks.TESTNET;
// #endregion connect
let contractId = "C..."; // your deployed increment contract (see Prerequisites)
// #endregion full

// #region connect
// Describe just the methods you call. `Client.from<T>()` uses this to type the
// returned client, so the calls below are checked and autocompleted — no code
// generation needed.
// #region full
interface IncrementContract {
  increment: (
    options?: contract.MethodOptions,
  ) => Promise<contract.AssembledTransaction<number>>;
}
// #endregion connect

// #region query
const server = new rpc.Server(rpcUrl);
// #endregion query
const keypair = Keypair.random();
// #region connect
const { signTransaction } = contract.basicNodeSigner(
  keypair,
  networkPassphrase,
);
// #endregion connect

// Fund a throwaway account to invoke from (the RPC-side friendbot).
await server.fundAddress(keypair.publicKey());
// #endregion full

const deployer = { rpcUrl, networkPassphrase, keypair };
contractId = await deployWasm(deployer, "increment.wasm");

// The native SAC can already exist (testnet), and creating it twice fails.
const tokenId = Asset.native().contractId(networkPassphrase);
const { entries } = await server.getLedgerEntries(
  new Contract(tokenId).getFootprint(),
);
if (entries.length === 0) {
  await submit(
    deployer,
    Operation.createStellarAssetContract({ asset: Asset.native() }),
  );
}

// #region full
// #region connect
const client = await contract.Client.from<IncrementContract>({
  contractId,
  rpcUrl,
  networkPassphrase,
  publicKey: keypair.publicKey(),
  signTransaction,
});
// #endregion connect
// #endregion full

// #region query
// Discover what the contract exposes, from just its ID.
const methods = await server.getContractMethods(tokenId);
// [
//   { name: "decimals", inputs: [], outputs: ["U32"] },
//   { name: "balance", inputs: [{ name: "id", type: "Address" }], outputs: ["I128"] },
//   { name: "transfer", inputs: [...], outputs: [] },
// ]

// Read one of its read-only methods in a single line.
const { result: decimals, isReadCall } = await server.queryContract<number>(
  tokenId,
  "decimals",
);

const { result: balance } = await server.queryContract<bigint>(
  tokenId,
  "balance",
  {
    id: keypair.publicKey(), // named arguments, keyed by the method's parameter names
  },
);
// #endregion query

for (const name of ["decimals", "balance", "transfer"]) {
  if (!methods.some((m) => m.name === name)) {
    throw new Error(`getContractMethods did not list ${name}`);
  }
}
if (decimals !== 7 || !isReadCall) {
  throw new Error(`decimals returned ${decimals}, isReadCall ${isReadCall}`);
}
if (typeof balance !== "bigint" || balance <= 0n) {
  throw new Error(`balance returned ${String(balance)}`);
}

// #region typed
// The token's spec: `balance` takes an `Address` and returns an `i128`;
// `transfer` takes two `Address` values and an `i128`, and returns nothing.
interface TokenContract {
  balance: (
    args: { id: string | Address },
    options?: contract.MethodOptions,
  ) => Promise<contract.AssembledTransaction<bigint>>;
  transfer: (
    args: { from: string | Address; to: string | Address; amount: bigint },
    options?: contract.MethodOptions,
  ) => Promise<contract.AssembledTransaction<void>>;
}

const token = await contract.Client.from<TokenContract>({
  contractId: tokenId,
  rpcUrl,
  networkPassphrase,
  publicKey: keypair.publicKey(),
});
const { result: tokenBalance } = await token.balance({
  id: keypair.publicKey(),
});
// #endregion typed

if (tokenBalance !== balance) {
  throw new Error(`typed balance ${tokenBalance}, queryContract ${balance}`);
}
// A wrong parameter name in `transfer` fails here; simulation sends nothing.
const transferTx = await token.transfer({
  from: keypair.publicKey(),
  to: contractId,
  amount: 1n,
});
if (transferTx.result != null) {
  throw new Error(`transfer returned ${String(transferTx.result)}`);
}

// #region full
// Preview the call for free with simulation.
// #region preview
const tx = await client.increment();
// #endregion preview
console.log("preview:", tx.result);
// #endregion full
// #region preview
tx.result; // the value the call would return; nothing has been sent
// #endregion preview

if (tx.result !== 1 || tx.isReadCall) {
  throw new Error(`preview returned ${tx.result}, isReadCall ${tx.isReadCall}`);
}

// #region full
// Sign and send to apply it on-chain.
// #region send
const sent = await tx.signAndSend();
// #endregion send
console.log("applied:", sent.result);
// #endregion full
// #region send
sent.result; // the applied result; send again and the counter advances
// #endregion send

if (sent.result !== 1) {
  throw new Error(`increment applied ${sent.result}, expected 1`);
}

// #region leeway-server
// Extra CPU instructions on top of the simulated amount. This raises the fee.
const leeway = { cpuInstructions: 1_000_000 };

const invokeTx = new TransactionBuilder(
  await server.getAccount(keypair.publicKey()),
  { fee: BASE_FEE, networkPassphrase },
)
  .addOperation(new Contract(contractId).call("increment"))
  .setTimeout(30)
  .build();

const prepared = await server.prepareTransaction(invokeTx, {
  addlResources: leeway,
});
// #endregion leeway-server

// Without these checks, a dropped leeway would still leave the snippet green.
async function instructionsWithoutLeeway(tx: typeof invokeTx) {
  const baseline = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(baseline)) {
    throw new Error("baseline simulation failed");
  }
  return baseline.transactionData.build().resources.instructions;
}
// The leeway replaces a smaller default margin in RPC, so the difference is
// less than cpuInstructions; a dropped leeway gives exactly the same count.
function expectLeeway(withLeeway: number, without: number, label: string) {
  if (withLeeway <= without) {
    throw new Error(`${label}: ${withLeeway} instructions, ${without} without`);
  }
}

const preparedEnvelope = prepared.toEnvelope();
if (
  preparedEnvelope.type !== "envelopeTypeTx" ||
  preparedEnvelope.value.tx.ext.type !== "sorobanData"
) {
  throw new Error("prepareTransaction returned no Soroban data");
}
expectLeeway(
  preparedEnvelope.value.tx.ext.value.resources.instructions,
  await instructionsWithoutLeeway(invokeTx),
  "prepareTransaction",
);

// #region leeway-client
// Build the call without simulating it, then simulate with your options.
const tuned = await client.increment({ simulate: false });
if (tuned.raw === undefined) throw new Error("transaction not built");
const built = tuned.raw.build();

const sim = await server.simulateTransaction(built, leeway);
if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("simulation failed");
// #endregion leeway-client

expectLeeway(
  sim.transactionData.build().resources.instructions,
  await instructionsWithoutLeeway(built),
  "simulateTransaction",
);

// #region leeway-client

// Write the result back, then use the transaction as usual.
tuned.simulation = sim;
tuned.built = rpc.assembleTransaction(built, sim).build();
const tunedSent = await tuned.signAndSend();
// #endregion leeway-client

if (tunedSent.result !== 2) {
  throw new Error(`increment applied ${tunedSent.result}, expected 2`);
}

// #region diagnostics
// The increment contract has no `decrement` function, so this call fails.
const badCall = new TransactionBuilder(
  await server.getAccount(keypair.publicKey()),
  { fee: BASE_FEE, networkPassphrase },
)
  .addOperation(new Contract(contractId).call("decrement"))
  .setTimeout(30)
  .build();
const failed = await server.simulateTransaction(badCall);

// Also takes a sendTransaction or getTransaction response.
const diagnostics = rpc.inspectDiagnosticEvents(failed);
for (const event of diagnostics) {
  console.log(event.type, event.contractId, event.topics, event.data);
}

// The host reports the failure in the event whose first topic is "error".
const hostError = diagnostics.find((event) => event.topics[0] === "error");
// #endregion diagnostics

if (!rpc.Api.isSimulationError(failed)) {
  throw new Error("simulating a missing function did not fail");
}
if (hostError === undefined) {
  throw new Error(
    `no host error among ${diagnostics.length} diagnostic events`,
  );
}

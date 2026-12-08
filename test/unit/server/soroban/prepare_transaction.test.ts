import { describe, it, afterEach, expect, vi } from "vitest";

import { serverUrl } from "../../../constants.js";
import * as StellarSdk from "../../../../src/index.js";
import * as xdr from "../../../../src/xdr/index.js";

const {
  Account,
  Contract,
  Keypair,
  Operation,
  rpc,
  SorobanDataBuilder,
  TimeoutInfinite,
  TransactionBuilder,
} = StellarSdk;

const contract = new Contract(
  "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
);

function buildTransaction() {
  const source = new Account(Keypair.random().publicKey(), "1");
  return new TransactionBuilder(source, { fee: "100" })
    .setNetworkPassphrase("Test")
    .setTimeout(TimeoutInfinite)
    .addOperation(
      Operation.invokeHostFunction({
        func: xdr.HostFunction.hostFunctionTypeInvokeContract(
          new xdr.InvokeContractArgs({
            contractAddress: contract.address().toScAddress(),
            functionName: "hello",
            args: [],
          }),
        ),
        auth: [],
      }),
    )
    .build();
}

const successResult = {
  id: "1",
  latestLedger: 3,
  minResourceFee: "15",
  transactionData: new SorobanDataBuilder()
    .setResourceFee("15")
    .build()
    .toXdr("base64"),
  results: [{ auth: [], xdr: xdr.ScVal.scvVoid().toXdr("base64") }],
};

function rpcResponse(result: object) {
  return {
    data: { jsonrpc: "2.0", id: 1, result },
    headers: {},
    config: {},
    status: 200,
    statusText: "OK",
  };
}

function setup(result: object = successResult) {
  const server = new rpc.Server(serverUrl);
  const mockPost = vi
    .spyOn(server.httpClient, "post")
    .mockResolvedValue(rpcResponse(result));
  const tx = buildTransaction();
  return { server, mockPost, tx, blob: tx.toXdr() };
}

function expectParams(
  mockPost: ReturnType<typeof setup>["mockPost"],
  params: object,
) {
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledWith(serverUrl, {
    jsonrpc: "2.0",
    id: 1,
    method: "simulateTransaction",
    params,
  });
}

describe("Server#prepareTransaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("simulates with the default flags when no second argument is given", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx);
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: true,
    });
  });

  it("keeps the boolean form for useUpgradedAuth", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, false);
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: false,
    });
  });

  // Untyped JS callers passed these before the options form existed; only a
  // real object may take the new path.
  it("passes a null second argument through as before", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, JSON.parse("null"));
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: null,
    });
  });

  it("treats an empty options object like no second argument", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, {});
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: true,
    });
  });

  it("forwards addlResources as resourceConfig", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, {
      addlResources: { cpuInstructions: 1_000_000 },
    });
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: true,
      resourceConfig: { instructionLeeway: 1_000_000 },
    });
  });

  it("forwards a zero leeway, like simulateTransaction", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, {
      addlResources: { cpuInstructions: 0 },
    });
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: true,
      resourceConfig: { instructionLeeway: 0 },
    });
  });

  it("forwards authMode", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, { authMode: "enforce" });
    expectParams(mockPost, {
      transaction: blob,
      authMode: "enforce",
      useUpgradedAuth: true,
    });
  });

  it("forwards useUpgradedAuth from the options object", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, { useUpgradedAuth: false });
    expectParams(mockPost, {
      transaction: blob,
      authMode: undefined,
      useUpgradedAuth: false,
    });
  });

  it("forwards all options together", async () => {
    const { server, mockPost, tx, blob } = setup();
    await server.prepareTransaction(tx, {
      addlResources: { cpuInstructions: 500 },
      authMode: "record_allow_nonroot",
      useUpgradedAuth: false,
    });
    expectParams(mockPost, {
      transaction: blob,
      authMode: "record_allow_nonroot",
      useUpgradedAuth: false,
      resourceConfig: { instructionLeeway: 500 },
    });
  });

  it("returns the transaction assembled from the simulation", async () => {
    const { server, tx } = setup();
    const prepared = await server.prepareTransaction(tx, {
      addlResources: { cpuInstructions: 1 },
    });
    expect(prepared.fee).toBe("115");
    const envelope = prepared.toEnvelope();
    if (envelope.type !== "envelopeTypeTx") {
      throw new Error(`unexpected envelope type ${envelope.type}`);
    }
    expect(envelope.value.tx.ext.type).toBe("sorobanData");
  });

  it("throws the simulation error message when simulation fails", async () => {
    const { server, tx } = setup({
      id: "1",
      latestLedger: 3,
      error: "HostError: Error(Budget, ExceededLimit)",
      events: [],
    });
    await expect(
      server.prepareTransaction(tx, { authMode: "enforce" }),
    ).rejects.toThrow("HostError: Error(Budget, ExceededLimit)");
  });
});

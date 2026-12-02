import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  Account,
  Asset,
  Keypair,
  Memo,
  MuxedAccount,
  rpc,
  xdr,
} from "../../../../src/index.js";
import type { HttpClientResponse } from "../../../../src/http-client/index.js";
import { serverUrl } from "../../../constants.js";

const { Server, preflightPayment } = rpc;

const RESERVE = 5_000_000;
const XLM = 10_000_000n;
// A testnet ledger header; the tests rebuild it with their own base reserve.
const HEADER_XDR =
  "AAAAGrP0s/PGggfZROfm4UrD2ul0kjwslx8W5YhzlGrP1kmlLqJv3aMl3XEf5FOicCD8tDOT0RNfC5huOz82oO+R2lYAAAAAaeEr4gAAAAAAAAABAAAAALVdELK7fShO1cA6R6XhtZDJD1eDVUccxFB7voIE0jyLAAAAQEMyjPK8bIfQbIrUCHW40CP4+YvCImxg16wuSIjEl43NwDbpsGwu3wQmbi/u8WIZsL6MSTLMXlyXYJDZsRM1pQVU05gS2Au4O3vlO2eyFYdtVS8dCHe0xpQYHXySoXVMo7cVZULv/3jAlcjIvlsAn9k0QMOkSYl3lWBCxEKVK785AB+dnA3gtrOnZAAAAAABMFvNhVUAAAAAAAAAAAABiJMAAABkAExLQAAAAMgQFSWR4kocJqxbAsjAStNr1C1FPlc8QXXsjTfs9IydXFT0EtE8W/9jSNRWmLdX985erJs28eCPXUKZpEvoEx+1H5C0OqNqUACzQFS756EBZ0pgw/b3mKoBb8yYOXC9yWGOFIykqWNbxH+1ZyiD369YvoPJhDkeL1vb0PUdGO+NuAAAAAA=";

const keypair = (fill: number) =>
  Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(fill));
const SOURCE = keypair(1).publicKey();
const DESTINATION = keypair(2).publicKey();
const ISSUER = keypair(3).publicKey();
const USD = new Asset("USD", ISSUER);

const accountId = (g: string) => Keypair.fromPublicKey(g).xdrAccountId();

const accountKey = (g: string) =>
  xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: accountId(g) }));
const trustlineKey = (g: string) =>
  xdr.LedgerKey.trustline(
    new xdr.LedgerKeyTrustLine({
      accountId: accountId(g),
      asset: USD.toTrustLineXdrObject(),
    }),
  );
const memoKey = (g: string) =>
  xdr.LedgerKey.data(
    new xdr.LedgerKeyData({
      accountId: accountId(g),
      dataName: "config.memo_required",
    }),
  );

function accountEntry(g: string, balance: bigint): xdr.LedgerEntryData {
  return xdr.LedgerEntryData.account(
    new xdr.AccountEntry({
      accountId: accountId(g),
      balance,
      seqNum: 1n,
      numSubEntries: 0,
      inflationDest: null,
      flags: 0,
      homeDomain: "",
      thresholds: new Uint8Array([1, 0, 0, 0]),
      signers: [],
      ext: xdr.AccountEntryExt.v0(),
    }),
  );
}

function trustlineEntry(g: string, balance = 50n * XLM): xdr.LedgerEntryData {
  return xdr.LedgerEntryData.trustline(
    new xdr.TrustLineEntry({
      accountId: accountId(g),
      asset: USD.toTrustLineXdrObject(),
      balance,
      limit: 1_000n * XLM,
      flags: 1,
      ext: xdr.TrustLineEntryExt.v0(),
    }),
  );
}

function memoEntry(g: string): xdr.LedgerEntryData {
  return xdr.LedgerEntryData.data(
    new xdr.DataEntry({
      accountId: accountId(g),
      dataName: "config.memo_required",
      dataValue: new TextEncoder().encode("1"),
      ext: xdr.DataEntryExt.v0(),
    }),
  );
}

function headerXdr(baseReserve: number): string {
  const header = xdr.LedgerHeader.fromXdr(HEADER_XDR, "base64");
  return new xdr.LedgerHeader({ ...header, baseReserve }).toXdr("base64");
}

const b64 = (k: xdr.LedgerKey) => k.toXdr("base64");

function httpResponse(result: object): HttpClientResponse {
  return {
    data: { result },
    headers: {},
    config: {},
    status: 200,
    statusText: "OK",
  };
}

interface RpcState {
  entries: Array<[xdr.LedgerKey, xdr.LedgerEntryData]>;
  /** `undefined` leaves the field out of the response */
  headerXdr: string | undefined;
}

function setup() {
  const server = new Server(serverUrl);
  const mockPost = vi.spyOn(server.httpClient, "post");
  return { server, mockPost };
}

describe("preflightPayment", () => {
  let server: ReturnType<typeof setup>["server"];
  let mockPost: ReturnType<typeof setup>["mockPost"];
  let rpcState: RpcState;

  function respond(entries: RpcState["entries"]) {
    rpcState.entries = entries;
  }

  function callsTo(method: string) {
    return mockPost.mock.calls.filter(([, body]) => body.method === method);
  }

  function requestedKeys(): string[] {
    const calls = callsTo("getLedgerEntries");
    expect(calls).toHaveLength(1);
    const [url, body] = calls[0];
    expect(url).toBe(serverUrl);
    return [...body.params.keys].sort();
  }

  beforeEach(() => {
    ({ server, mockPost } = setup());
    rpcState = { entries: [], headerXdr: headerXdr(RESERVE) };
    mockPost.mockImplementation((_url, body) => {
      if (body.method === "getLatestLedger") {
        return Promise.resolve(
          httpResponse({
            id: "id",
            sequence: 1,
            protocolVersion: "23",
            closeTime: "0",
            headerXdr: rpcState.headerXdr,
            // Not valid XDR: the preflight must never decode the close meta.
            metadataXdr: "not-xdr",
          }),
        );
      }
      return Promise.resolve(
        httpResponse({
          latestLedger: 1,
          entries: rpcState.entries.map(([key, val]) => ({
            key: b64(key),
            xdr: val.toXdr("base64"),
          })),
        }),
      );
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const nativeRequest = {
    source: SOURCE,
    destination: DESTINATION,
    asset: Asset.native(),
    amount: "10",
  };

  it("loads both accounts and the memo entry in one call for XLM", async () => {
    respond([
      [accountKey(SOURCE), accountEntry(SOURCE, 100n * XLM)],
      [accountKey(DESTINATION), accountEntry(DESTINATION, 0n)],
    ]);
    const result = await preflightPayment(server, nativeRequest);
    expect(result).toEqual({ ok: true, issues: [] });
    expect(requestedKeys()).toEqual(
      [accountKey(SOURCE), accountKey(DESTINATION), memoKey(DESTINATION)]
        .map(b64)
        .sort(),
    );
    expect(callsTo("getLatestLedger")).toHaveLength(1);
  });

  it("adds both trustlines for a non-native asset", async () => {
    respond([
      [accountKey(SOURCE), accountEntry(SOURCE, 100n * XLM)],
      [accountKey(DESTINATION), accountEntry(DESTINATION, 0n)],
      [trustlineKey(SOURCE), trustlineEntry(SOURCE)],
      [trustlineKey(DESTINATION), trustlineEntry(DESTINATION, 0n)],
    ]);
    const result = await preflightPayment(server, {
      ...nativeRequest,
      asset: USD,
    });
    expect(result).toEqual({ ok: true, issues: [] });
    expect(requestedKeys()).toEqual(
      [
        accountKey(SOURCE),
        accountKey(DESTINATION),
        trustlineKey(SOURCE),
        trustlineKey(DESTINATION),
        memoKey(DESTINATION),
      ]
        .map(b64)
        .sort(),
    );
  });

  it("does not ask for the issuer's own trustline", async () => {
    await preflightPayment(server, {
      ...nativeRequest,
      asset: USD,
      source: ISSUER,
    });
    const keys = requestedKeys();
    expect(keys).not.toContain(b64(trustlineKey(ISSUER)));
    expect(keys).toContain(b64(trustlineKey(DESTINATION)));
  });

  it("skips the memo key when the payment has a memo", async () => {
    await preflightPayment(server, { ...nativeRequest, memo: Memo.text("x") });
    expect(requestedKeys()).not.toContain(b64(memoKey(DESTINATION)));
  });

  it("skips the memo key for a muxed destination", async () => {
    await preflightPayment(server, {
      ...nativeRequest,
      destination: new MuxedAccount(
        new Account(DESTINATION, "0"),
        "7",
      ).accountId(),
    });
    const keys = requestedKeys();
    expect(keys).toContain(b64(accountKey(DESTINATION)));
    expect(keys).not.toContain(b64(memoKey(DESTINATION)));
  });

  it("sends each key once when paying itself", async () => {
    await preflightPayment(server, { ...nativeRequest, destination: SOURCE });
    const keys = requestedKeys();
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("matches entries by key, not by position", async () => {
    respond([
      [memoKey(DESTINATION), memoEntry(DESTINATION)],
      [trustlineKey(SOURCE), trustlineEntry(SOURCE)],
      [accountKey(SOURCE), accountEntry(SOURCE, 100n * XLM)],
    ]);
    const result = await preflightPayment(server, {
      ...nativeRequest,
      asset: USD,
    });
    expect(result.issues.map((i) => i.code)).toEqual([
      "destination-not-found",
      "memo-required",
    ]);
  });

  it("reports missing accounts when no entries come back", async () => {
    const result = await preflightPayment(server, nativeRequest);
    expect(result.issues.map((i) => i.code)).toEqual([
      "source-not-found",
      "destination-not-found",
    ]);
  });

  it("uses the base reserve from the latest ledger header", async () => {
    // 11 XLM: covers 10 XLM over a 1 XLM minimum, not over a 2 XLM one
    respond([
      [accountKey(SOURCE), accountEntry(SOURCE, 11n * XLM)],
      [accountKey(DESTINATION), accountEntry(DESTINATION, 0n)],
    ]);
    expect((await preflightPayment(server, nativeRequest)).ok).toBe(true);

    rpcState.headerXdr = headerXdr(2 * RESERVE);
    const result = await preflightPayment(server, nativeRequest);
    expect(result.issues.map((i) => i.code)).toEqual(["source-underfunded"]);
  });

  // getLatestLedger carries the whole close meta (about 1 s on mainnet), and
  // only the XLM balance check reads the base reserve.
  it("does not call getLatestLedger for a non-native asset", async () => {
    await preflightPayment(server, { ...nativeRequest, asset: USD });
    expect(callsTo("getLedgerEntries")).toHaveLength(1);
    expect(callsTo("getLatestLedger")).toHaveLength(0);
  });

  it("does not call getLatestLedger for an XLM self-payment", async () => {
    await preflightPayment(server, { ...nativeRequest, destination: SOURCE });
    expect(callsTo("getLatestLedger")).toHaveLength(0);
  });

  it("throws a clear TypeError when the response has no headerXdr", async () => {
    rpcState.headerXdr = undefined;
    await expect(preflightPayment(server, nativeRequest)).rejects.toThrow(
      "invalid getLatestLedger response missing fields: headerXdr",
    );
  });

  it("starts both requests before either one settles", async () => {
    const releases: Array<() => void> = [];
    const respondWith = mockPost.getMockImplementation();
    mockPost.mockImplementation(
      (url, body, config) =>
        new Promise<HttpClientResponse>((resolve, reject) => {
          releases.push(() => {
            if (!respondWith) {
              reject(new Error("no mock implementation"));
              return;
            }
            respondWith(url, body, config).then(resolve, reject);
          });
        }),
    );
    const pending = preflightPayment(server, nativeRequest);
    await Promise.resolve();
    expect(callsTo("getLedgerEntries")).toHaveLength(1);
    expect(callsTo("getLatestLedger")).toHaveLength(1);
    releases.forEach((release) => release());
    await pending;
  });

  it("throws on invalid input before any request", async () => {
    await expect(
      preflightPayment(server, { ...nativeRequest, amount: "-1" }),
    ).rejects.toThrow(TypeError);
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("propagates a getLedgerEntries failure", async () => {
    const respondWith = mockPost.getMockImplementation();
    mockPost.mockImplementation((url, body, config) =>
      body.method === "getLedgerEntries" || !respondWith
        ? Promise.reject(new Error("network down"))
        : respondWith(url, body, config),
    );
    await expect(preflightPayment(server, nativeRequest)).rejects.toThrow(
      "network down",
    );
  });

  it("propagates a getLatestLedger failure", async () => {
    const respondWith = mockPost.getMockImplementation();
    mockPost.mockImplementation((url, body, config) =>
      body.method === "getLatestLedger" || !respondWith
        ? Promise.reject(new Error("rpc error"))
        : respondWith(url, body, config),
    );
    await expect(preflightPayment(server, nativeRequest)).rejects.toThrow(
      "rpc error",
    );
  });
});

import { describe, it, expect } from "vitest";
import {
  Account,
  Asset,
  Keypair,
  Memo,
  MuxedAccount,
  StrKey,
  xdr,
} from "../../../../src/index.js";
import {
  checkPayment,
  parsePaymentRequest,
  type PaymentLedgerState,
  type PaymentPreflightRequest,
} from "../../../../src/rpc/payment_preflight.js";

const RESERVE = 5_000_000; // 0.5 XLM
const XLM = 10_000_000n;

const keypair = (fill: number) =>
  Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(fill));
const SOURCE = keypair(1).publicKey();
const DESTINATION = keypair(2).publicKey();
const ISSUER = keypair(3).publicKey();
const USD = new Asset("USD", ISSUER);

const muxed = (g: string) =>
  new MuxedAccount(new Account(g, "0"), "7").accountId();

function account(
  g: string,
  balance: bigint,
  opts: {
    numSubEntries?: number;
    numSponsoring?: number;
    numSponsored?: number;
    selling?: bigint;
    buying?: bigint;
  } = {},
): xdr.AccountEntry {
  const {
    numSponsoring = 0,
    numSponsored = 0,
    selling = 0n,
    buying = 0n,
  } = opts;
  return new xdr.AccountEntry({
    accountId: Keypair.fromPublicKey(g).xdrPublicKey(),
    balance,
    seqNum: 1n,
    numSubEntries: opts.numSubEntries ?? 0,
    inflationDest: null,
    flags: 0,
    homeDomain: "",
    thresholds: new Uint8Array([1, 0, 0, 0]),
    signers: [],
    ext: xdr.AccountEntryExt.v1(
      new xdr.AccountEntryExtensionV1({
        liabilities: new xdr.Liabilities({ buying, selling }),
        ext: xdr.AccountEntryExtensionV1Ext.v2(
          new xdr.AccountEntryExtensionV2({
            numSponsored,
            numSponsoring,
            signerSponsoringIDs: [],
            ext: xdr.AccountEntryExtensionV2Ext.v0(),
          }),
        ),
      }),
    ),
  });
}

function trustline(
  g: string,
  opts: {
    balance?: bigint;
    limit?: bigint;
    flags?: number;
    buying?: bigint;
    selling?: bigint;
  } = {},
): xdr.TrustLineEntry {
  const { buying = 0n, selling = 0n } = opts;
  return new xdr.TrustLineEntry({
    accountId: Keypair.fromPublicKey(g).xdrPublicKey(),
    asset: USD.toTrustLineXdrObject(),
    balance: opts.balance ?? 0n,
    limit: opts.limit ?? 1_000n * XLM,
    flags: opts.flags ?? 1,
    ext:
      buying === 0n && selling === 0n
        ? xdr.TrustLineEntryExt.v0()
        : xdr.TrustLineEntryExt.v1(
            new xdr.TrustLineEntryV1({
              liabilities: new xdr.Liabilities({ buying, selling }),
              ext: xdr.TrustLineEntryV1Ext.v0(),
            }),
          ),
  });
}

function memoEntry(g: string, value: string): xdr.DataEntry {
  return new xdr.DataEntry({
    accountId: Keypair.fromPublicKey(g).xdrPublicKey(),
    dataName: "config.memo_required",
    dataValue: new TextEncoder().encode(value),
    ext: xdr.DataEntryExt.v0(),
  });
}

function check(
  request: Partial<PaymentPreflightRequest>,
  state: Omit<PaymentLedgerState, "baseReserve">,
) {
  const parsed = parsePaymentRequest({
    source: SOURCE,
    destination: DESTINATION,
    asset: Asset.native(),
    amount: "10",
    ...request,
  });
  return checkPayment(parsed, { baseReserve: RESERVE, ...state });
}

const codes = (r: ReturnType<typeof check>) => r.issues.map((i) => i.code);

describe("parsePaymentRequest", () => {
  const base = {
    source: SOURCE,
    destination: DESTINATION,
    asset: Asset.native(),
    amount: "1.5",
  };

  it("converts the amount to stroops", () => {
    expect(parsePaymentRequest(base).amount).toBe(15_000_000n);
  });

  it("keeps G addresses as they are", () => {
    const parsed = parsePaymentRequest(base);
    expect(parsed.source).toBe(SOURCE);
    expect(parsed.destination).toBe(DESTINATION);
    expect(parsed.destinationMuxed).toBe(false);
  });

  it("resolves M addresses to their base accounts", () => {
    const parsed = parsePaymentRequest({
      ...base,
      source: muxed(SOURCE),
      destination: muxed(DESTINATION),
    });
    expect(parsed.source).toBe(SOURCE);
    expect(parsed.destination).toBe(DESTINATION);
    expect(parsed.destinationMuxed).toBe(true);
  });

  it("treats a missing or none memo as no memo", () => {
    expect(parsePaymentRequest(base).hasMemo).toBe(false);
    expect(parsePaymentRequest({ ...base, memo: Memo.none() }).hasMemo).toBe(
      false,
    );
    expect(
      parsePaymentRequest({ ...base, memo: Memo.text("hi") }).hasMemo,
    ).toBe(true);
  });

  it("rejects a contract destination and points to simulation", () => {
    const contract = StrKey.encodeContract(new Uint8Array(32));
    expect(() =>
      parsePaymentRequest({ ...base, destination: contract }),
    ).toThrow(/simulateTransaction/);
    expect(() => parsePaymentRequest({ ...base, source: contract })).toThrow(
      TypeError,
    );
  });

  it.each(["", "GABC", "not an address"])(
    "rejects the invalid address %j",
    (address) => {
      expect(() =>
        parsePaymentRequest({ ...base, destination: address }),
      ).toThrow(TypeError);
      expect(() => parsePaymentRequest({ ...base, source: address })).toThrow(
        TypeError,
      );
    },
  );

  it.each(["0", "-1", "1.12345678", "abc", ""])(
    "rejects the invalid amount %j",
    (amount) => {
      expect(() => parsePaymentRequest({ ...base, amount })).toThrow(TypeError);
    },
  );

  it("treats a null memo from JS callers as no memo", () => {
    // Cast: a plain JS caller can pass `null`, which the type does not allow.
    const memo = JSON.parse("null") as Memo | undefined;
    expect(parsePaymentRequest({ ...base, memo }).hasMemo).toBe(false);
  });

  it("treats a plain { type } object as a memo, as Memo itself is read", () => {
    const none = JSON.parse('{ "type": "none" }') as Memo;
    const id = JSON.parse('{ "type": "id" }') as Memo;
    expect(parsePaymentRequest({ ...base, memo: none }).hasMemo).toBe(false);
    expect(parsePaymentRequest({ ...base, memo: id }).hasMemo).toBe(true);
  });

  // An invalid memo must not silently skip the SEP-29 check.
  it.each([
    ["an empty string", ""],
    ["a string", "hello"],
    ["a number", 0],
    ["false", false],
    ["an empty object", {}],
    ["an unknown type", { type: "bogus" }],
    ["an object with no prototype", Object.create(null)],
  ])("rejects %s as the memo, naming the field", (_, memo) => {
    // Cast: a plain JS caller can pass any value here.
    expect(() => parsePaymentRequest({ ...base, memo: memo as Memo })).toThrow(
      /memo/,
    );
  });

  it.each([
    ["a plain object", { code: "USD", issuer: ISSUER }],
    ["null", null],
    ["a string", "USD"],
    ["an object with no prototype", Object.create(null)],
  ])("rejects %s as the asset, naming the field", (_, asset) => {
    // Cast: a plain JS caller can pass any value here.
    expect(() =>
      parsePaymentRequest({ ...base, asset: asset as Asset }),
    ).toThrow(/asset/);
  });
});

describe("checkPayment", () => {
  describe("native", () => {
    it("passes when both accounts exist and the source can pay", () => {
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, 100n * XLM),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(result).toEqual({ ok: true, issues: [] });
    });

    it("reports a missing source", () => {
      const result = check(
        {},
        { destinationAccount: account(DESTINATION, 0n) },
      );
      expect(result.ok).toBe(false);
      expect(codes(result)).toEqual(["source-not-found"]);
    });

    it("reports a missing destination and suggests createAccount", () => {
      const result = check({}, { sourceAccount: account(SOURCE, 100n * XLM) });
      expect(codes(result)).toEqual(["destination-not-found"]);
      expect(result.issues[0].fix).toMatch(/createAccount/);
    });

    it("passes when the balance covers the reserve, liabilities and amount exactly", () => {
      // 1 subentry: min 1.5 XLM; selling 2 XLM; amount 10 XLM
      const balance = 15_000_000n + 2n * XLM + 10n * XLM;
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, balance, {
            numSubEntries: 1,
            selling: 2n * XLM,
          }),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("reports underfunded one stroop below the boundary", () => {
      const balance = 15_000_000n + 2n * XLM + 10n * XLM - 1n;
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, balance, {
            numSubEntries: 1,
            selling: 2n * XLM,
          }),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(codes(result)).toEqual(["source-underfunded"]);
    });

    it("counts sponsored reserves in the source's favour", () => {
      // 2 subentries, both sponsored: min 1 XLM, so 11 XLM covers 10
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, 11n * XLM, {
            numSubEntries: 2,
            numSponsored: 2,
          }),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("counts reserves the source sponsors against it", () => {
      // sponsoring 2: min 2 XLM, so 11 XLM does not cover 10
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, 11n * XLM, { numSponsoring: 2 }),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(codes(result)).toEqual(["source-underfunded"]);
    });

    it("never needs a trustline", () => {
      const result = check(
        {},
        {
          sourceAccount: account(SOURCE, 100n * XLM),
          destinationAccount: account(DESTINATION, 0n),
        },
      );
      expect(codes(result)).not.toContain("destination-no-trustline");
      expect(codes(result)).not.toContain("source-no-trustline");
    });

    // Core's addBalance caps a native balance at INT64_MAX minus buying
    // liabilities and returns PAYMENT_LINE_FULL above it.
    describe("destination at the int64 limit", () => {
      const INT64_MAX = 2n ** 63n - 1n;
      const source = account(SOURCE, 100n * XLM);

      it("passes when the amount exactly fits", () => {
        const result = check(
          {},
          {
            sourceAccount: source,
            destinationAccount: account(DESTINATION, INT64_MAX - 15n * XLM, {
              buying: 5n * XLM,
            }),
          },
        );
        expect(result.ok).toBe(true);
      });

      it("reports a full line one stroop over the limit", () => {
        const result = check(
          {},
          {
            sourceAccount: source,
            destinationAccount: account(DESTINATION, INT64_MAX - 15n * XLM, {
              buying: 5n * XLM + 1n,
            }),
          },
        );
        expect(codes(result)).toEqual(["destination-line-full"]);
      });
    });

    it("needs the base reserve, and throws without it", () => {
      const parsed = parsePaymentRequest({
        source: SOURCE,
        destination: DESTINATION,
        asset: Asset.native(),
        amount: "1",
      });
      expect(() =>
        checkPayment(parsed, { sourceAccount: account(SOURCE, 100n * XLM) }),
      ).toThrow(/baseReserve/);
    });
  });

  describe("non-native", () => {
    const accounts = {
      sourceAccount: account(SOURCE, 100n * XLM),
      destinationAccount: account(DESTINATION, 100n * XLM),
    };

    it("passes with authorized trustlines and enough balance", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(result).toEqual({ ok: true, issues: [] });
    });

    it("reports a missing source trustline", () => {
      const result = check(
        { asset: USD },
        { ...accounts, destinationTrustline: trustline(DESTINATION) },
      );
      expect(codes(result)).toEqual(["source-no-trustline"]);
    });

    it.each([
      ["maintain liabilities only", 2],
      ["no flags", 0],
    ])("reports an unauthorized source trustline (%s)", (_, flags) => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM, flags }),
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(codes(result)).toEqual(["source-not-authorized"]);
    });

    it("passes when balance minus selling liabilities equals the amount", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, {
            balance: 15n * XLM,
            selling: 5n * XLM,
          }),
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("reports underfunded when selling liabilities lock the balance", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, {
            balance: 15n * XLM,
            selling: 5n * XLM + 1n,
          }),
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(codes(result)).toEqual(["source-underfunded"]);
    });

    it("skips the source trustline checks when the source is the issuer", () => {
      const result = check(
        { asset: USD, source: ISSUER },
        {
          sourceAccount: account(ISSUER, 100n * XLM),
          destinationAccount: accounts.destinationAccount,
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("reports a missing destination trustline", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
        },
      );
      expect(codes(result)).toEqual(["destination-no-trustline"]);
    });

    it.each([
      ["maintain liabilities only", 2],
      ["no flags", 0],
    ])("reports an unauthorized destination trustline (%s)", (_, flags) => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
          destinationTrustline: trustline(DESTINATION, { flags }),
        },
      );
      expect(codes(result)).toEqual(["destination-not-authorized"]);
    });

    it("treats the clawback bit as not affecting authorization", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM, flags: 5 }),
          destinationTrustline: trustline(DESTINATION, { flags: 5 }),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("passes when the line has exactly the room for the amount", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
          destinationTrustline: trustline(DESTINATION, {
            limit: 100n * XLM,
            balance: 85n * XLM,
            buying: 5n * XLM,
          }),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("reports a full line when buying liabilities take the room", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
          destinationTrustline: trustline(DESTINATION, {
            limit: 100n * XLM,
            balance: 85n * XLM,
            buying: 5n * XLM + 1n,
          }),
        },
      );
      expect(codes(result)).toEqual(["destination-line-full"]);
    });

    it("skips the destination checks when the destination is the issuer", () => {
      const result = check(
        { asset: USD, destination: ISSUER },
        {
          sourceAccount: accounts.sourceAccount,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM }),
        },
      );
      expect(result.ok).toBe(true);
    });

    it("still checks source authorization when paying the issuer", () => {
      const result = check(
        { asset: USD, destination: ISSUER },
        {
          sourceAccount: accounts.sourceAccount,
          sourceTrustline: trustline(SOURCE, { balance: 50n * XLM, flags: 2 }),
        },
      );
      expect(codes(result)).toEqual(["source-not-authorized"]);
    });

    it("reports source and destination issues together, source first", () => {
      const result = check(
        { asset: USD },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 1n }),
        },
      );
      expect(codes(result)).toEqual([
        "source-underfunded",
        "destination-no-trustline",
      ]);
    });

    it("prints small amounts in the fix without exponential notation", () => {
      const result = check(
        { asset: USD, amount: "1" },
        {
          ...accounts,
          sourceTrustline: trustline(SOURCE, { balance: 5n }),
          destinationTrustline: trustline(DESTINATION),
        },
      );
      expect(result.issues[0].fix).toContain(`0.0000005 USD:${ISSUER}`);
    });
  });

  // stellar-core: a native self-payment succeeds without a balance check, and
  // a non-native one credits the line before it debits (PaymentOpFrame,
  // PathPaymentStrictReceiveOpFrame), so neither fails with UNDERFUNDED.
  describe("self-payment", () => {
    it("never reports underfunded for XLM", () => {
      const self = account(SOURCE, 5n * XLM);
      const result = check(
        { destination: SOURCE, amount: "1000" },
        { sourceAccount: self, destinationAccount: self },
      );
      expect(result).toEqual({ ok: true, issues: [] });
    });

    it("never reports underfunded for a non-native asset", () => {
      const line = trustline(SOURCE, { balance: 5n * XLM });
      const result = check(
        { asset: USD, destination: SOURCE, amount: "10" },
        {
          sourceAccount: account(SOURCE, 100n * XLM),
          destinationAccount: account(SOURCE, 100n * XLM),
          sourceTrustline: line,
          destinationTrustline: line,
        },
      );
      expect(result).toEqual({ ok: true, issues: [] });
    });

    it.each([
      ["XLM", Asset.native()],
      ["a non-native asset", USD],
    ])("reports a missing account once for %s", (_, asset) => {
      const result = check({ asset, destination: SOURCE }, {});
      expect(codes(result)).toEqual(["source-not-found"]);
    });

    // Core credits the line first, so the destination-side code wins.
    it("reports a missing trustline once, as the destination's", () => {
      const self = account(SOURCE, 100n * XLM);
      const result = check(
        { asset: USD, destination: SOURCE },
        { sourceAccount: self, destinationAccount: self },
      );
      expect(codes(result)).toEqual(["destination-no-trustline"]);
    });

    it.each([
      ["maintain liabilities only", 2],
      ["no flags", 0],
    ])(
      "reports an unauthorized trustline once, as the destination's (%s)",
      (_, flags) => {
        const self = account(SOURCE, 100n * XLM);
        const line = trustline(SOURCE, { balance: 5n * XLM, flags });
        const result = check(
          { asset: USD, destination: SOURCE },
          {
            sourceAccount: self,
            destinationAccount: self,
            sourceTrustline: line,
            destinationTrustline: line,
          },
        );
        expect(codes(result)).toEqual(["destination-not-authorized"]);
      },
    );

    it("still reports a full line for a non-native asset", () => {
      const line = trustline(SOURCE, { balance: 995n * XLM });
      const result = check(
        { asset: USD, destination: SOURCE, amount: "10" },
        {
          sourceAccount: account(SOURCE, 100n * XLM),
          destinationAccount: account(SOURCE, 100n * XLM),
          sourceTrustline: line,
          destinationTrustline: line,
        },
      );
      expect(codes(result)).toEqual(["destination-line-full"]);
    });
  });

  describe("memo", () => {
    const accounts = {
      sourceAccount: account(SOURCE, 100n * XLM),
      destinationAccount: account(DESTINATION, 0n),
    };

    it("reports a required memo when the transaction has none", () => {
      const result = check(
        {},
        { ...accounts, memoEntry: memoEntry(DESTINATION, "1") },
      );
      expect(codes(result)).toEqual(["memo-required"]);
    });

    it('ignores a data entry whose value is not "1"', () => {
      const result = check(
        {},
        { ...accounts, memoEntry: memoEntry(DESTINATION, "0") },
      );
      expect(result.ok).toBe(true);
    });

    it("skips the check when the transaction has a memo", () => {
      const result = check(
        { memo: Memo.id("42") },
        { ...accounts, memoEntry: memoEntry(DESTINATION, "1") },
      );
      expect(result.ok).toBe(true);
    });

    it("skips the check for a muxed destination", () => {
      const result = check(
        { destination: muxed(DESTINATION) },
        { ...accounts, memoEntry: memoEntry(DESTINATION, "1") },
      );
      expect(result.ok).toBe(true);
    });

    // SEP-29 and Horizon's checkMemoRequired have no self-payment exemption.
    it("reports a required memo on a self-payment", () => {
      const self = account(SOURCE, 100n * XLM);
      const result = check(
        { destination: SOURCE },
        {
          sourceAccount: self,
          destinationAccount: self,
          memoEntry: memoEntry(SOURCE, "1"),
        },
      );
      expect(codes(result)).toEqual(["memo-required"]);
    });
  });

  it("gives every issue a non-empty fix", () => {
    const result = check(
      { asset: USD },
      { memoEntry: memoEntry(DESTINATION, "1") },
    );
    expect(result.issues.length).toBeGreaterThan(0);
    for (const issue of result.issues) {
      expect(issue.fix.length).toBeGreaterThan(0);
    }
  });
});

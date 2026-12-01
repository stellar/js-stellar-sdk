import { describe, it, expect } from "vitest";
import * as StellarSdk from "../../../../src/index.js";

const {
  Account,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  rpc,
} = StellarSdk;

const networkPassphrase = Networks.TESTNET;

function classicTx() {
  return new TransactionBuilder(
    new Account(Keypair.random().publicKey(), "1"),
    {
      fee: BASE_FEE,
      networkPassphrase,
    },
  )
    .addOperation(
      Operation.payment({
        destination: Keypair.random().publicKey(),
        asset: Asset.native(),
        amount: "1",
      }),
    )
    .setTimeout(30)
    .build();
}

function sorobanTx() {
  return new TransactionBuilder(
    new Account(Keypair.random().publicKey(), "1"),
    {
      fee: BASE_FEE,
      networkPassphrase,
    },
  )
    .addOperation(Operation.extendFootprintTtl({ extendTo: 1000 }))
    .setSorobanData(new SorobanDataBuilder().setResourceFee(1000).build())
    .setTimeout(30)
    .build();
}

function feeBump(inner: StellarSdk.Transaction) {
  return TransactionBuilder.buildFeeBumpTransaction(
    Keypair.random(),
    "1000",
    inner,
    networkPassphrase,
  );
}

// Each percentile gets its own value, so a test can tell which one was read.
function distribution(base: number, overrides: Record<string, string> = {}) {
  return {
    max: String(base * 3),
    min: String(base),
    mode: String(base),
    p10: String(base + 10),
    p20: String(base + 20),
    p30: String(base + 30),
    p40: String(base + 40),
    p50: String(base + 50),
    p60: String(base + 60),
    p70: String(base + 70),
    p80: String(base + 80),
    p90: String(base + 90),
    p95: String(base + 95),
    p99: String(base + 99),
    transactionCount: "50",
    ledgerCount: 10,
    ...overrides,
  };
}

function stats(
  classic: Record<string, string> = {},
  soroban: Record<string, string> = {},
): StellarSdk.rpc.Api.GetFeeStatsResponse {
  return {
    inclusionFee: distribution(100, classic),
    sorobanInclusionFee: distribution(5000, soroban),
    latestLedger: 12345,
  };
}

describe("rpc.feeRateFromStats", () => {
  it("reads the classic lane for a classic transaction", () => {
    expect(
      rpc.feeRateFromStats(stats(), classicTx(), {
        percentile: "p90",
        maxRate: "1000",
      }),
    ).toEqual({
      rate: "190",
      lane: "classic",
      percentile: "p90",
      observed: "190",
      capped: false,
    });
  });

  it("reads the Soroban lane for a Soroban transaction", () => {
    expect(
      rpc.feeRateFromStats(stats(), sorobanTx(), {
        percentile: "p50",
        maxRate: "100000",
      }),
    ).toEqual({
      rate: "5050",
      lane: "soroban",
      percentile: "p50",
      observed: "5050",
      capped: false,
    });
  });

  it("reads the Soroban lane for a Soroban call before simulation", () => {
    // No sorobanData yet: the lane must come from the operation.
    const unprepared = new TransactionBuilder(
      new Account(Keypair.random().publicKey(), "1"),
      { fee: BASE_FEE, networkPassphrase },
    )
      .addOperation(
        new Contract(
          "CA3D5KRYM6CB7OWQ6TWYRR3Z4T7GNZLKERYNZGGA5SOAOPIFY6YQGAXE",
        ).call("increment"),
      )
      .setTimeout(30)
      .build();
    const rate = rpc.feeRateFromStats(stats(), unprepared, {
      percentile: "p90",
      maxRate: "100000",
    });
    expect(rate.lane).toBe("soroban");
    expect(rate.rate).toBe("5090");
  });

  it("takes the lane of a fee-bump's inner transaction", () => {
    const opts = { percentile: "p10", maxRate: "100000" } as const;
    expect(rpc.feeRateFromStats(stats(), feeBump(sorobanTx()), opts).lane).toBe(
      "soroban",
    );
    expect(rpc.feeRateFromStats(stats(), feeBump(classicTx()), opts).lane).toBe(
      "classic",
    );
  });

  it("caps the rate at maxRate and says so", () => {
    expect(
      rpc.feeRateFromStats(stats(), sorobanTx(), {
        percentile: "p99",
        maxRate: "2000",
      }),
    ).toEqual({
      rate: "2000",
      lane: "soroban",
      percentile: "p99",
      observed: "5099",
      capped: true,
    });
  });

  it("does not report a cap when the value equals maxRate", () => {
    const rate = rpc.feeRateFromStats(stats(), sorobanTx(), {
      percentile: "p99",
      maxRate: "5099",
    });
    expect(rate.rate).toBe("5099");
    expect(rate.capped).toBe(false);
  });

  it("raises a value below BASE_FEE to BASE_FEE", () => {
    expect(
      rpc.feeRateFromStats(stats({ p20: "0" }), classicTx(), {
        percentile: "p20",
        maxRate: "1000",
      }),
    ).toEqual({
      rate: "100",
      lane: "classic",
      percentile: "p20",
      observed: "0",
      capped: false,
    });
  });

  it("keeps values above 2^53 exact", () => {
    const huge = "18446744073709551615"; // uint64 max
    const rate = rpc.feeRateFromStats(stats({ p99: huge }), classicTx(), {
      percentile: "p99",
      maxRate: huge,
    });
    expect(rate.rate).toBe(huge);
    expect(rate.observed).toBe(huge);
    expect(rate.capped).toBe(false);
  });

  it("throws when maxRate is below BASE_FEE", () => {
    expect(() =>
      rpc.feeRateFromStats(stats(), classicTx(), {
        percentile: "p90",
        maxRate: "99",
      }),
    ).toThrow(TypeError);
  });

  it.each(["", "-5", "12.5", "1e3", " 100", "0x64"])(
    "throws for the malformed maxRate %j",
    (maxRate) => {
      expect(() =>
        rpc.feeRateFromStats(stats(), classicTx(), {
          percentile: "p90",
          maxRate,
        }),
      ).toThrow(TypeError);
    },
  );

  it.each(["", "-5", "12.5", "abc"])(
    "throws for the malformed stats value %j",
    (value) => {
      expect(() =>
        rpc.feeRateFromStats(stats({ p90: value }), classicTx(), {
          percentile: "p90",
          maxRate: "1000",
        }),
      ).toThrow(TypeError);
    },
  );

  // A stroop amount fits in 64 bits, so it never has more than 20 digits.
  it("throws for a stats value longer than 20 digits, without echoing it", () => {
    expect(() =>
      rpc.feeRateFromStats(stats({ p90: "9".repeat(21) }), classicTx(), {
        percentile: "p90",
        maxRate: "1000",
      }),
    ).toThrow(
      new TypeError(
        "the classic p90 fee must have at most 20 digits, got 21 characters",
      ),
    );
  });

  it("checks the length before the format", () => {
    expect(() =>
      rpc.feeRateFromStats(stats({ p90: "x".repeat(1_000_000) }), classicTx(), {
        percentile: "p90",
        maxRate: "1000",
      }),
    ).toThrow(
      new TypeError(
        "the classic p90 fee must have at most 20 digits, got 1000000 characters",
      ),
    );
  });

  it("throws for a maxRate longer than 20 digits", () => {
    expect(() =>
      rpc.feeRateFromStats(stats(), classicTx(), {
        percentile: "p90",
        maxRate: "1".repeat(21),
      }),
    ).toThrow(
      new TypeError("maxRate must have at most 20 digits, got 21 characters"),
    );
  });

  it("throws a TypeError for a null input", () => {
    const opts = { percentile: "p90", maxRate: "1000" } as const;
    expect(() =>
      // @ts-expect-error testing a JavaScript caller that passes null stats
      rpc.feeRateFromStats(null, classicTx(), opts),
    ).toThrow(new TypeError("expected a getFeeStats response, got: null"));
    expect(() =>
      // @ts-expect-error testing a JavaScript caller that passes a null transaction
      rpc.feeRateFromStats(stats(), null, opts),
    ).toThrow(
      new TypeError(
        "expected a 'Transaction' or 'FeeBumpTransaction', got: null",
      ),
    );
    expect(() =>
      // @ts-expect-error testing a JavaScript caller that passes null options
      rpc.feeRateFromStats(stats(), classicTx(), null),
    ).toThrow(
      new TypeError("expected { percentile, maxRate } options, got: null"),
    );
  });

  // "max" and "transactionCount" are keys of the distribution, but not
  // percentiles.
  it.each(["p100", "max", "transactionCount"])(
    "throws for the percentile %j",
    (percentile) => {
      expect(() =>
        rpc.feeRateFromStats(stats(), classicTx(), {
          // @ts-expect-error testing a JavaScript caller that passes a bad percentile
          percentile,
          maxRate: "1000",
        }),
      ).toThrow(new TypeError(`unknown fee percentile: ${percentile}`));
    },
  );

  it("throws for a percentile that is not a string", () => {
    expect(() =>
      rpc.feeRateFromStats(stats(), classicTx(), {
        // @ts-expect-error testing a JavaScript caller that passes an array
        percentile: ["p50"],
        maxRate: "1000",
      }),
    ).toThrow(new TypeError("unknown fee percentile: p50"));
  });
});

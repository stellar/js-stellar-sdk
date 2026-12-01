import { describe, it, beforeEach, afterEach, expect, vi } from "vitest";
import {
  base64ToUint8Array,
  uint8ArrayToBase64,
  uint8ArrayToString,
} from "uint8array-extras";
import * as StellarSdk from "../../src/index.js";
import type { TransactionBuilderOptions } from "../../src/base/transaction_builder.js";

const {
  WebAuth,
  Networks,
  Keypair,
  Account,
  Asset,
  TransactionBuilder,
  Operation,
  Memo,
  Transaction,
  BASE_FEE,
} = StellarSdk;

function newClientSigner(key: string, weight: number) {
  return { key, weight, type: "ed25519_public_key" };
}

// Built by hand because buildChallengeTx rejects this challenge.
function serverSourcedClientDomainChallenge(
  serverKP: StellarSdk.Keypair,
  ...clientSigners: StellarSdk.Keypair[]
): string {
  const serverAccount = new Account(serverKP.publicKey(), "-1");
  const transaction = new TransactionBuilder(serverAccount, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.manageData({
        source: Keypair.random().publicKey(),
        name: "testanchor.stellar.org auth",
        value: uint8ArrayToBase64(crypto.getRandomValues(new Uint8Array(48))),
      }),
    )
    .addOperation(
      Operation.manageData({
        source: serverKP.publicKey(),
        name: "client_domain",
        value: "testdomain",
      }),
    )
    .setTimeout(300)
    .build();

  transaction.sign(serverKP, ...clientSigners);
  return transaction.toEnvelope().toXdr("base64").toString();
}

describe("Utils", () => {
  let txBuilderOpts: TransactionBuilderOptions;

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    txBuilderOpts = {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("WebAuth.buildChallengeTx", () => {
    it("allows non-muxed accounts", () => {
      const keypair = Keypair.random();
      const muxedAddress =
        "MAAAAAAAAAAAAAB7BQ2L7E5NBWMXDUCMZSIPOBKRDSBYVLMXGSSKF6YNPIB7Y77ITLVL6";
      const challenge = WebAuth.buildChallengeTx(
        keypair,
        "MAAAAAAAAAAAAAB7BQ2L7E5NBWMXDUCMZSIPOBKRDSBYVLMXGSSKF6YNPIB7Y77ITLVL6",
        "testanchor.stellar.org",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );
      const transaction = new Transaction(challenge, Networks.TESTNET);
      expect(transaction.operations[0]).toBeDefined();
      expect(transaction.operations[0]!.source).toBe(muxedAddress);
    });

    it("allows ID memos", () => {
      const keypair = Keypair.random();
      const challenge = WebAuth.buildChallengeTx(
        keypair,
        Keypair.random().publicKey(),
        "testanchor.stellar.org",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        "8884404377665521220",
      );
      const transaction = new Transaction(challenge, Networks.TESTNET);
      expect(transaction.memo.value).toBe("8884404377665521220");
    });

    it("disallows non-ID memos", () => {
      const keypair = Keypair.random();
      expect(() => {
        WebAuth.buildChallengeTx(
          keypair,
          Keypair.random().publicKey(),
          "testanchor.stellar.org",
          300,
          Networks.TESTNET,
          "testanchor.stellar.org",
          "memo text",
        );
      }).toThrow();
    });

    it("disallows memos with muxed accounts", () => {
      const keypair = Keypair.random();
      const muxedAddress =
        "MAAAAAAAAAAAAAB7BQ2L7E5NBWMXDUCMZSIPOBKRDSBYVLMXGSSKF6YNPIB7Y77ITLVL6";
      expect(() => {
        WebAuth.buildChallengeTx(
          keypair,
          muxedAddress,
          "testanchor.stellar.org",
          300,
          Networks.TESTNET,
          "testanchor.stellar.org",
          "8884404377665521220",
        );
      }).toThrow("memo cannot be used if clientAccountID is a muxed account");
    });

    it("returns challenge which follows SEP0010 spec", () => {
      const keypair = Keypair.random();
      const clientSigningKeypair = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        keypair,
        "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CFNF",
        "testanchor.stellar.org",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        null,
        "testdomain",
        clientSigningKeypair.publicKey(),
      );

      const transaction = new Transaction(challenge, Networks.TESTNET);

      expect(transaction.sequence).toEqual("0");
      expect(transaction.source).toEqual(keypair.publicKey());
      expect(transaction.operations.length).toEqual(3);

      expect(transaction.timeBounds).toBeDefined();
      const { maxTime, minTime } = transaction.timeBounds!;

      expect(parseInt(maxTime) - parseInt(minTime)).toEqual(300);

      const [operation1, operation2, operation3] = transaction.operations;
      expect(operation1).toBeDefined();
      expect((operation1 as any).name).toEqual("testanchor.stellar.org auth");
      expect(operation1!.source).toEqual(
        "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CFNF",
      );
      expect(operation1!.type).toEqual("manageData");
      expect((operation1 as any).value.length).toEqual(64);
      expect(
        base64ToUint8Array(uint8ArrayToString((operation1 as any).value))
          .length,
      ).toEqual(48);

      expect((operation2 as any).name).toBe("web_auth_domain");
      expect(operation2!.source).toEqual(keypair.publicKey());
      expect(operation2!.type).toEqual("manageData");
      expect(uint8ArrayToString((operation2 as any).value)).toEqual(
        "testanchor.stellar.org",
      );

      expect((operation3 as any).name).toEqual("client_domain");
      expect(operation3!.source).toEqual(clientSigningKeypair.publicKey());
      expect(operation3!.type).toEqual("manageData");
      expect(uint8ArrayToString((operation3 as any).value)).toEqual(
        "testdomain",
      );
    });

    it("uses the passed-in timeout", () => {
      const keypair = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        keypair,
        "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CFNF",
        "testanchor.stellar.org",
        600,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      const transaction = new Transaction(challenge, Networks.TESTNET);

      expect(transaction.timeBounds).toBeDefined();
      const maxTime = parseInt(transaction.timeBounds!.maxTime);
      const minTime = parseInt(transaction.timeBounds!.minTime);

      expect(minTime).toEqual(0);
      expect(maxTime).toEqual(600);
      expect(maxTime - minTime).toEqual(600);
    });

    it("throws an error if a muxed account and memo is passed", () => {
      const keypair = Keypair.random();
      const muxedAddress =
        "MCQQMHTBRF2NPCEJWO2JMDT2HBQ2FGDCYREY2YIBSHLTXDG54Y3KTWX3R7NBER62VBELC";
      expect(() =>
        WebAuth.buildChallengeTx(
          keypair,
          muxedAddress,
          "testanchor.stellar.org",
          600,
          Networks.TESTNET,
          "testanchor.stellar.org",
          "10154623012567072189",
        ),
      ).toThrow("memo cannot be used if clientAccountID is a muxed account");
    });

    it("throws an error if clientSigningKey is not passed", () => {
      expect(() =>
        WebAuth.buildChallengeTx(
          Keypair.random(),
          Keypair.random().publicKey(),
          "testanchor.stellar.org",
          600,
          Networks.TESTNET,
          "testanchor.stellar.org",
          null,
          "testdomain",
          null,
        ),
      ).toThrow("clientSigningKey is required if clientDomain is provided");
    });

    it("throws an error if clientSigningKey is the server's public key", () => {
      const serverKP = Keypair.random();
      expect(() =>
        WebAuth.buildChallengeTx(
          serverKP,
          Keypair.random().publicKey(),
          "testanchor.stellar.org",
          600,
          Networks.TESTNET,
          "testanchor.stellar.org",
          null,
          "testdomain",
          serverKP.publicKey(),
        ),
      ).toThrow("clientSigningKey cannot be the server's public key");
    });
  });

  describe("WebAuth.readChallengeTx", () => {
    it("requires a envelopeTypeTxV0 or envelopeTypeTx", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      const innerTx = new TransactionBuilder(
        new Account(clientKP.publicKey(), "0"),
        {
          fee: "100",
          networkPassphrase: Networks.TESTNET,
          timebounds: {
            minTime: 0,
            maxTime: 0,
          },
        },
      )
        .addOperation(
          Operation.payment({
            destination: clientKP.publicKey(),
            asset: Asset.native(),
            amount: "10.000",
          }),
        )
        .build();

      const feeBump = TransactionBuilder.buildFeeBumpTransaction(
        serverKP,
        "300",
        innerTx,
        Networks.TESTNET,
      ).toXdr();

      expect(() =>
        WebAuth.readChallengeTx(
          feeBump,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(WebAuth.InvalidChallengeError);

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).not.toThrow(WebAuth.InvalidChallengeError);
      expect(() =>
        WebAuth.readChallengeTx(
          feeBump,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(WebAuth.InvalidChallengeError);
    });
    it("returns the transaction and the clientAccountID (client's pubKey) if the challenge was created successfully", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transaction,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "SDF",
        memo: null,
      });
    });

    it("returns the clientAccountID and memo if the challenge includes a memo", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientMemo = "7659725268483412096";

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        clientMemo,
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transaction,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "SDF",
        memo: clientMemo,
      });
    });

    it("returns the muxed clientAccountID if included in the challenge", () => {
      const serverKP = Keypair.random();
      const muxedAddress =
        "MCQQMHTBRF2NPCEJWO2JMDT2HBQ2FGDCYREY2YIBSHLTXDG54Y3KTWX3R7NBER62VBELC";

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        muxedAddress,
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transaction,
        clientAccountID: muxedAddress,
        matchedHomeDomain: "SDF",
        memo: null,
      });
    });

    it("throws an error if the transaction uses a muxed account and has a memo", () => {
      const serverKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const clientMuxedAddress =
        "MCQQMHTBRF2NPCEJWO2JMDT2HBQ2FGDCYREY2YIBSHLTXDG54Y3KTWX3R7NBER62VBELC";
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientMuxedAddress,
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addMemo(Memo.id("5842698851377328257"))
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(WebAuth.InvalidChallengeError);
    });

    it("throws an error if the server hasn't signed the transaction", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();

      const transaction = new TransactionBuilder(
        new Account(serverKP.publicKey(), "-1"),
        { fee: "100", networkPassphrase: Networks.TESTNET },
      )
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "SDF-test auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF-test",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          `Transaction not signed by server: '${serverKP.publicKey()}'`,
        ),
      );
    });

    it("throws an error if transaction sequenceNumber is different to zero", () => {
      const keypair = Keypair.random();

      const account = new Account(keypair.publicKey(), "100");
      const transaction = new TransactionBuilder(account, txBuilderOpts)
        .setTimeout(30)
        .build();

      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction sequence number should be zero",
        ),
      );
    });

    it("throws an error if transaction source account is different to server account id", () => {
      const keypair = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        keypair,
        "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CFNF",
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      const serverAccountId = Keypair.random().publicKey();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverAccountId,
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction source account is not equal to the server's account",
        ),
      );
    });

    it("throws an error if transaction doesn't contain any operation", () => {
      const keypair = Keypair.random();
      const account = new Account(keypair.publicKey(), "-1");
      const transaction = new TransactionBuilder(account, txBuilderOpts)
        .setTimeout(30)
        .build();

      transaction.sign(keypair);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction should contain at least one operation",
        ),
      );
    });

    it("throws an error if operation does not contain the source account", () => {
      const keypair = Keypair.random();
      const account = new Account(keypair.publicKey(), "-1");
      const transaction = new TransactionBuilder(account, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            name: "SDF auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(keypair);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's operation should contain a source account",
        ),
      );
    });

    it("throws an error if operation is not manage data", () => {
      const keypair = Keypair.random();
      const account = new Account(keypair.publicKey(), "-1");
      const transaction = new TransactionBuilder(account, txBuilderOpts)
        .addOperation(
          Operation.accountMerge({
            destination: keypair.publicKey(),
            source: keypair.publicKey(),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(keypair);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's operation type should be 'manageData'",
        ),
      );
    });

    it("throws an error if transaction.timeBounds.maxTime is infinite", () => {
      const serverKeypair = Keypair.random();
      const clientKeypair = Keypair.random();

      const anchorName = "SDF";
      const networkPassphrase = Networks.TESTNET;

      const account = new Account(serverKeypair.publicKey(), "-1");
      const now = Math.floor(Date.now() / 1000);

      const value = uint8ArrayToBase64(
        crypto.getRandomValues(new Uint8Array(48)),
      );

      let transaction = new TransactionBuilder(account, {
        fee: BASE_FEE,
        networkPassphrase,
        timebounds: {
          minTime: now,
          maxTime: "0",
        },
      })
        .addOperation(
          Operation.manageData({
            name: `${anchorName} auth`,
            value,
            source: clientKeypair.publicKey(),
          }),
        )
        .build();

      transaction.sign(serverKeypair);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKeypair);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.readChallengeTx(
          signedChallenge,
          serverKeypair.publicKey(),
          Networks.TESTNET,
          anchorName,
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction requires non-infinite timebounds",
        ),
      );
    });

    it("throws an error if operation value is not a 64 bytes base64 string", () => {
      const keypair = Keypair.random();
      const account = new Account(keypair.publicKey(), "-1");
      const transaction = new TransactionBuilder(account, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            name: "SDF auth",
            value: crypto.getRandomValues(new Uint8Array(64)),
            source: "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CFNF",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(keypair);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's operation value should be a 64 bytes base64 random string",
        ),
      );
    });

    it("throws an error if transaction does not contain valid timeBounds", () => {
      const keypair = Keypair.random();
      const clientKeypair = Keypair.random();

      const challenge = WebAuth.buildChallengeTx(
        keypair,
        clientKeypair.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      // Note that this is greater than the grace period of 5 minutes (600 seconds)
      vi.advanceTimersByTime(1000 * 1000);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKeypair);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.readChallengeTx(
          signedChallenge,
          keypair.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError("The transaction has expired"),
      );
    });

    it("does NOT throw errors when the user is slightly out of minTime", () => {
      vi.advanceTimersByTime(1626888681 * 1000);

      // this challenge from Stablex's testnet env, collected 2021-07-21T17:31:21.530Z,
      // is erroring, and we want to know if it's a bug on our side or in the sdk
      const signedChallenge =
        "AAAAAgAAAADZJunw2QO9LzjqagEjh/mpWG8Us5nOb+gc6wOex8G+IwAAAGQAAAAAAAAAAAAAAAEAAAAAYPhZ6gAAAXrKHz2UAAAAAAAAAAEAAAABAAAAAJyknd/qYHdzX6iV3TkHlh/usJUr5/U8cRsfVNqaruBAAAAACgAAAB50ZXN0bmV0LXNlcC5zdGFibGV4LmNsb3VkIGF1dGgAAAAAAAEAAABAaEs3QUZieUFCZzBEekx0WnpTVXJkcEhWOXdkdExXUkwxUHFFOW5QRVIrZVlaZzQvdDJlc3drclpBc0ZnTnp5UQAAAAAAAAABx8G+IwAAAEA8I5qQ+/HHXoHrULlg1ODTiCEQ92GQrVBFaB40OKxJhTf1c597AuKLHhJ3c4TNdSp1rjLGbk7qUuhjauxUuH0N";

      expect(() =>
        WebAuth.readChallengeTx(
          signedChallenge,
          "GDMSN2PQ3EB32LZY5JVACI4H7GUVQ3YUWOM4437IDTVQHHWHYG7CGA5Z",
          Networks.TESTNET,
          "testnet-sep.stablex.cloud",
          "staging-transfer-server.zetl.network",
        ),
      ).not.toThrow();
    });

    it("home domain string matches transaction's operation key name", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "testanchor.stellar.org",
        memo: null,
      });
    });

    it("home domain in array matches transaction's operation key name", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          ["SDF", "Test", "testanchor.stellar.org", "SDF-test"],
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "testanchor.stellar.org",
        memo: null,
      });
    });

    it("throws an error if home domain string does not match transaction's operation key name", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "does.not.match auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Invalid homeDomains: the transaction's operation key name does not match the expected home domain",
        ),
      );
    });

    it("throws an error if home domain array does not have a match to transaction's operation key name", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "does.not.match auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          ["SDF", "Test", "testanchor.stellar.org", "SDF-test"],
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Invalid homeDomains: the transaction's operation key name does not match the expected home domain",
        ),
      );
    });

    it("allows transaction to contain subsequent manage data ops with server account as source account", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "SDF auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: serverKP.publicKey(),
            name: "a key",
            value: "a value",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "SDF",
        memo: null,
      });
    });

    it("throws an error if the transaction contain subsequent manage data ops without the server account as the source account", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "SDF auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "a key",
            value: "a value",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction has operations that are unrecognized",
        ),
      );
    });

    it("throws an error if the transaction contain subsequent ops that are not manage data ops", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "SDF auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.bumpSequence({
            source: clientKP.publicKey(),
            bumpTo: "0",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction has operations that are not of type 'manageData'",
        ),
      );
    });

    it("throws an error if the provided webAuthDomain does not match the 'web_auth_domain' operation's value", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: serverKP.publicKey(),
            name: "web_auth_domain",
            value: "unexpected_web_auth_domain",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "'web_auth_domain' operation value does not match testanchor.stellar.org",
        ),
      );
    });

    it("throws an error if the 'web_auth_domain' operation's source account is not the server's public key", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "web_auth_domain",
            value: "testanchor.stellar.org",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction has operations that are unrecognized",
        ),
      );
    });

    it("allows transaction to omit the 'web_auth_domain' operation", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "testanchor.stellar.org",
        memo: null,
      });
    });

    it("matches the 'web_auth_domain' operation value with webAuthDomain", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: serverKP.publicKey(),
            name: "web_auth_domain",
            value: "auth.stellar.org",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "auth.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "testanchor.stellar.org",
        memo: null,
      });
    });

    it("allows subsequent manageData operations to have undefined values", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: serverKP.publicKey(),
            name: "nonWebAuthDomainKey",
            value: null,
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const transactionRoundTripped = new Transaction(
        challenge,
        Networks.TESTNET,
      );

      expect(
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "auth.stellar.org",
        ),
      ).toEqual({
        tx: transactionRoundTripped,
        clientAccountID: clientKP.publicKey(),
        matchedHomeDomain: "testanchor.stellar.org",
        memo: null,
      });
    });

    it("validates a challenge containing a 'client_domain' manageData operation", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");
      const clientSigningKeypair = Keypair.random();

      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientSigningKeypair.publicKey(),
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      WebAuth.readChallengeTx(
        challenge,
        serverKP.publicKey(),
        Networks.TESTNET,
        "testanchor.stellar.org",
        "testanchor.stellar.org",
      );
    });

    it("throws an error if the 'client_domain' operation's source is the server account", () => {
      const serverKP = Keypair.random();
      expect(() =>
        WebAuth.readChallengeTx(
          serverSourcedClientDomainChallenge(serverKP),
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation source account should not be the server account",
        ),
      );
    });

    it("throws an error if a 'client_domain' operation has no source account", () => {
      const serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const serverAccount = new Account(serverKP.publicKey(), "-1");

      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.readChallengeTx(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation should contain a source account",
        ),
      );
    });
  });

  describe("WebAuth.verifyChallengeTxThreshold", () => {
    let serverKP: any;
    let clientKP1: any;
    let clientKP2: any;
    let clientKP3: any;
    let txAccount: any;
    let operation: any;

    beforeEach(() => {
      serverKP = Keypair.random();
      clientKP1 = Keypair.random();
      clientKP2 = Keypair.random();
      clientKP3 = Keypair.random();

      txAccount = new Account(serverKP.publicKey(), "-1");

      operation = Operation.manageData({
        source: clientKP1.publicKey(),
        name: "SDF-test auth",
        value: uint8ArrayToBase64(crypto.getRandomValues(new Uint8Array(48))),
      });

      txBuilderOpts = {
        fee: "100",
        networkPassphrase: Networks.TESTNET,
      };
    });

    afterEach(() => {
      serverKP = null;
      clientKP1 = null;
      clientKP2 = null;
      txAccount = null;
      operation = null;
    });

    it("throws an error if the server hasn't signed the transaction", () => {
      const transaction = new TransactionBuilder(txAccount, txBuilderOpts)
        .addOperation(operation)
        .setTimeout(30)
        .build();

      const threshold = 1;
      const signerSummary = [newClientSigner(clientKP1.publicKey(), 1)];

      transaction.sign(clientKP1);

      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF-test",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          `Transaction not signed by server: '${serverKP.publicKey()}'`,
        ),
      );
    });

    it("throws an error if a client_domain operation has no source account", () => {
      const transaction = new TransactionBuilder(txAccount, txBuilderOpts)
        .addOperation(operation)
        .addOperation(
          Operation.manageData({
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .setTimeout(30)
        .build();

      const threshold = 1;
      const signerSummary = [newClientSigner(clientKP1.publicKey(), 1)];

      transaction.sign(serverKP);
      transaction.sign(clientKP1);

      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF-test",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation should contain a source account",
        ),
      );
    });

    it("successfully validates server and client key meeting threshold", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 1;
      const signerSummary = [newClientSigner(clientKP1.publicKey(), 1)];

      expect(
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP1.publicKey()]);
    });

    it("successfully validates server and multiple client keys, meeting threshold", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 3;
      const signerSummary = [
        newClientSigner(clientKP1.publicKey(), 1),
        newClientSigner(clientKP2.publicKey(), 2),
      ];

      expect(
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP1.publicKey(), clientKP2.publicKey()]);
    });

    it("successfully validates server and multiple client keys, meeting threshold with more keys than needed", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 3;
      const signerSummary = [
        newClientSigner(clientKP1.publicKey(), 1),
        newClientSigner(clientKP2.publicKey(), 2),
        newClientSigner(clientKP3.publicKey(), 2),
      ];

      expect(
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP1.publicKey(), clientKP2.publicKey()]);
    });

    it("successfully validates server and multiple client keys, meeting threshold with more keys than needed but ignoring PreauthTxHash and XHash", () => {
      const preauthTxHash =
        "TAQCSRX2RIDJNHFIFHWD63X7D7D6TRT5Y2S6E3TEMXTG5W3OECHZ2OG4";
      const xHash = "XDRPF6NZRR7EEVO7ESIWUDXHAOMM2QSKIQQBJK6I2FB7YKDZES5UCLWD";
      const unknownSignerType =
        "?ARPF6NZRR7EEVO7ESIWUDXHAOMM2QSKIQQBJK6I2FB7YKDZES5UCLWD";

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 3;
      const signerSummary = [
        newClientSigner(clientKP1.publicKey(), 1),
        newClientSigner(clientKP2.publicKey(), 2),
        newClientSigner(clientKP3.publicKey(), 2),
        newClientSigner(preauthTxHash, 10),
        newClientSigner(xHash, 10),
        newClientSigner(unknownSignerType, 10),
      ];

      expect(
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP1.publicKey(), clientKP2.publicKey()]);
    });

    it("throws an error if multiple client keys were not enough to meet the threshold", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 10;
      const signerSummary = [
        newClientSigner(clientKP1.publicKey(), 1),
        newClientSigner(clientKP2.publicKey(), 2),
        newClientSigner(clientKP3.publicKey(), 2),
      ];

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          `signers with weight 3 do not meet threshold ${threshold}`,
        ),
      );
    });

    it("throws an error if an unrecognized (not from the signerSummary) key has signed the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2, clientKP3);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 10;
      const signerSummary = [
        newClientSigner(clientKP1.publicKey(), 1),
        newClientSigner(clientKP2.publicKey(), 2),
      ];

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          signerSummary,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Transaction has unrecognized signatures",
        ),
      );
    });

    it("throws an error if the signerSummary is empty", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2, clientKP3);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const threshold = 10;

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          threshold,
          [],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "No verifiable client signers provided, at least one G... address must be provided",
        ),
      );
    });

    it("throws an error if the only signer has zero weight", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          0,
          [newClientSigner(clientKP1.publicKey(), 0)],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "No verifiable client signers provided, at least one G... address must be provided",
        ),
      );
    });

    it("throws an error if a zero weight signer signs next to a live signer", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          0,
          [
            newClientSigner(clientKP1.publicKey(), 0),
            newClientSigner(clientKP2.publicKey(), 1),
          ],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("ignores a zero weight signer that did not sign", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxThreshold(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          0,
          [
            newClientSigner(clientKP1.publicKey(), 0),
            newClientSigner(clientKP2.publicKey(), 1),
          ],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP2.publicKey()]);
    });

    it("throws an error if the 'client_domain' operation's source is the server account", () => {
      const challenge = serverSourcedClientDomainChallenge(
        serverKP,
        clientKP1,
        clientKP2,
      );

      expect(() =>
        WebAuth.verifyChallengeTxThreshold(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          1,
          [
            newClientSigner(clientKP1.publicKey(), 1),
            newClientSigner(clientKP2.publicKey(), 1),
          ],
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation source account should not be the server account",
        ),
      );
    });
  });

  describe("WebAuth.verifyChallengeTxSigners", () => {
    let serverKP: any;
    let clientKP1: any;
    let clientKP2: any;
    let txAccount: any;
    let operation: any;

    beforeEach(() => {
      serverKP = Keypair.random();
      clientKP1 = Keypair.random();
      clientKP2 = Keypair.random();

      txAccount = new Account(serverKP.publicKey(), "-1");

      operation = Operation.manageData({
        source: clientKP1.publicKey(),
        name: "SDF-test auth",
        value: uint8ArrayToBase64(crypto.getRandomValues(new Uint8Array(48))),
      });

      txBuilderOpts = {
        fee: "100",
        networkPassphrase: Networks.TESTNET,
      };
    });

    afterEach(() => {
      serverKP = null;
      clientKP1 = null;
      clientKP2 = null;
      txAccount = null;
      operation = null;
    });

    it("successfully validates server and client master key signatures in the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP1.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP1.publicKey()]);
    });

    it("throws an error if the server hasn't signed the transaction", () => {
      const transaction = new TransactionBuilder(txAccount, txBuilderOpts)
        .addOperation(operation)
        .setTimeout(30)
        .build();

      transaction.sign(Keypair.random()); // Signing with another key pair instead of the server's

      const invalidsServerSignedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          invalidsServerSignedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP1.publicKey()],
          "SDF-test",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          `Transaction not signed by server: '${serverKP.publicKey()}'`,
        ),
      );
    });

    it("throws an error if the list of signers is empty", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "No verifiable client signers provided, at least one G... address must be provided",
        ),
      );
    });

    it("throws an error if none of the given signers have signed the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(Keypair.random(), Keypair.random());
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP1.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("successfully validates server and multiple client signers in the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      const clientSigners = [clientKP1, clientKP2];
      transaction.sign(...clientSigners);
      const clientSignersPubKey = clientSigners.map((kp) => kp.publicKey());

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          clientSignersPubKey,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual(clientSignersPubKey);
    });

    it("successfully validates server and multiple client signers, in reverse order", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      const clientSigners = [clientKP1, clientKP2];
      transaction.sign(...clientSigners.reverse());
      const clientSignersPubKey = clientSigners.map((kp) => kp.publicKey());

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          clientSignersPubKey,
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual(expect.arrayContaining(clientSignersPubKey));
    });

    it("successfully validates server and non-masterkey client signer", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP2.publicKey()]);
    });

    it("successfully validates server and non-master key client signer, ignoring extra signer", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey(), Keypair.random().publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP2.publicKey()]);
    });

    it("throws an error if no client but instead the server has signed the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(serverKP);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey(), serverKP.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("successfully validates server and non-masterkey client signer, ignoring duplicated client signers", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey(), clientKP2.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP2.publicKey()]);
    });

    it("successfully validates server and non-masterkey client signer, ignoring preauthTxHash and xHash", () => {
      const preauthTxHash =
        "TAQCSRX2RIDJNHFIFHWD63X7D7D6TRT5Y2S6E3TEMXTG5W3OECHZ2OG4";
      const xHash = "XDRPF6NZRR7EEVO7ESIWUDXHAOMM2QSKIQQBJK6I2FB7YKDZES5UCLWD";
      const unknownSignerType =
        "?ARPF6NZRR7EEVO7ESIWUDXHAOMM2QSKIQQBJK6I2FB7YKDZES5UCLWD";

      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey(), preauthTxHash, xHash, unknownSignerType],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toEqual([clientKP2.publicKey()]);
    });

    it("throws an error if duplicated signers have been provided and they haven't actually signed the transaction", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey(), clientKP2.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("throws an error if the same KP has signed the transaction more than once", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2, clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Transaction has unrecognized signatures",
        ),
      );
    });

    it("throws an error if the client attempts to verify the transaction with a Seed instead of the Public Key", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP2, clientKP2);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP2.secret()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "No verifiable client signers provided, at least one G... address must be provided",
        ),
      );
    });

    it("throws an error if no client has signed the transaction", () => {
      const transaction = new TransactionBuilder(txAccount, txBuilderOpts)
        .addOperation(operation)
        .setTimeout(30)
        .build();

      transaction.sign(serverKP);
      const challenge = transaction.toEnvelope().toXdr("base64").toString();

      const clientSigners = [clientKP1.publicKey(), clientKP2.publicKey()];

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          clientSigners,
          "SDF-test",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("throws an error if no public keys were provided to verify signatires", () => {
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "No verifiable client signers provided, at least one G... address must be provided",
        ),
      );
    });

    it("validates challenges containing client domain signers", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientSigningKey = Keypair.random();
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        null,
        "testdomain",
        clientSigningKey.publicKey(),
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      transaction.sign(clientKP);
      transaction.sign(clientSigningKey);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const signersFound = WebAuth.verifyChallengeTxSigners(
        signedChallenge,
        serverKP.publicKey(),
        Networks.TESTNET,
        [clientKP.publicKey()],
        "SDF",
        "testanchor.stellar.org",
      );

      expect(signersFound.indexOf(clientSigningKey.publicKey())).toEqual(-1);
    });

    it("throws an error if challenge is signed only by server and client_domain key but no client signer", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientSigningKey = Keypair.random();
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        null,
        "testdomain",
        clientSigningKey.publicKey(),
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      // Only sign with clientSigningKey, NOT clientKP (no actual client signer)
      transaction.sign(clientSigningKey);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "None of the given signers match the transaction signatures",
        ),
      );
    });

    it("throws an error if a challenge with a client_domain operation doesn't have a matching signature", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientSigningKeypair = Keypair.random();
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP.publicKey(),
        "SDF",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        null,
        "testdomain",
        clientSigningKeypair.publicKey(),
      );

      vi.advanceTimersByTime(200);

      const transaction = new Transaction(challenge, Networks.TESTNET);

      transaction.sign(clientKP);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP.publicKey()],
          "SDF",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Transaction not signed by the source account of the 'client_domain' ManageData operation",
        ),
      );
    });

    it("throws an error if a challenge has multiple client_domain operations", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientSigningKeypair = Keypair.random();

      const serverAccount = new Account(serverKP.publicKey(), "-1");

      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientSigningKeypair.publicKey(),
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientSigningKeypair.publicKey(),
            name: "client_domain",
            value: "testdomain2",
          }),
        )
        .setTimeout(30)
        .build();

      vi.advanceTimersByTime(200);

      transaction.sign(serverKP);
      transaction.sign(clientKP);
      transaction.sign(clientSigningKeypair);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP.publicKey()],
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Found more than one client_domain operation",
        ),
      );
    });

    it("throws an error if the 'client_domain' operation's source is the server account", () => {
      const challenge = serverSourcedClientDomainChallenge(
        serverKP,
        clientKP1,
        clientKP2,
      );

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          challenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP1.publicKey(), clientKP2.publicKey()],
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation source account should not be the server account",
        ),
      );
    });

    it("returns every client signer of a challenge with a client_domain operation", () => {
      const clientSigningKP = Keypair.random();
      const challenge = WebAuth.buildChallengeTx(
        serverKP,
        clientKP1.publicKey(),
        "testanchor.stellar.org",
        300,
        Networks.TESTNET,
        "testanchor.stellar.org",
        null,
        "testdomain",
        clientSigningKP.publicKey(),
      );

      const transaction = new Transaction(challenge, Networks.TESTNET);
      transaction.sign(clientKP1, clientKP2, clientSigningKP);
      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      const signersFound = WebAuth.verifyChallengeTxSigners(
        signedChallenge,
        serverKP.publicKey(),
        Networks.TESTNET,
        [clientKP1.publicKey(), clientKP2.publicKey()],
        "testanchor.stellar.org",
        "testanchor.stellar.org",
      );

      expect(signersFound).toEqual([
        clientKP1.publicKey(),
        clientKP2.publicKey(),
      ]);
    });

    it("throws an error if a client_domain operation has no source account", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();

      const serverAccount = new Account(serverKP.publicKey(), "-1");

      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            source: serverKP.publicKey(),
            name: "web_auth_domain",
            value: "testanchor.stellar.org",
          }),
        )
        .addOperation(
          Operation.manageData({
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .setTimeout(30)
        .build();

      vi.advanceTimersByTime(200);

      transaction.sign(serverKP);
      transaction.sign(clientKP);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP.publicKey()],
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation should contain a source account",
        ),
      );
    });

    it("throws an error if a client_domain operation with no source account precedes one with a source account", () => {
      serverKP = Keypair.random();
      const clientKP = Keypair.random();
      const clientSigningKeypair = Keypair.random();

      const serverAccount = new Account(serverKP.publicKey(), "-1");

      const transaction = new TransactionBuilder(serverAccount, txBuilderOpts)
        .addOperation(
          Operation.manageData({
            source: clientKP.publicKey(),
            name: "testanchor.stellar.org auth",
            value: uint8ArrayToBase64(
              crypto.getRandomValues(new Uint8Array(48)),
            ),
          }),
        )
        .addOperation(
          Operation.manageData({
            name: "client_domain",
            value: "testdomain",
          }),
        )
        .addOperation(
          Operation.manageData({
            source: clientSigningKeypair.publicKey(),
            name: "client_domain",
            value: "testdomain2",
          }),
        )
        .setTimeout(30)
        .build();

      vi.advanceTimersByTime(200);

      transaction.sign(serverKP);
      transaction.sign(clientKP);
      transaction.sign(clientSigningKeypair);

      const signedChallenge = transaction
        .toEnvelope()
        .toXdr("base64")
        .toString();

      expect(() =>
        WebAuth.verifyChallengeTxSigners(
          signedChallenge,
          serverKP.publicKey(),
          Networks.TESTNET,
          [clientKP.publicKey()],
          "testanchor.stellar.org",
          "testanchor.stellar.org",
        ),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "The transaction's 'client_domain' operation should contain a source account",
        ),
      );
    });
  });

  describe("WebAuth.verifyTxSignedBy", () => {
    let keypair: any;
    let account: any;
    let transaction: any;

    beforeEach(() => {
      keypair = Keypair.random();
      account = new Account(keypair.publicKey(), "-1");
      transaction = new TransactionBuilder(account, txBuilderOpts)
        .setTimeout(30)
        .build();
    });

    afterEach(() => {
      keypair = null;
      account = null;
      transaction = null;
    });

    it("returns true if the transaction was signed by the given account", () => {
      transaction.sign(keypair);

      expect(
        WebAuth.verifyTxSignedBy(transaction, keypair.publicKey()),
      ).toEqual(true);
    });

    it("returns false if the transaction was not signed by the given account", () => {
      transaction.sign(keypair);

      const differentKeypair = Keypair.random();

      expect(
        WebAuth.verifyTxSignedBy(transaction, differentKeypair.publicKey()),
      ).toEqual(false);
    });

    it("works with an unsigned transaction", () => {
      expect(
        WebAuth.verifyTxSignedBy(transaction, keypair.publicKey()),
      ).toEqual(false);
    });
  });

  describe("WebAuth.gatherTxSigners", () => {
    let keypair1: any;
    let keypair2: any;
    let account: any;
    let transaction: any;

    beforeEach(() => {
      keypair1 = Keypair.random();
      keypair2 = Keypair.random();
      account = new Account(keypair1.publicKey(), "-1");
      transaction = new TransactionBuilder(account, txBuilderOpts)
        .setTimeout(30)
        .build();
    });

    afterEach(() => {
      keypair1 = null;
      keypair2 = null;
      account = null;
      transaction = null;
    });

    it("returns a list with the signatures used in the transaction", () => {
      transaction.sign(keypair1, keypair2);

      const expectedSignatures = [keypair1.publicKey(), keypair2.publicKey()];
      expect(WebAuth.gatherTxSigners(transaction, expectedSignatures)).toEqual(
        expectedSignatures,
      );
    });

    it("returns a list with the signatures used in the transaction, removing duplicates", () => {
      transaction.sign(
        keypair1,
        keypair1,
        keypair1,
        keypair2,
        keypair2,
        keypair2,
      );

      const expectedSignatures = [keypair1.publicKey(), keypair2.publicKey()];
      expect(
        WebAuth.gatherTxSigners(transaction, [
          keypair1.publicKey(),
          keypair2.publicKey(),
        ]),
      ).toEqual(expectedSignatures);
    });

    it("returns an empty list if the transaction was not signed by the given accounts", () => {
      transaction.sign(keypair1, keypair2);

      const wrongSignatures = [
        Keypair.random().publicKey(),
        Keypair.random().publicKey(),
        Keypair.random().publicKey(),
      ];

      expect(WebAuth.gatherTxSigners(transaction, wrongSignatures)).toEqual([]);
    });

    it("calling gatherTxSigners with an unsigned transaction will return an empty list", () => {
      expect(
        WebAuth.gatherTxSigners(transaction, [
          keypair1.publicKey(),
          keypair2.publicKey(),
        ]),
      ).toEqual([]);
    });

    it("Raises an error in case one of the given signers is not a valid G signer", () => {
      transaction.sign(keypair1, keypair2);
      const preauthTxHash =
        "TAQCSRX2RIDJNHFIFHWD63X7D7D6TRT5Y2S6E3TEMXTG5W3OECHZ2OG4";
      expect(() =>
        WebAuth.gatherTxSigners(transaction, [
          preauthTxHash,
          keypair1.publicKey(),
        ]),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Signer is not a valid address: invalid version byte. expected 48, got 152",
        ),
      );
    });

    it("Raises an error in case one of the given signers is an invalid G signer", () => {
      transaction.sign(keypair1, keypair2);
      const invalidGHash =
        "GBDIT5GUJ7R5BXO3GJHFXJ6AZ5UQK6MNOIDMPQUSMXLIHTUNR2Q5CAAA";
      expect(() =>
        WebAuth.gatherTxSigners(transaction, [
          invalidGHash,
          keypair1.publicKey(),
        ]),
      ).toThrow(
        new WebAuth.InvalidChallengeError(
          "Signer is not a valid address: invalid checksum",
        ),
      );
    });
  });
});

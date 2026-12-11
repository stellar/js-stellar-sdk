/**
 * The code blocks for docs/guides/08-sponsored-reserves.md. The guide contains
 * only `<!-- snippet: sponsored-reserves.ts#name -->` markers; the docs build
 * replaces each marker with the matching `#region` below (see
 * config/snippets.ts), and test/guides/snippets.test.ts executes this file
 * top to bottom.
 *
 * Each step builds on the state of the step before it, and the hidden
 * assertions check the reserve counters after each one. The silent mistake
 * runs last, with its own sponsor, so it does not change the earlier counts.
 */
// #region setup
import {
  Asset,
  Keypair,
  Networks,
  Operation,
  Transaction,
  TransactionBuilder,
  minimumBalance,
  rpc,
} from "@stellar/stellar-sdk";

const server = new rpc.Server("https://soroban-testnet.stellar.org");
// #endregion setup

const sponsor = Keypair.random();
const newSponsor = Keypair.random();
const issuer = Keypair.random();
await Promise.all(
  [sponsor, newSponsor, issuer].map((kp) => server.fundAddress(kp.publicKey())),
);

// #region setup
const usdc = new Asset("USDC", issuer.publicKey());

// Bid what recent transactions paid, capped at what you're willing to spend.
const { inclusionFee } = await server.getFeeStats();
const MAX_FEE = 100_000; // stroops per operation (0.01 XLM): pick your own cap
const fee = String(Math.min(Number(inclusionFee.p90), MAX_FEE));

async function newTransaction(sourceId: string): Promise<TransactionBuilder> {
  const account = await server.getAccount(sourceId);
  return new TransactionBuilder(account, {
    fee,
    networkPassphrase: Networks.TESTNET,
  });
}

async function submit(tx: Transaction): Promise<void> {
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") {
    throw new Error(`sendTransaction returned ${sent.status}`);
  }
  const result = await server.pollTransaction(sent.hash);
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`transaction ${sent.hash} ended as ${result.status}`);
  }
}
// #endregion setup

// #region counters
async function reserveCounters(accountId: string) {
  const { ext } = await server.getAccountEntry(accountId);
  if (ext.type === "v1" && ext.v1.ext.type === "v2") {
    const { numSponsoring, numSponsored } = ext.v1.ext.v2;
    return { numSponsoring, numSponsored };
  }
  return { numSponsoring: 0, numSponsored: 0 };
}
// #endregion counters

async function expectCounters(
  name: string,
  accountId: string,
  numSponsoring: number,
  numSponsored: number,
): Promise<void> {
  const actual = await reserveCounters(accountId);
  if (
    actual.numSponsoring !== numSponsoring ||
    actual.numSponsored !== numSponsored
  ) {
    throw new Error(
      `${name}: expected ${numSponsoring}/${numSponsored}, got ` +
        `${actual.numSponsoring}/${actual.numSponsored}`,
    );
  }
}

async function hasTrustline(accountId: string): Promise<boolean> {
  try {
    await server.getAssetBalance(accountId, usdc);
    return true;
  } catch {
    return false;
  }
}

// #region sandwich
const user = Keypair.random(); // the new user's keypair, with no XLM

const sandwich = (await newTransaction(sponsor.publicKey()))
  // The sponsor (the transaction source) starts to pay for the user.
  .addOperation(
    Operation.beginSponsoringFutureReserves({ sponsoredId: user.publicKey() }),
  )
  .addOperation(
    Operation.createAccount({
      destination: user.publicKey(),
      startingBalance: "0",
    }),
  )
  // The trustline belongs to the user, so the user is the source.
  .addOperation(
    Operation.changeTrust({ asset: usdc, source: user.publicKey() }),
  )
  // The user accepts the sponsorship and closes it.
  .addOperation(
    Operation.endSponsoringFutureReserves({ source: user.publicKey() }),
  )
  .setTimeout(30)
  .build();

sandwich.sign(sponsor, user);
await submit(sandwich);
// #endregion sandwich

// #region counters
await reserveCounters(sponsor.publicKey()); // { numSponsoring: 3, numSponsored: 0 }
await reserveCounters(user.publicKey()); // { numSponsoring: 0, numSponsored: 3 }
// #endregion counters

// #region minimum-balance
const { headerXdr } = await server.getLatestLedger();
const { baseReserve } = headerXdr; // stroops
const userMinimum = minimumBalance(
  await server.getAccountEntry(user.publicKey()),
  baseReserve,
); // 0n
// #endregion minimum-balance

if (userMinimum !== 0n) {
  throw new Error(`user minimum balance is ${userMinimum}, expected 0`);
}
await expectCounters("sponsor after sandwich", sponsor.publicKey(), 3, 0);
await expectCounters("user after sandwich", user.publicKey(), 0, 3);
if (!(await hasTrustline(user.publicKey()))) {
  throw new Error("the user has no USDC trustline after the sandwich");
}

// #region multi-pair
const alice = Keypair.random();
const bob = Keypair.random();

const multiPair = (await newTransaction(sponsor.publicKey()))
  .addOperation(
    Operation.beginSponsoringFutureReserves({ sponsoredId: alice.publicKey() }),
  )
  .addOperation(
    Operation.createAccount({
      destination: alice.publicKey(),
      startingBalance: "0",
    }),
  )
  .addOperation(
    Operation.endSponsoringFutureReserves({ source: alice.publicKey() }),
  )
  .addOperation(
    Operation.beginSponsoringFutureReserves({ sponsoredId: bob.publicKey() }),
  )
  .addOperation(
    Operation.createAccount({
      destination: bob.publicKey(),
      startingBalance: "0",
    }),
  )
  .addOperation(Operation.changeTrust({ asset: usdc, source: bob.publicKey() }))
  .addOperation(
    Operation.endSponsoringFutureReserves({ source: bob.publicKey() }),
  )
  .setTimeout(30)
  .build();

multiPair.sign(sponsor, alice, bob);
await submit(multiPair);
// #endregion multi-pair

// 3 for the user, 2 for alice, 3 for bob.
await expectCounters("sponsor after multi-pair", sponsor.publicKey(), 8, 0);
await expectCounters("alice after multi-pair", alice.publicKey(), 0, 2);
await expectCounters("bob after multi-pair", bob.publicKey(), 0, 3);

// #region transfer
const transfer = (await newTransaction(sponsor.publicKey()))
  // The new sponsor sponsors the current sponsor for this transaction.
  .addOperation(
    Operation.beginSponsoringFutureReserves({
      sponsoredId: sponsor.publicKey(),
      source: newSponsor.publicKey(),
    }),
  )
  // Inside that sandwich, the revoke moves the sponsorship to the new sponsor.
  .addOperation(
    Operation.revokeTrustlineSponsorship({
      account: user.publicKey(),
      asset: usdc,
      source: sponsor.publicKey(),
    }),
  )
  .addOperation(
    Operation.endSponsoringFutureReserves({ source: sponsor.publicKey() }),
  )
  .setTimeout(30)
  .build();

transfer.sign(sponsor, newSponsor);
await submit(transfer);
// #endregion transfer

await expectCounters("sponsor after transfer", sponsor.publicKey(), 7, 0);
await expectCounters("newSponsor after transfer", newSponsor.publicKey(), 1, 0);
await expectCounters("user after transfer", user.publicKey(), 0, 3);

// #region revoke
// After the revoke, the user pays one base reserve for the trustline, so the
// user needs XLM first.
const payUser = (await newTransaction(sponsor.publicKey()))
  .addOperation(
    Operation.payment({
      destination: user.publicKey(),
      asset: Asset.native(),
      amount: "1",
    }),
  )
  .setTimeout(30)
  .build();
payUser.sign(sponsor);
await submit(payUser);

const revoke = (await newTransaction(newSponsor.publicKey()))
  // Outside a sandwich, the revoke removes the sponsorship.
  .addOperation(
    Operation.revokeTrustlineSponsorship({
      account: user.publicKey(),
      asset: usdc,
    }),
  )
  .setTimeout(30)
  .build();

revoke.sign(newSponsor);
await submit(revoke);
// #endregion revoke

await expectCounters("newSponsor after revoke", newSponsor.publicKey(), 0, 0);
await expectCounters("user after revoke", user.publicKey(), 0, 2);
if (!(await hasTrustline(user.publicKey()))) {
  throw new Error("the user lost the USDC trustline on revoke");
}
// The user now pays for the trustline: one base reserve.
const userMinimumAfterRevoke = minimumBalance(
  await server.getAccountEntry(user.publicKey()),
  baseReserve,
);
if (userMinimumAfterRevoke !== BigInt(baseReserve)) {
  throw new Error(
    `user minimum balance after revoke is ${userMinimumAfterRevoke}, ` +
      `expected ${baseReserve}`,
  );
}

// The mistake runs with its own sponsor so the counts above stay exact.
{
  const sponsor = Keypair.random();
  await server.fundAddress(sponsor.publicKey());

  // #region gotcha-no-source
  const user = Keypair.random();

  const mistake = (await newTransaction(sponsor.publicKey()))
    .addOperation(
      Operation.beginSponsoringFutureReserves({
        sponsoredId: user.publicKey(),
      }),
    )
    .addOperation(
      Operation.createAccount({
        destination: user.publicKey(),
        startingBalance: "0",
      }),
    )
    // Wrong: no `source`, so this adds the trustline to the sponsor.
    .addOperation(Operation.changeTrust({ asset: usdc }))
    .addOperation(
      Operation.endSponsoringFutureReserves({ source: user.publicKey() }),
    )
    .setTimeout(30)
    .build();

  mistake.sign(sponsor, user);
  await submit(mistake); // succeeds
  // #endregion gotcha-no-source

  if (await hasTrustline(user.publicKey())) {
    throw new Error("the user got the trustline without a source");
  }
  if (!(await hasTrustline(sponsor.publicKey()))) {
    throw new Error("the sponsor did not get the trustline");
  }
  await expectCounters("mistake sponsor", sponsor.publicKey(), 2, 0);
  await expectCounters("mistake user", user.publicKey(), 0, 2);
}

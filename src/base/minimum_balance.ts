import type { AccountEntry } from "../xdr/index.js";

/**
 * Computes the minimum XLM balance an account must hold, in stroops:
 * `(2 + numSubEntries + numSponsoring - numSponsored) * baseReserve`. It makes
 * no network calls.
 *
 * Selling liabilities are not part of the minimum balance. The balance an
 * account can spend is `balance - minimumBalance - selling liabilities`.
 *
 * @param account - the account's ledger entry, for example from
 *    `rpc.Server.getAccountEntry`
 * @param baseReserve - the network base reserve in stroops, from
 *    `LedgerHeader.baseReserve`
 * @returns the minimum balance in stroops
 * @throws `TypeError` if `baseReserve` is not a non-negative safe integer
 * @throws `RangeError` if the entry's counts give a negative reserve count,
 *    which a valid ledger entry cannot have
 *
 * @see {@link https://developers.stellar.org/docs/build/guides/transactions/sponsored-reserves#effect-on-minimum-balance | Sponsored reserves: effect on minimum balance}
 */
export function minimumBalance(
  account: AccountEntry,
  baseReserve: number,
): bigint {
  if (!Number.isSafeInteger(baseReserve) || baseReserve < 0) {
    throw new TypeError(
      `baseReserve must be a non-negative safe integer of stroops, got ${baseReserve}`,
    );
  }

  let numSponsoring = 0;
  let numSponsored = 0;
  if (account.ext.type === "v1" && account.ext.v1.ext.type === "v2") {
    ({ numSponsoring, numSponsored } = account.ext.v1.ext.v2);
  }

  // The counts are uint32, so their sum stays far below 2^53; only the product
  // with the reserve needs bigint.
  const reserves = 2 + account.numSubEntries + numSponsoring - numSponsored;
  if (reserves < 0) {
    throw new RangeError(
      `account entry has more sponsored reserves (${numSponsored}) than it owes`,
    );
  }
  return BigInt(reserves) * BigInt(baseReserve);
}

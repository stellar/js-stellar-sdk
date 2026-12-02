import {
  type Asset,
  Keypair,
  type Memo,
  MemoHash,
  MemoID,
  MemoNone,
  MemoReturn,
  MemoText,
  StrKey,
  extractBaseAddress,
  minimumBalance,
} from "../base/index.js";
import CustomBigNumber from "../base/util/bignumber.js";
import {
  constructAmountRequirementsError,
  fromXdrAmount,
  isValidAmount,
  toXdrAmount,
} from "../base/util/operations.js";
import {
  type AccountEntry,
  type AccountId,
  type DataEntry,
  LedgerHeader,
  LedgerKey,
  LedgerKeyAccount,
  LedgerKeyData,
  LedgerKeyTrustLine,
  type TrustLineEntry,
  TrustLineFlags,
} from "../xdr/index.js";
import type { RpcServer } from "./server.js";

/** The input to {@link preflightPayment}. */
export interface PaymentPreflightRequest {
  /** the paying account, `G...` or `M...` */
  source: string;
  /** the receiving account, `G...` or `M...` */
  destination: string;
  /** the asset to send, XLM (`Asset.native()`) or a credit asset */
  asset: Asset;
  /** the amount, as for `Operation.payment`: a decimal string, up to 7 places */
  amount: string;
  /** the memo the transaction will carry, if any */
  memo?: Memo;
}

/**
 * A likely payment failure, named after the result code it predicts:
 *
 * - `source-not-found`: the source account does not exist (`txNoAccount`,
 *   or `opNO_ACCOUNT` when the payment has its own source account)
 * - `source-no-trustline`: the source has no trustline to the asset
 *   (`PAYMENT_SRC_NO_TRUST`)
 * - `source-not-authorized`: the issuer has not authorized the source's
 *   trustline (`PAYMENT_SRC_NOT_AUTHORIZED`)
 * - `source-underfunded`: the source cannot pay the amount after its minimum
 *   balance (XLM) and selling liabilities (`PAYMENT_UNDERFUNDED`)
 * - `destination-not-found`: the destination account does not exist
 *   (`PAYMENT_NO_DESTINATION`)
 * - `destination-no-trustline`: the destination has no trustline to the
 *   asset (`PAYMENT_NO_TRUST`)
 * - `destination-not-authorized`: the issuer has not authorized the
 *   destination's trustline (`PAYMENT_NOT_AUTHORIZED`)
 * - `destination-line-full`: the amount does not fit under the destination
 *   trustline's limit, or for XLM under the int64 maximum, after the
 *   destination's buying liabilities (`PAYMENT_LINE_FULL`)
 * - `memo-required`: the destination requires a memo under SEP-29, and the
 *   payment has none
 */
export type PaymentPreflightIssueCode =
  | "source-not-found"
  | "source-no-trustline"
  | "source-not-authorized"
  | "source-underfunded"
  | "destination-not-found"
  | "destination-no-trustline"
  | "destination-not-authorized"
  | "destination-line-full"
  | "memo-required";

/** One likely failure that {@link preflightPayment} found. */
export interface PaymentPreflightIssue {
  /** what would fail, named after the result code it predicts */
  code: PaymentPreflightIssueCode;
  /** a human-readable way to resolve the issue */
  fix: string;
}

/** The result of {@link preflightPayment}. */
export interface PaymentPreflightResult {
  /** `true` when `issues` is empty */
  ok: boolean;
  /** the likely failures, source-side issues first */
  issues: PaymentPreflightIssue[];
}

/** A validated {@link PaymentPreflightRequest}. */
export interface ParsedPaymentRequest {
  /** the source's base `G...` address */
  source: string;
  /** the destination's base `G...` address */
  destination: string;
  destinationMuxed: boolean;
  asset: Asset;
  /** the amount in stroops */
  amount: bigint;
  /** `true` when the request carries a memo other than `none` */
  hasMemo: boolean;
}

/** The ledger state a payment check reads. A missing entry is `undefined`. */
export interface PaymentLedgerState {
  /** the network base reserve in stroops; needed only for an XLM payment */
  baseReserve?: number;
  sourceAccount?: AccountEntry;
  destinationAccount?: AccountEntry;
  sourceTrustline?: TrustLineEntry;
  destinationTrustline?: TrustLineEntry;
  /** the destination's `config.memo_required` data entry */
  memoEntry?: DataEntry;
}

/**
 * Validates a payment request and resolves its addresses to base accounts.
 *
 * @throws `TypeError` if an address is not a `G...` or `M...` account, if
 *    the asset is not an `Asset`, if the memo is not a `Memo`, or if the
 *    amount is not a valid payment amount
 */
export function parsePaymentRequest(
  request: PaymentPreflightRequest,
): ParsedPaymentRequest {
  const source = resolveAccount(request.source, "source");
  const destination = resolveAccount(request.destination, "destination");
  assertAsset(request.asset);

  if (!isValidAmount(request.amount)) {
    throw new TypeError(constructAmountRequirementsError("amount"));
  }
  const xdrAmount = toXdrAmount(request.amount);
  if (
    fromXdrAmount(xdrAmount) !== new CustomBigNumber(request.amount).toFixed(7)
  ) {
    throw new TypeError(`amount ${request.amount} did not convert exactly`);
  }

  return {
    source: source.address,
    destination: destination.address,
    destinationMuxed: destination.muxed,
    asset: request.asset,
    amount: xdrAmount,
    hasMemo: hasMemo(request.memo),
  };
}

const MEMO_TYPES: readonly string[] = [
  MemoNone,
  MemoID,
  MemoText,
  MemoHash,
  MemoReturn,
];

// An invalid memo throws: treating it as present would skip the SEP-29 check.
function hasMemo(memo: Memo | undefined): boolean {
  // JS callers often pass `memo: null` for "no memo".
  if (memo === undefined || memo === null) {
    return false;
  }
  if (typeof memo !== "object" || !MEMO_TYPES.includes(memo.type)) {
    throw new TypeError(`memo must be a Memo, got ${typeof memo}`);
  }
  return memo.type !== MemoNone;
}

// Structural, not `instanceof`: the CJS and ESM builds have distinct `Asset`
// classes. These are the methods the preflight calls.
function assertAsset(asset: Asset): void {
  const methods = [
    "isNative",
    "getCode",
    "getIssuer",
    "toTrustLineXdrObject",
  ] as const;
  if (
    typeof asset !== "object" ||
    asset === null ||
    methods.some((name) => typeof asset[name] !== "function")
  ) {
    throw new TypeError(
      `asset must be an Asset, got ${asset === null ? "null" : typeof asset}`,
    );
  }
}

function resolveAccount(
  address: string,
  role: "source" | "destination",
): { address: string; muxed: boolean } {
  if (StrKey.isValidEd25519PublicKey(address)) {
    return { address, muxed: false };
  }
  if (StrKey.isValidMed25519PublicKey(address)) {
    return { address: extractBaseAddress(address), muxed: true };
  }
  if (StrKey.isValidContract(address) || StrKey.isValidMuxedContract(address)) {
    throw new TypeError(
      `${role} ${address} is a contract; preflightPayment checks classic payments only, use simulateTransaction for contract transfers`,
    );
  }
  throw new TypeError(`${role} must be a G... or M... account, got ${address}`);
}

const AUTHORIZED_FLAG = TrustLineFlags.authorizedFlag.value;
const INT64_MAX = 2n ** 63n - 1n;
// SEP-29 value "1" as raw bytes; Horizon's `ACCOUNT_REQUIRES_MEMO` is the
// base64 form of the same value.
const MEMO_REQUIRED_VALUE = 0x31;

/** Checks a classic payment against ledger state. It makes no network calls. */
export function checkPayment(
  request: ParsedPaymentRequest,
  state: PaymentLedgerState,
): PaymentPreflightResult {
  const issues: PaymentPreflightIssue[] = [];
  const add = (code: PaymentPreflightIssueCode, fix: string) =>
    issues.push({ code, fix });

  const { asset, amount, source, destination } = request;
  const native = asset.isNative();
  const issuer = asset.getIssuer();
  const assetName = native ? "XLM" : `${asset.getCode()}:${issuer}`;
  // In core a self-payment in XLM succeeds at once, and one in a credit asset
  // credits the line before it debits it. So only the destination-side
  // trustline checks apply, and the source is never underfunded.
  const selfPayment = source === destination;

  const sourceAccount = state.sourceAccount;
  if (!sourceAccount) {
    add("source-not-found", `Create and fund the source account ${source}.`);
  } else if (selfPayment) {
    // Checked on the destination side below.
  } else if (native) {
    if (state.baseReserve === undefined) {
      throw new TypeError("checkPayment needs baseReserve for an XLM payment");
    }
    const spendable =
      sourceAccount.balance -
      minimumBalance(sourceAccount, state.baseReserve) -
      accountLiabilities(sourceAccount).selling;
    if (spendable < amount) {
      add(
        "source-underfunded",
        `The source can send at most ${formatStroops(spendable)} XLM after its minimum balance and open offers.`,
      );
    }
  } else if (source !== issuer) {
    const line = state.sourceTrustline;
    if (!line) {
      add(
        "source-no-trustline",
        `The source must add a trustline to ${assetName} and hold a balance.`,
      );
    } else if ((line.flags & AUTHORIZED_FLAG) === 0) {
      add(
        "source-not-authorized",
        `The issuer must authorize the source's ${assetName} trustline.`,
      );
    } else {
      const spendable = line.balance - trustlineLiabilities(line).selling;
      if (spendable < amount) {
        add(
          "source-underfunded",
          `The source can send at most ${formatStroops(spendable)} ${assetName} after its open offers.`,
        );
      }
    }
  }

  // Paying the issuer burns the asset, so the destination needs no trustline.
  if (native || destination !== issuer) {
    const line = state.destinationTrustline;
    if (!state.destinationAccount) {
      // A self-payment's missing account is already `source-not-found`.
      if (!selfPayment) {
        add(
          "destination-not-found",
          native
            ? `The destination ${destination} does not exist. Use createAccount to create and fund it.`
            : `The destination ${destination} does not exist. It must be created with createAccount and add a trustline to ${assetName}.`,
        );
      }
    } else if (!native && !line) {
      add(
        "destination-no-trustline",
        `The destination must add a trustline to ${assetName}.`,
      );
    } else if (!native && line && (line.flags & AUTHORIZED_FLAG) === 0) {
      add(
        "destination-not-authorized",
        `The issuer must authorize the destination's ${assetName} trustline.`,
      );
    } else if (!native && line) {
      const room =
        line.limit - line.balance - trustlineLiabilities(line).buying;
      if (room < amount) {
        add(
          "destination-line-full",
          `The destination's ${assetName} trustline can take at most ${formatStroops(room)} more. It must raise its limit or close buy offers.`,
        );
      }
    } else if (native && !selfPayment) {
      // Core caps a native balance at INT64_MAX minus buying liabilities.
      const room =
        INT64_MAX -
        state.destinationAccount.balance -
        accountLiabilities(state.destinationAccount).buying;
      if (room < amount) {
        add(
          "destination-line-full",
          `The destination can take at most ${formatStroops(room)} more XLM. It must close buy offers for XLM.`,
        );
      }
    }
  }

  if (!request.hasMemo && !request.destinationMuxed && state.memoEntry) {
    const value = state.memoEntry.dataValue.toBytes();
    if (value.length === 1 && value[0] === MEMO_REQUIRED_VALUE) {
      add(
        "memo-required",
        "The destination requires a memo (SEP-29). Add the memo it expects, for example a deposit ID.",
      );
    }
  }

  return { ok: issues.length === 0, issues };
}

/**
 * Checks a classic `payment` operation against the current ledger before
 * you sign and submit it. Classic payments get no simulation. Without a
 * check, failures such as `op_no_trust` show up only after submission.
 *
 * It makes one `getLedgerEntries` call for the accounts, their trustlines
 * and the destination's SEP-29 `config.memo_required` entry. For an XLM
 * payment to another account, it also reads the base reserve from
 * `getLatestLedger`, in parallel.
 *
 * The result is advisory. Ledger state can change before the transaction
 * applies. On a load-balanced RPC, the two calls can read different
 * ledgers. The check does not include the transaction fee, because the fee
 * is set at submission and a fee bump can pay it. For a contract (`C...`)
 * transfer, use {@link rpc.Server.simulateTransaction} instead.
 *
 * @param server - the RPC server to read ledger state from
 * @param request - the payment: `source`, `destination` (`G...` or
 *    `M...`), `asset`, `amount` as for `Operation.payment`, and the `memo`
 *    the transaction will carry, if any
 * @returns `ok`, and the issues found, each with a `code` and a `fix`
 * @throws `TypeError` if an address is not a `G...` or `M...` account, if
 *    the asset is not an `Asset`, if the memo is not a `Memo`, if the amount
 *    is not a valid payment amount, or if the `getLatestLedger` response has
 *    no `headerXdr`
 * @throws `RangeError` if RPC returns an account entry with more sponsored
 *    reserves than it owes
 *
 * @example
 * ```ts
 * const check = await preflightPayment(server, {
 *   source: "GA...",
 *   destination: "GB...",
 *   asset: new Asset("USDC", "GA5Z..."),
 *   amount: "25",
 * });
 * for (const issue of check.issues) {
 *   console.log(issue.code, issue.fix);
 * }
 * ```
 */
export async function preflightPayment(
  server: RpcServer,
  request: PaymentPreflightRequest,
): Promise<PaymentPreflightResult> {
  const parsed = parsePaymentRequest(request);
  const { asset, source, destination } = parsed;
  const issuer = asset.getIssuer();

  // Keyed by XDR so a self-payment sends each key once and results match
  // by key, whatever order RPC returns them in.
  const keys = new Map<string, LedgerKey>();
  const addKey = (key: LedgerKey) => {
    const id = key.toXdr("base64");
    keys.set(id, key);
    return id;
  };
  const sourceAccountId = Keypair.fromPublicKey(source).xdrAccountId();
  const destinationAccountId =
    Keypair.fromPublicKey(destination).xdrAccountId();
  const accountKey = (accountId: AccountId) =>
    addKey(LedgerKey.account(new LedgerKeyAccount({ accountId })));
  const trustlineKey = (accountId: AccountId) =>
    addKey(
      LedgerKey.trustline(
        new LedgerKeyTrustLine({
          accountId,
          asset: asset.toTrustLineXdrObject(),
        }),
      ),
    );

  const sourceId = accountKey(sourceAccountId);
  const destinationId = accountKey(destinationAccountId);
  const nonNative = !asset.isNative();
  const sourceLineId =
    nonNative && source !== issuer ? trustlineKey(sourceAccountId) : undefined;
  const destinationLineId =
    nonNative && destination !== issuer
      ? trustlineKey(destinationAccountId)
      : undefined;
  const memoId =
    !parsed.hasMemo && !parsed.destinationMuxed
      ? addKey(
          LedgerKey.data(
            new LedgerKeyData({
              accountId: destinationAccountId,
              dataName: "config.memo_required",
            }),
          ),
        )
      : undefined;

  // Only the XLM balance check reads the base reserve. getLatestLedger also
  // carries the whole close meta (about 1 s on mainnet), so skip it
  // otherwise, and decode only the header when it is needed.
  const readBaseReserve = async (): Promise<number> => {
    const latest = await server._getLatestLedger();
    if (!latest.headerXdr) {
      throw new TypeError(
        "invalid getLatestLedger response missing fields: headerXdr",
      );
    }
    return LedgerHeader.fromXdr(latest.headerXdr, "base64").baseReserve;
  };
  const needsReserve = !nonNative && source !== destination;
  const [{ entries }, baseReserve] = await Promise.all([
    server.getLedgerEntries(...keys.values()),
    needsReserve ? readBaseReserve() : Promise.resolve(undefined),
  ]);
  const found = new Map(entries.map((e) => [e.key.toXdr("base64"), e.val]));
  const get = (id: string | undefined) =>
    id === undefined ? undefined : found.get(id);

  const sourceVal = get(sourceId);
  const destinationVal = get(destinationId);
  const sourceLineVal = get(sourceLineId);
  const destinationLineVal = get(destinationLineId);
  const memoVal = get(memoId);

  return checkPayment(parsed, {
    baseReserve,
    sourceAccount: sourceVal?.type === "account" ? sourceVal.value : undefined,
    destinationAccount:
      destinationVal?.type === "account" ? destinationVal.value : undefined,
    sourceTrustline:
      sourceLineVal?.type === "trustline" ? sourceLineVal.value : undefined,
    destinationTrustline:
      destinationLineVal?.type === "trustline"
        ? destinationLineVal.value
        : undefined,
    memoEntry: memoVal?.type === "data" ? memoVal.value : undefined,
  });
}

function accountLiabilities(entry: AccountEntry): {
  buying: bigint;
  selling: bigint;
} {
  return entry.ext.type === "v1"
    ? entry.ext.v1.liabilities
    : { buying: 0n, selling: 0n };
}

function trustlineLiabilities(entry: TrustLineEntry): {
  buying: bigint;
  selling: bigint;
} {
  return entry.ext.type === "v1"
    ? entry.ext.v1.liabilities
    : { buying: 0n, selling: 0n };
}

function formatStroops(stroops: bigint): string {
  const clamped = stroops < 0n ? 0n : stroops;
  return new CustomBigNumber(clamped.toString()).div(10_000_000).toFixed();
}

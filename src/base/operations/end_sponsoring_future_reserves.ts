import { setSourceAccount } from "../util/operations.js";
import { Operation, OperationBody } from "../../xdr/index.js";
import {
  EndSponsoringFutureReservesOpts,
  OperationAttributes,
} from "./types.js";

/**
 * Create an "end sponsoring future reserves" operation.
 * @param opts - Options object
 *   - `source`: The sponsored account. Defaults to the transaction's source account, which is correct only when the sponsored account is the transaction source.
 *
 * @example
 * ```ts
 * // The source must be the sponsored account.
 * const op = Operation.endSponsoringFutureReserves({
 *   source: 'GDGU5OAPHNPU5UCLE5RDJHG7PXZFQYWKCFOEXSXNMR6KRQRI5T6XXCD7'
 * });
 * ```
 *
 */
export function endSponsoringFutureReserves(
  opts: EndSponsoringFutureReservesOpts = {},
): Operation {
  const opAttributes: OperationAttributes = {
    sourceAccount: null,
    body: OperationBody.endSponsoringFutureReserves(),
  };
  setSourceAccount(opAttributes, opts);

  return new Operation(opAttributes);
}

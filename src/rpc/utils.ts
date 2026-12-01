import type { FeeBumpTransaction, Transaction } from "../base/index.js";

// Check if the given object X has a field Y, and make that available to
// typescript typing.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- `{}` is the intended constraint (any non-nullish value with own properties)
export function hasOwnProperty<X extends {}, Y extends PropertyKey>(
  obj: X,
  prop: Y,
): obj is X & Record<Y, unknown> {
  return Object.prototype.hasOwnProperty.call(obj, prop);
}

// The rule stellar-rpc uses to put a transaction in the Soroban fee
// statistics: exactly one operation, of a Soroban type. For a fee-bump,
// `operations` are those of the inner transaction.
export function isSorobanTransaction(
  tx: Transaction | FeeBumpTransaction,
): boolean {
  if (tx.operations.length !== 1) {
    return false;
  }

  switch (tx.operations[0].type) {
    case "invokeHostFunction":
    case "extendFootprintTtl":
    case "restoreFootprint":
      return true;

    default:
      return false;
  }
}

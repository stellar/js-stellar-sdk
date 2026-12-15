import { stringToUint8Array } from "uint8array-extras";
import {
  ContractIdPreimage,
  ContractIdPreimageFromAddress,
  HashIdPreimage,
  HashIdPreimageContractId,
} from "../xdr/index.js";
import { Address, assertNotMuxed } from "./address.js";
import { hash } from "./hashing.js";
import { StrKey } from "./strkey.js";

/**
 * Returns the `C...` contract ID that `contractIdPreimage` gives on the network
 * named by `networkPassphrase`.
 */
export function contractIdFromPreimage(
  contractIdPreimage: ContractIdPreimage,
  networkPassphrase: string,
): string {
  const preimage = HashIdPreimage.envelopeTypeContractId(
    new HashIdPreimageContractId({
      networkId: hash(stringToUint8Array(networkPassphrase)),
      contractIdPreimage,
    }),
  );

  return StrKey.encodeContract(hash(preimage.toXdr()));
}

/**
 * Returns the would-be contract ID (`C...` format) of a contract that
 * `deployer` deploys with `salt` on a given network.
 *
 * This is the address that {@link Operation.createCustomContract} with the
 * same `address` and `salt` deploys to. For the contract of a Stellar asset,
 * use {@link Asset.contractId} instead.
 *
 * @param deployer - the account (`G...`) or contract (`C...`) that deploys
 *    the contract
 * @param salt - the 32-byte salt of the deployment
 * @param networkPassphrase - indicates which network the contract ID should
 *    refer to, since every network will have a unique ID for the same
 *    deployer and salt (see {@link Networks} for options)
 * @throws TypeError if `deployer` is a muxed, claimable balance or liquidity
 *    pool address, or if `salt` is not a 32-byte `Uint8Array`
 * @throws Error if `deployer` is not a valid address
 *
 * @remarks
 * **Warning:** This makes no guarantee that this contract actually *exists*.
 *
 * @see https://developers.stellar.org/docs/learn/fundamentals/contract-development/contract-interactions/stellar-transaction#contract-id-derivation
 */
export function deriveContractAddress(
  deployer: string | Address,
  salt: Uint8Array,
  networkPassphrase: string,
): string {
  // Not `instanceof Address`: it fails for an `Address` from the other (CJS or
  // ESM) build.
  const address =
    typeof deployer === "string" ? new Address(deployer) : deployer;
  assertNotMuxed(address, "cannot deploy a contract; use its base address");
  if (address.type !== "account" && address.type !== "contract") {
    throw new TypeError(
      `expected account or contract address in 'deployer', got ${address.toString()}`,
    );
  }

  if (!(salt instanceof Uint8Array)) {
    throw new TypeError(`expected Uint8Array in 'salt', got ${typeof salt}`);
  }
  if (salt.length !== 32) {
    throw new TypeError(
      `expected 32-byte salt in 'salt', got ${salt.length} bytes`,
    );
  }

  return contractIdFromPreimage(
    ContractIdPreimage.contractIdPreimageFromAddress(
      new ContractIdPreimageFromAddress({
        address: address.toScAddress(),
        salt,
      }),
    ),
    networkPassphrase,
  );
}

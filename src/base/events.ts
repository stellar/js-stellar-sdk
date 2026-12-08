import { StrKey } from "./strkey.js";
import { scValToNative } from "./scval.js";

import { ContractEvent, DiagnosticEvent, ScVal } from "../xdr/index.js";

/**
 * A contract or diagnostic event in a flat, readable form, as
 * {@link humanizeEvents} returns it.
 */
export interface SorobanEvent {
  /** the kind of event, from the XDR `ContractEventType` */
  type: "contract" | "diagnostic" | "system";
  /** the emitting contract (`C...`), absent for events from the host itself */
  contractId?: string;
  /** the event topics, each converted with {@link scValToNative} */
  topics: any[];
  /** the event data, converted with {@link scValToNative} */
  data: any;
}

function extractEvent(event: ContractEvent): SorobanEvent {
  const contractId = event.contractId;
  const body = event.body.value;

  return {
    ...(contractId !== null &&
      contractId !== undefined && {
        contractId: StrKey.encodeContract(contractId.toBytes()),
      }),
    type: event.type.name,
    topics: body.topics.map((t: ScVal) => scValToNative(t)),

    data: scValToNative(body.data),
  };
}

/**
 * Converts raw diagnostic or contract events into something with a flatter,
 * human-readable, and understandable structure. See {@link SorobanEvent} for
 * the properties of each returned element.
 *
 * @param events - either contract events or diagnostic events to parse into a
 *    friendly format
 */
export function humanizeEvents(
  events: ContractEvent[] | DiagnosticEvent[],
): SorobanEvent[] {
  return events.map((e) => {
    // A pseudo-instanceof check for xdr.DiagnosticEvent more reliable
    // in mixed SDK environments:
    if ("inSuccessfulContractCall" in e) {
      return extractEvent(e.event);
    }

    return extractEvent(e);
  });
}

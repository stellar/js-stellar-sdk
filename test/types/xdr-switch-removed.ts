// Compile-time regression test for issue #1612: a v16-shaped `.switch()` call
// on an XDR value must not compile. `XdrValue#switch` is typed `this: never`
// so the call fails in tsc, and it throws a hint naming `.type` at runtime for
// JavaScript callers. If the overload is lost, `.switch()` compiles again and
// these `@ts-expect-error` lines fail the build. This file only has to
// typecheck; it never runs.

import type {
  ScVal,
  ScValU32,
  Int128Parts,
  ScValType,
} from "../../src/xdr/index.js";

declare const union: ScVal;
declare const arm: ScValU32;
declare const struct: Int128Parts;
declare const enumMember: ScValType;

// The v17 replacement compiles.
export const discriminant: string = union.type;

// @ts-expect-error a union-typed value: the v16 call the hint replaces
export const onUnion: never = union.switch();

// @ts-expect-error a single arm, already narrowed
export const onArm: never = arm.switch();

// @ts-expect-error a struct, which never had switch()
export const onStruct: never = struct.switch();

// @ts-expect-error an enum member, which never had switch()
export const onEnum: never = enumMember.switch();

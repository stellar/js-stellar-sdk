/**
 * Walks api.json from typedoc, routes each public symbol to a bucket
 * by source file path, and writes one markdown file per bucket to
 * `docs/reference/`. Each symbol is rendered as an H2 block with a
 * summary, a TS-fenced declaration, structured params, and a source
 * link pinned to `DOCS_SOURCE_REF` (default: trunk branch; release
 * deploys override). See `.claude/notes/docs-plan.md` →
 * "scripts/build-docs.ts — phased implementation" for the full
 * multi-phase plan.
 */

import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import GithubSlugger from "github-slugger";

import { DOCS_SOURCE_REF } from "./docs-source-ref.js";

const REPO_ROOT = process.cwd();
const TYPEDOC_JSON = join(REPO_ROOT, "tmp/typedoc-json/api.json");
const OUTPUT_DIR = join(REPO_ROOT, "docs/reference");
const REPO_SLUG = "stellar/js-stellar-sdk";

// Horizon call builders (e.g. AccountCallBuilder) are intentionally not
// part of the package's public exports — callers obtain them only as
// return values of `Server.*` accessor methods. The main typedoc pass
// walks exports from src/index.ts, so it never sees them. To document
// their fluent API where it is actually used, a secondary self-contained
// typedoc pass (see `buildCallBuilderMembers`) recovers their members,
// which are then inlined under each `Server.*` method instead of being
// emitted as standalone symbols. Outputs land in the gitignored tmp dir.
const CALL_BUILDER_JSON = join(
  REPO_ROOT,
  "tmp/typedoc-json/call-builders.json",
);
const CALL_BUILDER_OPTIONS = join(
  REPO_ROOT,
  "tmp/typedoc-json/call-builders.options.json",
);

const BUCKET_TO_SLUG = {
  "Core / Keys": "core-keys",
  "Core / Assets": "core-assets",
  "Core / Transactions": "core-transactions",
  "Core / XDR": "core-xdr",
  "Core / Soroban Primitives": "core-soroban-primitives",
  "Network / Horizon": "network-horizon",
  "Network / RPC": "network-rpc",
  "Network / Friendbot": "network-friendbot",
  "Contracts / Client": "contracts-client",
  "Contracts / Bindings": "contracts-bindings",
  "SEPs / Toml": "seps-toml",
  "SEPs / Federation": "seps-federation",
  "SEPs / WebAuth": "seps-webauth",
  Errors: "errors",
  "Cross-cutting": "cross-cutting",
} as const satisfies Record<string, string>;

type BucketName = keyof typeof BUCKET_TO_SLUG;

// Human-meaningful one-sentence summary per bucket, emitted as the
// `description:` frontmatter field on each generated reference page.
// Used for the rendered <meta description> (Lighthouse SEO check, social
// link previews) and surfaced verbatim in the llms.txt bundle.
//
// Keep dash-separated phrasing (no `: `) so YAML scalar parsing stays
// trivial and unambiguous without quoting.
const BUCKET_DESCRIPTIONS: Record<BucketName, string> = {
  "Core / Keys":
    "Public/private keypair handling — generate, sign, verify, and encode keys as Stellar strkeys.",
  "Core / Assets":
    "Asset and liquidity-pool primitives — native, alphanumeric, claimable balances, and pool IDs. Computing a contract ID does not guarantee the contract exists.",
  "Core / Transactions":
    "Build, sign, and inspect Stellar transactions with the TransactionBuilder API. Cloning does not copy Soroban transaction data.",
  "Core / XDR":
    "XDR encoding utilities and hashing helpers used by the SDK internally and re-exported for callers.",
  "Core / Soroban Primitives":
    "Soroban smart-contract primitives — Address, contract IDs, and ScVal conversion helpers. Deriving a contract address does not guarantee the contract exists.",
  "Network / Horizon":
    "Client for the Stellar Horizon REST API — accounts, payments, paths, offers, and streaming endpoints.",
  "Network / RPC":
    "Client for Soroban RPC — simulate, send, and poll Soroban smart-contract transactions.",
  "Network / Friendbot":
    "Testnet account funding via Friendbot — request lumens for accounts on test networks.",
  "Contracts / Client":
    "High-level client for invoking Soroban smart contracts — assemble, simulate, sign, and submit calls.",
  "Contracts / Bindings":
    "Generate strongly-typed TypeScript bindings from a Soroban contract's WASM or interface metadata.",
  "SEPs / Toml":
    "Parse and validate stellar.toml files per SEP-1, including issuer metadata and currency descriptors.",
  "SEPs / Federation":
    "Federation protocol (SEP-2) client — resolve user-friendly addresses to Stellar account IDs.",
  "SEPs / WebAuth":
    "Wallet authentication via SEP-10 challenge transactions — build, sign, and validate WebAuth flows.",
  Errors:
    "Error classes thrown by the SDK and the patterns for distinguishing them at runtime.",
  "Cross-cutting":
    "Cross-cutting utilities — global configuration, BigNumber helpers, URL parsing, and shared internals.",
};

// Exact-file overrides take precedence over directory prefixes.
// Use for files whose bucket differs from the directory's default
// (e.g. src/webauth/errors.ts → Errors, not SEPs / WebAuth).
const FILE_OVERRIDES: Record<string, BucketName> = {
  "src/utils.ts": "Cross-cutting",
  "src/config.ts": "Cross-cutting",
  "src/webauth/errors.ts": "Errors",
  "src/base/util/bignumber.ts": "Cross-cutting",
  "src/base/util/util.ts": "Cross-cutting",
  "src/base/util/checksum.ts": "Core / Keys",
  "src/base/keypair.ts": "Core / Keys",
  "src/base/signing.ts": "Core / Keys",
  "src/base/strkey.ts": "Core / Keys",
  "src/base/signerkey.ts": "Core / Keys",
  "src/base/asset.ts": "Core / Assets",
  "src/base/liquidity_pool_asset.ts": "Core / Assets",
  "src/base/liquidity_pool_id.ts": "Core / Assets",
  "src/base/get_liquidity_pool_id.ts": "Core / Assets",
  "src/base/claimant.ts": "Core / Assets",
  "src/base/hashing.ts": "Core / XDR",
  "src/base/address.ts": "Core / Soroban Primitives",
  "src/base/contract.ts": "Core / Soroban Primitives",
  "src/base/scval.ts": "Core / Soroban Primitives",
  "src/base/auth.ts": "Core / Soroban Primitives",
  "src/base/invocation.ts": "Core / Soroban Primitives",
  "src/base/events.ts": "Core / Soroban Primitives",
  "src/base/sorobandata_builder.ts": "Core / Soroban Primitives",
  "src/base/soroban.ts": "Core / Soroban Primitives",
};

// Ordered: more-specific prefix first. Walk takes first match, so
// `src/base/operations/` resolves before `src/base/`.
const DIRECTORY_PREFIXES: ReadonlyArray<readonly [string, BucketName]> = [
  ["src/base/operations/", "Core / Transactions"],
  ["src/base/numbers/", "Core / Transactions"],
  ["src/base/util/", "Core / Transactions"],
  ["src/base/", "Core / Transactions"],
  ["src/horizon/", "Network / Horizon"],
  ["src/rpc/", "Network / RPC"],
  ["src/friendbot/", "Network / Friendbot"],
  ["src/contract/", "Contracts / Client"],
  ["src/bindings/", "Contracts / Bindings"],
  ["src/cli/", "Contracts / Bindings"],
  ["src/stellartoml/", "SEPs / Toml"],
  ["src/federation/", "SEPs / Federation"],
  ["src/webauth/", "SEPs / WebAuth"],
  ["src/errors/", "Errors"],
];

type RouteResult = BucketName | "external" | "unmapped";

function bucketForPath(path: string): RouteResult {
  if (!path.startsWith("src/")) return "external";
  if (path.startsWith("src/base/generated/")) return "external";
  // The in-tree class-XDR layer (`xdr` namespace) is treated as an external
  // reference — like the legacy `base/generated` js-xdr types — rather than
  // getting its own generated reference pages for ~1800 schema symbols.
  if (path.startsWith("src/xdr/")) return "external";
  const override = FILE_OVERRIDES[path];
  if (override !== undefined) return override;
  for (const [prefix, bucket] of DIRECTORY_PREFIXES) {
    if (path.startsWith(prefix)) return bucket;
  }
  return "unmapped";
}

// TypeDoc 0.28 ReflectionKind numeric codes (the JSON model uses these).
const KIND_PROJECT = 1;
const KIND_MODULE = 2;
const KIND_NAMESPACE = 4;
const KIND_ENUM = 8;
const KIND_VARIABLE = 32;
const KIND_FUNCTION = 64;
const KIND_CLASS = 128;
const KIND_INTERFACE = 256;
const KIND_CONSTRUCTOR = 512;
const KIND_PROPERTY = 1024;
const KIND_METHOD = 2048;
const KIND_ACCESSOR = 262144;
const KIND_TYPE_ALIAS = 2097152;

const KIND_CALL_SIGNATURE = 4096;
const KIND_CONSTRUCTOR_SIGNATURE = 16384;

// Member kinds that we render as H3 sub-blocks under their parent
// class or interface.
const MEMBER_KINDS = new Set<number>([
  KIND_CONSTRUCTOR,
  KIND_PROPERTY,
  KIND_METHOD,
  KIND_ACCESSOR,
]);

const TARGET_KINDS = new Set<number>([
  KIND_ENUM,
  KIND_VARIABLE,
  KIND_FUNCTION,
  KIND_CLASS,
  KIND_INTERFACE,
  KIND_TYPE_ALIAS,
]);

const CONTAINER_KINDS = new Set<number>([
  KIND_PROJECT,
  KIND_MODULE,
  KIND_NAMESPACE,
]);

// === TypeDoc JSON-model shapes (subset used by the renderer) ===

type LiteralValue =
  string | number | boolean | null | { value: string; negative: boolean };

interface SummaryDisplayPart {
  kind: "text" | "code" | "inline-tag";
  text: string;
  tag?: string;
  // For `{@link}` parts TypeDoc emits either a numeric reflection id (when
  // it resolved the reference itself) or a string symbol path (when it could
  // not, e.g. an external name). Both forms have to resolve — see
  // `buildLinkResolver`.
  target?: string | number;
}

interface Comment {
  summary?: SummaryDisplayPart[];
  blockTags?: { tag: string; content?: SummaryDisplayPart[] }[];
}

type TDType =
  | { type: "intrinsic"; name: string }
  | { type: "literal"; value: LiteralValue }
  | {
      type: "reference";
      name: string;
      qualifiedName?: string;
      typeArguments?: TDType[];
    }
  | { type: "array"; elementType: TDType }
  | { type: "union"; types: TDType[] }
  | { type: "intersection"; types: TDType[] }
  | { type: "tuple"; elements?: TDType[] }
  | {
      type: "namedTupleMember";
      name: string;
      isOptional?: boolean;
      element: TDType;
    }
  | {
      type: "conditional";
      checkType: TDType;
      extendsType: TDType;
      trueType: TDType;
      falseType: TDType;
    }
  | { type: "indexedAccess"; indexType: TDType; objectType: TDType }
  | { type: "inferred"; name: string; constraint?: TDType }
  | {
      type: "mapped";
      parameter: string;
      parameterType: TDType;
      templateType: TDType;
      optionalModifier?: "+" | "-";
      readonlyModifier?: "+" | "-";
      nameType?: TDType;
    }
  | { type: "optional"; elementType: TDType }
  | { type: "predicate"; name: string; asserts: boolean; targetType?: TDType }
  | { type: "query"; queryType: TDType }
  | { type: "reflection"; declaration: Reflection }
  | { type: "rest"; elementType: TDType }
  | { type: "templateLiteral"; head: string; tail: [TDType, string][] }
  | {
      type: "typeOperator";
      operator: "keyof" | "unique" | "readonly";
      target: TDType;
    }
  | { type: "unknown"; name: string };

interface ReflectionFlags {
  isStatic?: boolean;
  isOptional?: boolean;
  isRest?: boolean;
  isReadonly?: boolean;
  isConst?: boolean;
  isPrivate?: boolean;
  isProtected?: boolean;
}

interface SourceLocation {
  fileName: string;
  line: number;
}

interface Reflection {
  id: number;
  name: string;
  kind: number;
  flags?: ReflectionFlags;
  sources?: SourceLocation[];
  children?: Reflection[];
  comment?: Comment;
  signatures?: Reflection[];
  parameters?: Reflection[];
  type?: TDType;
  extendedTypes?: TDType[];
  implementedTypes?: TDType[];
  typeParameters?: Reflection[];
  defaultValue?: string;
  varianceModifier?: "in" | "out" | "in out";
  default?: TDType;
  indexSignature?: Reflection;
  indexSignatures?: Reflection[];
  // Accessor reflections (kind 262144) carry getter/setter as
  // dedicated signature fields instead of `signatures[]`.
  getSignature?: Reflection;
  setSignature?: Reflection;
}

interface SymbolRecord {
  qname: string;
  kind: number;
  bucket: BucketName;
  sourceFilePath: string;
  sourceLine: number;
  refl: Reflection;
  // Public members of a class or interface, attached at walk time so
  // `renderSymbolBlock` can emit a class body declaration plus H3
  // sub-blocks per member. Empty/absent for non-class/interface kinds.
  members?: Reflection[];
}

interface UnmappedSymbol {
  qname: string;
  kind: number;
  sourceFilePath: string;
  sourceLine: number;
}

function collectPublicMembers(refl: Reflection): Reflection[] {
  return (refl.children ?? []).filter(
    (child) =>
      MEMBER_KINDS.has(child.kind) &&
      child.flags?.isPrivate !== true &&
      child.flags?.isProtected !== true,
  );
}

function walkReflection(
  refl: Reflection,
  path: string[],
  collected: SymbolRecord[],
  unmapped: UnmappedSymbol[],
): void {
  if (TARGET_KINDS.has(refl.kind)) {
    const qname =
      path.length > 0 ? `${path.join(".")}.${refl.name}` : refl.name;
    const source = refl.sources?.[0];
    const sourceFilePath = source?.fileName ?? "";
    const sourceLine = source?.line ?? 0;
    const route = bucketForPath(sourceFilePath);
    if (route === "external") {
      // Silently skip type augmentations from third-party packages
      // and generated XDR (already excluded via typedoc.json).
    } else if (route === "unmapped") {
      unmapped.push({ qname, kind: refl.kind, sourceFilePath, sourceLine });
    } else {
      const record: SymbolRecord = {
        qname,
        kind: refl.kind,
        bucket: route,
        sourceFilePath,
        sourceLine,
        refl,
      };
      if (refl.kind === KIND_CLASS || refl.kind === KIND_INTERFACE) {
        record.members = collectPublicMembers(refl);
      }
      collected.push(record);
    }
  }

  if (CONTAINER_KINDS.has(refl.kind)) {
    const childPath = refl.kind === KIND_PROJECT ? path : [...path, refl.name];
    for (const child of refl.children ?? []) {
      walkReflection(child, childPath, collected, unmapped);
    }
  }
}

// === Type AST rendering ===

// Wrap a subterm in parens when it would otherwise reparse incorrectly
// in an array/typeOperator/indexedAccess host context.
function needsParens(t: TDType): boolean {
  if (
    t.type === "union" ||
    t.type === "intersection" ||
    t.type === "conditional"
  ) {
    return true;
  }
  if (t.type === "reflection") {
    const sig = t.declaration.signatures?.[0];
    if (
      sig !== undefined &&
      (sig.kind === KIND_CALL_SIGNATURE ||
        sig.kind === KIND_CONSTRUCTOR_SIGNATURE)
    ) {
      return true;
    }
  }
  return false;
}

function renderTypeAtom(t: TDType): string {
  return needsParens(t) ? `(${renderType(t)})` : renderType(t);
}

function renderType(t: TDType): string {
  switch (t.type) {
    case "intrinsic":
      return t.name;
    case "literal":
      return renderLiteralValue(t.value);
    case "reference": {
      // TypeDoc prints the declared class name, but the package exports
      // `RpcServer` only as `rpc.Server`.
      const name = t.name === "RpcServer" ? "rpc.Server" : t.name;
      const args = t.typeArguments;
      if (args !== undefined && args.length > 0) {
        return `${name}<${args.map(renderType).join(", ")}>`;
      }
      return name;
    }
    case "array":
      return `${renderTypeAtom(t.elementType)}[]`;
    case "union":
      return t.types.map(renderTypeAtom).join(" | ");
    case "intersection":
      return t.types.map(renderTypeAtom).join(" & ");
    case "tuple":
      return `[${(t.elements ?? []).map(renderType).join(", ")}]`;
    case "namedTupleMember":
      return `${t.name}${t.isOptional === true ? "?" : ""}: ${renderType(t.element)}`;
    case "conditional":
      return `${renderTypeAtom(t.checkType)} extends ${renderTypeAtom(t.extendsType)} ? ${renderType(t.trueType)} : ${renderType(t.falseType)}`;
    case "indexedAccess":
      return `${renderTypeAtom(t.objectType)}[${renderType(t.indexType)}]`;
    case "inferred":
      return t.constraint !== undefined
        ? `infer ${t.name} extends ${renderType(t.constraint)}`
        : `infer ${t.name}`;
    case "mapped":
      return renderMappedType(t);
    case "optional":
      return `${renderType(t.elementType)}?`;
    case "predicate":
      return renderPredicateType(t);
    case "query":
      return `typeof ${renderType(t.queryType)}`;
    case "reflection":
      return renderReflectionType(t.declaration);
    case "rest":
      return `...${renderTypeAtom(t.elementType)}`;
    case "templateLiteral":
      return renderTemplateLiteralType(t);
    case "typeOperator":
      return `${t.operator} ${renderTypeAtom(t.target)}`;
    case "unknown":
      return t.name;
    default: {
      const exhaustive: never = t;
      void exhaustive;
      throw new Error(
        `Unhandled TypeDoc type kind: ${JSON.stringify(t).slice(0, 200)}`,
      );
    }
  }
}

function renderLiteralValue(value: LiteralValue): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "object" && "value" in value) {
    return `${value.negative ? "-" : ""}${value.value}n`;
  }
  throw new Error(`Unhandled literal value: ${JSON.stringify(value)}`);
}

function renderMappedType(t: {
  parameter: string;
  parameterType: TDType;
  templateType: TDType;
  optionalModifier?: "+" | "-";
  readonlyModifier?: "+" | "-";
  nameType?: TDType;
}): string {
  const readonlyMod =
    t.readonlyModifier === "+"
      ? "readonly "
      : t.readonlyModifier === "-"
        ? "-readonly "
        : "";
  const optMod =
    t.optionalModifier === "+" ? "?" : t.optionalModifier === "-" ? "-?" : "";
  const nameClause =
    t.nameType !== undefined ? ` as ${renderType(t.nameType)}` : "";
  return `{ ${readonlyMod}[${t.parameter} in ${renderType(t.parameterType)}${nameClause}]${optMod}: ${renderType(t.templateType)} }`;
}

function renderPredicateType(t: {
  name: string;
  asserts: boolean;
  targetType?: TDType;
}): string {
  if (t.asserts) {
    return t.targetType !== undefined
      ? `asserts ${t.name} is ${renderType(t.targetType)}`
      : `asserts ${t.name}`;
  }
  if (t.targetType !== undefined) {
    return `${t.name} is ${renderType(t.targetType)}`;
  }
  throw new Error(
    `Predicate type with no targetType and not asserts: ${t.name}`,
  );
}

function renderTemplateLiteralType(t: {
  head: string;
  tail: [TDType, string][];
}): string {
  let out = t.head;
  for (const [tt, suffix] of t.tail) {
    out += "${" + renderType(tt) + "}" + suffix;
  }
  return "`" + out + "`";
}

function renderReflectionType(decl: Reflection): string {
  const sig = decl.signatures?.[0];
  if (
    sig !== undefined &&
    (sig.kind === KIND_CALL_SIGNATURE ||
      sig.kind === KIND_CONSTRUCTOR_SIGNATURE)
  ) {
    const newPrefix = sig.kind === KIND_CONSTRUCTOR_SIGNATURE ? "new " : "";
    const tparams = renderTypeParameters(sig.typeParameters);
    const params = renderParameters(sig.parameters ?? []);
    const ret = sig.type !== undefined ? renderType(sig.type) : "unknown";
    return `${newPrefix}${tparams}(${params}) => ${ret}`;
  }
  // Object literal type: properties, methods, and (optionally) index sigs.
  const members: string[] = [];
  for (const child of decl.children ?? []) {
    if (child.signatures !== undefined && child.signatures.length > 0) {
      const childSig = child.signatures[0];
      const tparams = renderTypeParameters(childSig.typeParameters);
      const params = renderParameters(childSig.parameters ?? []);
      const ret =
        childSig.type !== undefined ? renderType(childSig.type) : "unknown";
      members.push(`${child.name}${tparams}(${params}): ${ret}`);
    } else if (child.type !== undefined) {
      const optional = child.flags?.isOptional === true ? "?" : "";
      const readonly = child.flags?.isReadonly === true ? "readonly " : "";
      members.push(
        `${readonly}${child.name}${optional}: ${renderType(child.type)}`,
      );
    }
  }
  const indexSigs =
    decl.indexSignatures ??
    (decl.indexSignature !== undefined ? [decl.indexSignature] : []);
  for (const idx of indexSigs) {
    const params = renderParameters(idx.parameters ?? []);
    const ret = idx.type !== undefined ? renderType(idx.type) : "unknown";
    members.push(`[${params}]: ${ret}`);
  }
  if (members.length === 0) return "{}";
  return `{ ${members.join("; ")} }`;
}

function renderTypeParameters(tps: Reflection[] | undefined): string {
  if (tps === undefined || tps.length === 0) return "";
  const parts = tps.map((tp) => {
    const variance =
      tp.varianceModifier !== undefined ? `${tp.varianceModifier} ` : "";
    const constraint =
      tp.type !== undefined ? ` extends ${renderType(tp.type)}` : "";
    const def = tp.default !== undefined ? ` = ${renderType(tp.default)}` : "";
    return `${variance}${tp.name}${constraint}${def}`;
  });
  return `<${parts.join(", ")}>`;
}

function renderParameters(params: Reflection[]): string {
  return params
    .map((p) => {
      const rest = p.flags?.isRest === true ? "..." : "";
      const optional = p.flags?.isOptional === true ? "?" : "";
      const typeStr = p.type !== undefined ? renderType(p.type) : "unknown";
      const defaultStr =
        p.defaultValue !== undefined ? ` = ${p.defaultValue}` : "";
      return `${rest}${p.name}${optional}: ${typeStr}${defaultStr}`;
    })
    .join(", ");
}

// === Per-symbol signature rendering ===

// Per-line declaration of a class/interface member, used inside the
// synthesized class/interface body. No trailing semicolon — caller adds.
function renderMemberDeclarationLine(m: Reflection): string {
  const isStatic = m.flags?.isStatic === true;
  const staticPrefix = isStatic ? "static " : "";

  if (m.kind === KIND_CONSTRUCTOR) {
    const sig = m.signatures?.[0];
    if (sig === undefined) {
      throw new Error(`Constructor reflection has no signatures`);
    }
    const params = renderParameters(sig.parameters ?? []);
    return `constructor(${params})`;
  }

  if (m.kind === KIND_PROPERTY) {
    const readonly = m.flags?.isReadonly === true ? "readonly " : "";
    const optional = m.flags?.isOptional === true ? "?" : "";
    const t = m.type !== undefined ? renderType(m.type) : "unknown";
    return `${staticPrefix}${readonly}${m.name}${optional}: ${t}`;
  }

  if (m.kind === KIND_METHOD) {
    const sig = m.signatures?.[0];
    if (sig === undefined) {
      throw new Error(`Method reflection ${m.name} has no signatures`);
    }
    const tparams = renderTypeParameters(sig.typeParameters);
    const params = renderParameters(sig.parameters ?? []);
    const ret = sig.type !== undefined ? renderType(sig.type) : "unknown";
    return `${staticPrefix}${m.name}${tparams}(${params}): ${ret}`;
  }

  if (m.kind === KIND_ACCESSOR) {
    // TypeDoc represents accessors as kind 262144 with getSignature
    // and/or setSignature sub-reflections. For the body declaration
    // we surface the accessor as a property; readonly when only a
    // getter exists.
    const getter = m.getSignature;
    const setter = m.setSignature;
    if (getter !== undefined) {
      const t = getter.type !== undefined ? renderType(getter.type) : "unknown";
      const readonly = setter === undefined ? "readonly " : "";
      return `${staticPrefix}${readonly}${m.name}: ${t}`;
    }
    if (setter !== undefined) {
      const param = setter.parameters?.[0];
      const t = param?.type !== undefined ? renderType(param.type) : "unknown";
      return `${staticPrefix}${m.name}: ${t}`;
    }
    throw new Error(
      `Accessor ${m.name} has neither getSignature nor setSignature`,
    );
  }

  throw new Error(
    `Unhandled member kind ${m.kind} for ${m.name} (expected constructor, property, method, or accessor)`,
  );
}

// Sort key for class/interface members. Primary order:
// constructor → static → instance properties → instance accessors →
// instance methods. Within each group, TypeDoc's emitted order is
// preserved (Array.prototype.sort is stable in modern V8).
function memberSortKey(m: Reflection): number {
  if (m.kind === KIND_CONSTRUCTOR) return 0;
  const isStatic = m.flags?.isStatic === true;
  if (isStatic) return 1;
  if (m.kind === KIND_PROPERTY) return 2;
  if (m.kind === KIND_ACCESSOR) return 3;
  if (m.kind === KIND_METHOD) return 4;
  return 5;
}

function sortMembers(members: Reflection[]): Reflection[] {
  return [...members].sort((a, b) => memberSortKey(a) - memberSortKey(b));
}

// Synthesize a full class declaration with all public members on
// individual lines inside the body. Used as the main code-fence
// content for an H2 class block.
function renderClassDeclaration(
  refl: Reflection,
  members: Reflection[],
): string {
  const tparams = renderTypeParameters(refl.typeParameters);
  const ext =
    refl.extendedTypes !== undefined && refl.extendedTypes.length > 0
      ? ` extends ${refl.extendedTypes.map(renderType).join(", ")}`
      : "";
  const impl =
    refl.implementedTypes !== undefined && refl.implementedTypes.length > 0
      ? ` implements ${refl.implementedTypes.map(renderType).join(", ")}`
      : "";
  const head = `class ${refl.name}${tparams}${ext}${impl}`;
  if (members.length === 0) return head;
  const lines = sortMembers(members).map(
    (m) => `  ${renderMemberDeclarationLine(m)};`,
  );
  return `${head} {\n${lines.join("\n")}\n}`;
}

function renderInterfaceDeclaration(
  refl: Reflection,
  members: Reflection[],
): string {
  const tparams = renderTypeParameters(refl.typeParameters);
  const ext =
    refl.extendedTypes !== undefined && refl.extendedTypes.length > 0
      ? ` extends ${refl.extendedTypes.map(renderType).join(", ")}`
      : "";
  const head = `interface ${refl.name}${tparams}${ext}`;
  if (members.length === 0) return head;
  const lines = sortMembers(members).map(
    (m) => `  ${renderMemberDeclarationLine(m)};`,
  );
  return `${head} {\n${lines.join("\n")}\n}`;
}

function renderSignature(refl: Reflection): string {
  switch (refl.kind) {
    case KIND_TYPE_ALIAS: {
      const tparams = renderTypeParameters(refl.typeParameters);
      const rhs =
        refl.type !== undefined
          ? renderType(refl.type)
          : refl.children !== undefined && refl.children.length > 0
            ? renderReflectionType(refl)
            : "unknown";
      return `type ${refl.name}${tparams} = ${rhs}`;
    }
    case KIND_FUNCTION: {
      const sig = refl.signatures?.[0];
      if (sig === undefined) {
        throw new Error(`Function reflection ${refl.name} has no signatures`);
      }
      const tparams = renderTypeParameters(sig.typeParameters);
      const params = renderParameters(sig.parameters ?? []);
      const ret = sig.type !== undefined ? renderType(sig.type) : "unknown";
      return `${refl.name}${tparams}(${params}): ${ret}`;
    }
    case KIND_VARIABLE: {
      const t = refl.type !== undefined ? renderType(refl.type) : "unknown";
      return `const ${refl.name}: ${t}`;
    }
    case KIND_ENUM:
      return `enum ${refl.name}`;
  }
  throw new Error(
    `renderSignature: unexpected kind ${refl.kind} for ${refl.name} (classes/interfaces use renderClassDeclaration/renderInterfaceDeclaration)`,
  );
}

// === Summary rendering ===

// Heading ids must match exactly what Starlight emits on the rendered
// pages, since `{@link}` resolution links to those anchors. Starlight
// (via Astro) derives them with `github-slugger`, which also appends
// `-1`/`-2` suffixes to disambiguate repeated headings within a page.
// We therefore slug with the same library, feeding each page's headings
// through a fresh `GithubSlugger` in document order so the dedup
// suffixes line up. A naive per-string slugifier cannot reproduce the
// suffixing and silently mislinks the second of any duplicate heading
// (e.g. two `accountResponse.account_id` headings) — see
// `validateAnchors` and `buildLinkResolver`.

interface RenderedFile {
  slug: string;
  content: string;
}

// Post-render guard: every intra-page (`#anchor`) and cross-file
// (`./slug.md#anchor`) markdown link must point at a heading that
// actually exists. Heading ids are derived with `github-slugger` — the
// same library Starlight uses — so they match the ids the rendered pages
// emit. This catches stale or mistyped anchors — e.g. JSDoc links written
// against an older anchor scheme — before they ship as dead links. Fails
// the build on any miss, consistent with the unmapped-symbol gate in
// `main()`. External (`http(s):`/`mailto:`) links and non-`.md` relative
// paths are out of scope and skipped.
function validateAnchors(files: RenderedFile[]): void {
  // Strip fenced code blocks first: a ```ts``` declaration is not a
  // heading, and signatures must never be scanned for links.
  const stripFences = (content: string): string =>
    content.replace(/```[\s\S]*?```/g, "");

  const anchorsBySlug = new Map<string, Set<string>>();
  for (const { slug, content } of files) {
    // Fresh slugger per page, fed headings in document order, so the
    // computed ids (including `-1`/`-2` dedup suffixes) match Starlight's.
    const slugger = new GithubSlugger();
    const ids = new Set<string>();
    for (const m of stripFences(content).matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
      ids.add(slugger.slug(m[1]));
    }
    anchorsBySlug.set(slug, ids);
  }

  const problems: string[] = [];
  for (const { slug, content } of files) {
    for (const m of stripFences(content).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const url = m[1].trim();
      if (/^(https?:|mailto:)/.test(url)) continue;

      if (url.startsWith("#")) {
        const anchor = url.slice(1);
        if (anchorsBySlug.get(slug)?.has(anchor) !== true) {
          problems.push(
            `${slug}.md: ${m[0]} → no heading with id "#${anchor}" on this page`,
          );
        }
        continue;
      }

      // Both shapes a cross-file reference link can take: the root-absolute
      // `/reference/<slug>/#anchor` this generator emits, and a relative
      // `<slug>.md#anchor`. The relative form is not emitted any more but is
      // still matched so a hand-written one cannot slip past unvalidated.
      const cross = url.match(
        /^(?:\/reference\/([\w-]+)\/?|\.?\/?([\w-]+)\.md)(?:#(.+))?$/,
      );
      if (cross !== null) {
        const targetSlug = cross[1] ?? cross[2];
        const targetAnchor = cross[3];
        const targetIds = anchorsBySlug.get(targetSlug);
        if (targetIds === undefined) {
          problems.push(
            `${slug}.md: ${m[0]} → links to unknown file "${targetSlug}.md"`,
          );
        } else if (targetAnchor !== undefined && !targetIds.has(targetAnchor)) {
          problems.push(
            `${slug}.md: ${m[0]} → no heading with id "#${targetAnchor}" in ${targetSlug}.md`,
          );
        }
      }
    }
  }

  if (problems.length > 0) {
    console.error(
      `[error] ${problems.length} dead anchor link(s) in generated reference docs:`,
    );
    for (const p of problems) {
      console.error(`  [dead-anchor] ${p}`);
    }
    process.exit(1);
  }
}

interface ResolvedLink {
  bucket: BucketName;
  slug: string;
  anchor: string;
}

interface LinkResolver {
  resolve(
    target: string | number,
    currentBucket: BucketName,
  ): string | undefined;
}

function buildLinkResolver(records: SymbolRecord[]): LinkResolver {
  const map = new Map<string, ResolvedLink>();
  // Reflection id → link, for `{@link}` parts TypeDoc already resolved to an
  // id rather than a name. Without this every such reference falls back to
  // plain inline code, which is most of them.
  const byId = new Map<number, ResolvedLink>();

  // Group by bucket (one rendered file per bucket) so each file gets its
  // own slugger and dedup namespace.
  const byBucket = new Map<BucketName, SymbolRecord[]>();
  for (const record of records) {
    const list = byBucket.get(record.bucket);
    if (list === undefined) byBucket.set(record.bucket, [record]);
    else list.push(record);
  }

  for (const [bucket, bucketRecords] of byBucket) {
    const slug = BUCKET_TO_SLUG[bucket];
    // Replay the file's headings in the exact order `renderFile` emits
    // them, slugging each through one GithubSlugger so anchors — and any
    // `-1`/`-2` dedup suffixes — match the rendered page.
    const slugger = new GithubSlugger();
    slugger.slug(bucket); // the leading `# <bucket>` page heading

    const register = (record: SymbolRecord): void => {
      // Each anchor is slugged exactly once and the resulting link shared
      // between both indexes: `slugger.slug` is stateful (it appends
      // `-1`/`-2` on repeats), so slugging twice would desync the anchors
      // from what `renderFile` emits.
      const link: ResolvedLink = {
        bucket,
        slug,
        anchor: slugger.slug(record.qname),
      };
      map.set(record.qname, link);
      byId.set(record.refl.id, link);
      for (const m of sortMembers(record.members ?? [])) {
        const memberQname = `${record.qname}.${m.name}`;
        const headingText = memberHeadingText(m, record.refl.name);
        const memberLink: ResolvedLink = {
          bucket,
          slug,
          anchor: slugger.slug(headingText),
        };
        map.set(memberQname, memberLink);
        byId.set(m.id, memberLink);
      }
    };

    const { primary, types } = partitionSymbols(bucketRecords);
    for (const record of primary) register(record);
    if (types.length > 0) {
      slugger.slug("Types"); // the `## Types` section divider
      for (const record of types) register(record);
    }
  }

  return {
    resolve(target, currentBucket) {
      const entry =
        typeof target === "number" ? byId.get(target) : map.get(target);
      if (entry === undefined) return undefined;
      // Same-file links keep the relative path empty; cross-file links
      // emit `./<slug>.md#<anchor>` so raw markdown viewers (e.g. plain
      // GitHub view) follow the link to the right file regardless of
      // any specific docs-platform URL scheme.
      const anchor = `#${entry.anchor}`;
      // Cross-file links must be root-absolute (`/reference/<slug>/#anchor`),
      // matching the form the authored guides use. A relative `./<slug>.md`
      // link breaks on the built site — Astro does not rewrite it — and
      // `build-llms.ts` rejects that shape outright.
      return entry.bucket === currentBucket
        ? anchor
        : `/reference/${entry.slug}/${anchor}`;
    },
  };
}

// Module-level state set during the rendering pass so renderSummary
// can resolve `{@link}` parts without threading the resolver through
// every render-function signature. Cleared after the pass for safety.
let currentLinkResolver: LinkResolver | undefined;
let currentRenderBucket: BucketName | undefined;

// A single chainable method of a call builder, ready to render as one
// compact bullet at a `Server.*` usage site.
interface ChainableMethod {
  signature: string;
  summary: string;
}

// Module-level map of call-builder class name → its public chainable
// methods, populated by `buildCallBuilderMembers` before rendering.
// Module-level for the same reason as `currentLinkResolver`: it is read
// from deep inside `renderMemberBlock` and threading it through every
// caller would touch unrelated signatures. Cleared after the pass.
let currentBuilderMembers: Map<string, ChainableMethod[]> | undefined;

// Match `{@link Target}` or `{@link Target | display}` — used to
// recover link references that TypeDoc emitted as code parts because
// the source TSDoc wrapped them in backticks. The captured groups are
// (target, optionalDisplay).
const BACKTICKED_LINK_RE =
  /^`?\{@(?:link|linkcode|linkplain)\s+([^}|]+?)(?:\s*\|\s*([^}]+?))?\s*\}`?$/;

function resolveLinkPart(target: string | number, display: string): string {
  if (currentLinkResolver !== undefined && currentRenderBucket !== undefined) {
    const url = currentLinkResolver.resolve(target, currentRenderBucket);
    if (url !== undefined) {
      return `[\`${display}\`](${url})`;
    }
  }
  // Unresolved: render as inline code so the reference at least
  // visually distinguishes itself from prose, even without a link.
  return `\`${display}\``;
}

function renderSummary(parts: SummaryDisplayPart[] | undefined): string {
  if (parts === undefined || parts.length === 0) return "";
  return parts
    .map((p) => {
      if (p.kind === "text") return p.text;
      if (p.kind === "code") {
        // Recovery for source TSDoc that wraps `{@link Foo}` in
        // backticks. TypeDoc emits the whole thing as a single `code`
        // part instead of an `inline-tag`, so we re-parse it here and
        // resolve to a styled markdown link if we can.
        const m = BACKTICKED_LINK_RE.exec(p.text);
        if (m !== null) {
          const target = m[1].trim();
          const display = (m[2] ?? m[1]).trim();
          return resolveLinkPart(target, display);
        }
        return p.text;
      }
      if (p.kind === "inline-tag") {
        if (p.tag === undefined) {
          throw new Error(
            `Inline tag part missing tag: ${JSON.stringify(p).slice(0, 200)}`,
          );
        }
        if (
          p.tag === "@link" ||
          p.tag === "@linkcode" ||
          p.tag === "@linkplain"
        ) {
          // `{@link Foo | display}` parts arrive with `text` already
          // resolved to the display text by TypeDoc; `target` carries
          // the symbol path or reflection id. Resolve on `target` and
          // display `text` — never fall back to `text` for resolution
          // when a target is present, since for the piped form it holds
          // the display string rather than the symbol.
          const target = p.target;
          return resolveLinkPart(target ?? p.text, p.text);
        }
        return `{${p.tag} ${p.text}}`;
      }
      throw new Error(
        `Unhandled summary part kind: ${JSON.stringify(p).slice(0, 200)}`,
      );
    })
    .join("")
    .trim();
}

function findComment(refl: Reflection): Comment | undefined {
  return refl.comment ?? refl.signatures?.[0]?.comment;
}

// === Block-tag extraction and section rendering ===

interface ExtractedTags {
  deprecated?: SummaryDisplayPart[];
  returns?: SummaryDisplayPart[];
  warning?: SummaryDisplayPart[];
  remarks?: SummaryDisplayPart[];
  throws: SummaryDisplayPart[][];
  examples: SummaryDisplayPart[][];
  see: SummaryDisplayPart[][];
}

function extractTags(comment: Comment | undefined): ExtractedTags {
  const tags: ExtractedTags = { throws: [], examples: [], see: [] };
  if (comment === undefined) return tags;
  for (const bt of comment.blockTags ?? []) {
    const content = bt.content ?? [];
    if (bt.tag === "@deprecated") tags.deprecated = content;
    else if (bt.tag === "@remarks") tags.remarks = content;
    else if (bt.tag === "@returns") tags.returns = content;
    else if (bt.tag === "@warning") tags.warning = content;
    else if (bt.tag === "@throws") tags.throws.push(content);
    else if (bt.tag === "@example") tags.examples.push(content);
    else if (bt.tag === "@see") tags.see.push(content);
  }
  return tags;
}

function renderDeprecatedParagraph(
  content: SummaryDisplayPart[] | undefined,
): string {
  if (content === undefined) return "";
  const desc = renderSummary(content);
  return desc.length > 0 ? `**Deprecated.** ${desc}` : "**Deprecated.**";
}

// Stripe-style parameter rendering: bullet per param with bold name,
// code-spanned type, required/optional indicator, and prose
// description from `@param` if present. Multi-line descriptions
// (e.g. with embedded sub-bullets describing object fields) are
// re-indented so nested markdown still parses as a continuation of
// the param's bullet.
function renderParametersSection(sig: Reflection | undefined): string {
  const params = sig?.parameters ?? [];
  if (params.length === 0) return "";
  const bullets: string[] = [];
  for (const p of params) {
    const rest = p.flags?.isRest === true ? "..." : "";
    const optional =
      p.flags?.isOptional === true || p.defaultValue !== undefined;
    const requiredTag = optional ? "optional" : "required";
    const typeStr = p.type !== undefined ? renderType(p.type) : "unknown";
    const defaultStr =
      p.defaultValue !== undefined ? ` (default: \`${p.defaultValue}\`)` : "";
    const desc = renderSummary(p.comment?.summary);
    const head = `- **\`${rest}${p.name}\`** — \`${typeStr}\` (${requiredTag})${defaultStr}`;
    if (desc.length === 0) {
      bullets.push(head);
    } else {
      const indented = desc
        .split("\n")
        .map((line, i) => (i === 0 ? line : `  ${line}`))
        .join("\n");
      bullets.push(`${head} — ${indented}`);
    }
  }
  return `**Parameters**\n\n${bullets.join("\n")}`;
}

function renderReturnsSection(
  content: SummaryDisplayPart[] | undefined,
): string {
  if (content === undefined) return "";
  const desc = renderSummary(content);
  if (desc.length === 0) return "";
  return `**Returns**\n\n${desc}`;
}

function renderThrowsSection(contents: SummaryDisplayPart[][]): string {
  const bullets: string[] = [];
  for (const c of contents) {
    const desc = renderSummary(c);
    if (desc.length === 0) continue;
    bullets.push(`- ${desc}`);
  }
  if (bullets.length === 0) return "";
  return `**Throws**\n\n${bullets.join("\n")}`;
}

// TypeDoc emits the entire `@example` fence as a single `code`-kind
// summary part. When the source omits the language tag, prepend `ts`
// so the rendered markdown highlights as TypeScript.
function ensureExampleLanguageHint(text: string): string {
  return text.replace(/^```\n/, "```ts\n");
}

function renderExamplesSection(contents: SummaryDisplayPart[][]): string {
  const blocks: string[] = [];
  for (const c of contents) {
    const text = renderSummary(c);
    if (text.length === 0) continue;
    blocks.push(`**Example**\n\n${ensureExampleLanguageHint(text)}`);
  }
  return blocks.join("\n\n");
}

function renderSeeSection(contents: SummaryDisplayPart[][]): string {
  const bullets: string[] = [];
  for (const c of contents) {
    const desc = renderSummary(c);
    if (desc.length === 0) continue;
    bullets.push(`- ${desc}`);
  }
  if (bullets.length === 0) return "";
  return `**See also**\n\n${bullets.join("\n")}`;
}

function renderWarningSection(
  content: SummaryDisplayPart[] | undefined,
): string {
  if (content === undefined) return "";
  const desc = renderSummary(content);
  if (desc.length === 0) return "";
  return `**Warning**\n\n${desc}`;
}

// === Per-symbol block ===

// H3 heading text (without the `### ` prefix or backtick wrappers)
// for a class/interface member. Used both for emitting the heading
// and for computing its anchor slug for `{@link}` resolution.
// Conveys static vs instance via heading shape (no separate `static`
// indicator):
//   - constructor:           `new ClassName(args)`
//   - static method:         `ClassName.method(args)`
//   - static property:       `ClassName.prop`
//   - instance method:       `instance.method(args)` (lower-cased ClassName)
//   - instance property:     `instance.prop`
function memberHeadingText(m: Reflection, parentName: string): string {
  const isStatic = m.flags?.isStatic === true;
  const instanceReceiver =
    parentName.charAt(0).toLowerCase() + parentName.slice(1);

  if (m.kind === KIND_CONSTRUCTOR) {
    const sig = m.signatures?.[0];
    const paramNames = (sig?.parameters ?? []).map((p) => p.name).join(", ");
    return `new ${parentName}(${paramNames})`;
  }

  if (m.kind === KIND_PROPERTY || m.kind === KIND_ACCESSOR) {
    const receiver = isStatic ? parentName : instanceReceiver;
    return `${receiver}.${m.name}`;
  }

  if (m.kind === KIND_METHOD) {
    const receiver = isStatic ? parentName : instanceReceiver;
    const sig = m.signatures?.[0];
    const paramNames = (sig?.parameters ?? []).map((p) => p.name).join(", ");
    return `${receiver}.${m.name}(${paramNames})`;
  }

  throw new Error(`memberHeadingText: unhandled kind ${m.kind} for ${m.name}`);
}

function renderMemberHeading(
  m: Reflection,
  parentName: string,
  level: number,
): string {
  return `${"#".repeat(level)} \`${memberHeadingText(m, parentName)}\``;
}

// Collapse a multi-line/multi-sentence summary down to its first
// sentence for the compact one-line bullets used in the chainable-method
// list. Falls back to the whole (whitespace-collapsed) string when no
// sentence terminator is found.
function firstSentence(text: string): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  const match = collapsed.match(/^(.*?[.!?])(?:\s|$)/);
  return match !== null ? match[1] : collapsed;
}

// Render a call builder's public methods as a compact `**Chainable
// methods**` list, one bullet per method. Used to surface the fluent API
// (forAccount, cursor, limit, call, stream, …) at each `Server.*` method
// that returns the builder, so the builders need not be documented as
// standalone symbols.
function renderChainableMethods(methods: ChainableMethod[]): string {
  const bullets = methods.map((m) =>
    m.summary.length > 0
      ? `- \`${m.signature}\` — ${m.summary}`
      : `- \`${m.signature}\``,
  );
  return `**Chainable methods**\n\n${bullets.join("\n")}`;
}

// A property written as an assignment of a function (e.g.
// `static pathPaymentStrictReceive = ops.pathPaymentStrictReceive` on
// the Operation class) is classified by TypeDoc as a property (kind
// 1024) whose `type` is a function reflection. The real comment,
// parameters, and return type live on that nested call signature, not
// on the property reflection itself. Return it so these members render
// with the same detail as the methods they effectively are.
function functionValuedPropertySignature(
  m: Reflection,
): Reflection | undefined {
  if (m.kind !== KIND_PROPERTY) return undefined;
  if (m.type?.type !== "reflection") return undefined;
  return m.type.declaration.signatures?.[0];
}

// One H3 sub-block per public member: heading, summary, ts code fence
// of the member's own signature, params/returns/throws/examples
// sections, source link.
function renderMemberBlock(
  m: Reflection,
  parentName: string,
  sourceRef: string,
  headingLevel: number,
): string {
  const heading = renderMemberHeading(m, parentName, headingLevel);

  const fnPropSig = functionValuedPropertySignature(m);

  // Comment lives on the member directly for properties, on the
  // first signature for callable members, and on the nested call
  // signature for function-valued properties.
  const comment =
    m.comment ??
    m.signatures?.[0]?.comment ??
    fnPropSig?.comment ??
    m.getSignature?.comment ??
    m.setSignature?.comment;
  const tags = extractTags(comment);

  const deprecated = renderDeprecatedParagraph(tags.deprecated);
  const summary = renderSummary(comment?.summary);
  const fence = `\`\`\`ts\n${renderMemberDeclarationLine(m)};\n\`\`\``;

  // For callable members, use signatures[0] for params/returns. For
  // function-valued properties, use the nested call signature. For
  // accessors, use getSignature for return-shape.
  const callable = m.signatures?.[0] ?? fnPropSig ?? m.getSignature;
  const params =
    callable !== undefined ? renderParametersSection(callable) : "";
  const returnsTag =
    tags.returns ??
    callable?.comment?.blockTags?.find((t) => t.tag === "@returns")?.content;
  const returns = renderReturnsSection(returnsTag);
  const throwsSection = renderThrowsSection(tags.throws);
  const examples = renderExamplesSection(tags.examples);
  const see = renderSeeSection(tags.see);
  const warning = renderWarningSection(tags.warning);

  // When this member returns a call builder (e.g. Server.operations()
  // returns OperationCallBuilder), inline that builder's fluent API here
  // rather than documenting the builder as a standalone symbol.
  const returnTypeName =
    callable?.type?.type === "reference" ? callable.type.name : undefined;
  const chainableMethods =
    returnTypeName !== undefined
      ? currentBuilderMembers?.get(returnTypeName)
      : undefined;
  const chainable =
    chainableMethods !== undefined && chainableMethods.length > 0
      ? renderChainableMethods(chainableMethods)
      : "";

  const memberSource = m.sources?.[0];
  const sourceLink =
    memberSource !== undefined
      ? `**Source:** [${memberSource.fileName}:${memberSource.line}](https://github.com/${REPO_SLUG}/blob/${sourceRef}/${memberSource.fileName}#L${memberSource.line})`
      : "";

  const sections = [
    heading,
    deprecated,
    summary,
    renderSummary(tags.remarks),
    fence,
    params,
    returns,
    throwsSection,
    examples,
    see,
    warning,
    chainable,
    sourceLink,
  ];
  return sections.filter((s) => s.length > 0).join("\n\n");
}

function renderSymbolBlock(
  record: SymbolRecord,
  sourceRef: string,
  headingLevel = 2,
): string {
  try {
    const comment = findComment(record.refl);
    const tags = extractTags(comment);

    const heading = `${"#".repeat(headingLevel)} ${record.qname}`;
    const deprecated = renderDeprecatedParagraph(tags.deprecated);
    const summary = renderSummary(comment?.summary);

    // Class/interface get a synthesized full-body declaration in the
    // code fence; everything else uses renderSignature.
    const isClassLike =
      record.kind === KIND_CLASS || record.kind === KIND_INTERFACE;
    const decl = isClassLike
      ? record.kind === KIND_CLASS
        ? renderClassDeclaration(record.refl, record.members ?? [])
        : renderInterfaceDeclaration(record.refl, record.members ?? [])
      : renderSignature(record.refl);
    const fence = `\`\`\`ts\n${decl}\n\`\`\``;

    // Top-level params/returns only apply to function-like top-level
    // symbols. For classes/interfaces, those sections live on the
    // per-member H3 blocks instead.
    const params = isClassLike
      ? ""
      : renderParametersSection(record.refl.signatures?.[0]);
    const returns = isClassLike ? "" : renderReturnsSection(tags.returns);
    const throwsSection = isClassLike ? "" : renderThrowsSection(tags.throws);

    const examples = renderExamplesSection(tags.examples);
    const see = renderSeeSection(tags.see);
    const warning = renderWarningSection(tags.warning);
    const sourceLink = `**Source:** [${record.sourceFilePath}:${record.sourceLine}](https://github.com/${REPO_SLUG}/blob/${sourceRef}/${record.sourceFilePath}#L${record.sourceLine})`;

    const memberBlocks = isClassLike
      ? sortMembers(record.members ?? []).map((m) =>
          renderMemberBlock(m, record.refl.name, sourceRef, headingLevel + 1),
        )
      : [];

    const sections = [
      heading,
      deprecated,
      summary,
      renderSummary(tags.remarks),
      fence,
      params,
      returns,
      throwsSection,
      examples,
      see,
      warning,
      sourceLink,
      ...memberBlocks,
    ];
    return sections.filter((s) => s.length > 0).join("\n\n");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to render symbol ${record.qname} at ${record.sourceFilePath}:${record.sourceLine}: ${msg}`,
    );
  }
}

// === File rendering ===

function compareSymbols(a: SymbolRecord, b: SymbolRecord): number {
  if (a.qname !== b.qname) return a.qname < b.qname ? -1 : 1;
  if (a.sourceFilePath !== b.sourceFilePath) {
    return a.sourceFilePath < b.sourceFilePath ? -1 : 1;
  }
  return a.sourceLine - b.sourceLine;
}

// Split a file's symbols into the primary API and the type declarations
// that render under `## Types`, each sorted into emission order. Shared by
// `renderFile` (which renders them) and `buildLinkResolver` (which slugs
// them) so the two never drift in ordering — a drift would desync the
// dedup suffixes between the rendered ids and the `{@link}` anchors.
function partitionSymbols(symbols: SymbolRecord[]): {
  primary: SymbolRecord[];
  types: SymbolRecord[];
} {
  const isTypeDeclaration = (kind: number): boolean =>
    kind === KIND_TYPE_ALIAS || kind === KIND_INTERFACE || kind === KIND_ENUM;
  const sorted = [...symbols].sort(compareSymbols);
  return {
    primary: sorted.filter((s) => !isTypeDeclaration(s.kind)),
    types: sorted.filter((s) => isTypeDeclaration(s.kind)),
  };
}

function renderFile(
  bucketName: BucketName,
  symbols: SymbolRecord[],
  sourceRef: string,
): string {
  const header = [
    "---",
    `title: ${bucketName}`,
    `description: ${BUCKET_DESCRIPTIONS[bucketName]}`,
    "---",
    "",
    `# ${bucketName}`,
  ].join("\n");
  if (symbols.length === 0) {
    return `${header}\n`;
  }
  // Set the current bucket so `renderSummary` can decide same-file vs
  // cross-file `{@link}` resolution. Cleared in `main()` after all
  // files render.
  currentRenderBucket = bucketName;

  // Type declarations (aliases, interfaces, enums) dominate page length,
  // so they are grouped under a single `## Types` section instead of
  // sitting alongside the primary API (classes, functions, variables).
  // The grouped symbols render one heading level deeper (### / ####) so
  // they nest under `## Types`. Heading *text* is unchanged, so heading
  // slugs — and therefore existing deep links and `{@link}` anchors —
  // are preserved.
  const { primary, types } = partitionSymbols(symbols);

  const parts = primary.map((s) => renderSymbolBlock(s, sourceRef));
  if (types.length > 0) {
    parts.push("## Types");
    for (const s of types) parts.push(renderSymbolBlock(s, sourceRef, 3));
  }
  const blocks = parts.join("\n\n");
  return `${header}\n\n${blocks}\n`;
}

// Recover the public members of the Horizon builders (every class that
// extends `CallBuilder` — the `*CallBuilder` query builders plus
// `FriendbotBuilder`) via a second, self-contained typedoc pass over just
// their source files. These classes are not part of the package's public
// exports, so the main pass (which walks exports from src/index.ts) never
// sees them. We use a dedicated options file via `--options` so this pass
// ignores the project typedoc.json entirely and cannot disturb the main
// api.json or the committed docs/ output. Validation is relaxed because the
// builders' `{@link Horizon.Server.x}` cross-references don't resolve in
// isolation and would otherwise trip `treatWarningsAsErrors`.
function buildCallBuilderMembers(): Map<string, ChainableMethod[]> {
  // This pass renders summaries from its own typedoc run, whose reflection
  // ids are a different id space that overlaps api.json's. If the resolver
  // were already built, `renderSummary` would resolve those ids against the
  // main pass and silently emit links to unrelated symbols (id 2 here is
  // `AccountCallBuilder`; in api.json it is `captureStackTrace`). Callers
  // must run this before `currentLinkResolver` is assigned.
  if (currentLinkResolver !== undefined) {
    throw new Error(
      "buildCallBuilderMembers must run before the link resolver is built: " +
        "its reflection ids come from a separate typedoc pass and would " +
        "resolve against the wrong symbols.",
    );
  }

  const horizonDir = join(REPO_ROOT, "src/horizon");
  // `*_builder.ts` covers both the `*_call_builder.ts` query builders and
  // `friendbot_builder.ts`; `Server.friendbot()` returns a FriendbotBuilder
  // whose inherited `.call()` is how the request is actually submitted.
  // Absolute paths: typedoc resolves relative paths in an `--options` file
  // against that file's directory (tmp/typedoc-json/), not the cwd.
  const entryPoints = readdirSync(horizonDir)
    .filter((f) => f.endsWith("_builder.ts"))
    .sort()
    .map((f) => join(horizonDir, f));

  const options = {
    entryPoints,
    entryPointStrategy: "resolve",
    tsconfig: join(REPO_ROOT, "tsconfig.json"),
    json: CALL_BUILDER_JSON,
    // Keep HTML emission inside the gitignored tmp dir; without an
    // explicit `out`, typedoc would default to ./docs and clobber the
    // committed content collection.
    out: join(REPO_ROOT, "tmp/typedoc-json/call-builders-html"),
    treatWarningsAsErrors: false,
    validation: {
      invalidLink: false,
      notExported: false,
      notDocumented: false,
    },
    skipErrorChecking: true,
  };
  mkdirSync(dirname(CALL_BUILDER_OPTIONS), { recursive: true });
  writeFileSync(CALL_BUILDER_OPTIONS, JSON.stringify(options, null, 2), "utf8");

  console.log("Running secondary typedoc pass for call builders...");
  execSync(`pnpm exec typedoc --options ${CALL_BUILDER_OPTIONS}`, {
    stdio: "inherit",
    cwd: REPO_ROOT,
  });

  const project = JSON.parse(
    readFileSync(CALL_BUILDER_JSON, "utf8"),
  ) as Reflection;
  // Capture every class that extends `CallBuilder` (its subclasses carry an
  // `extendedTypes` reference to it; the base class itself does not and is
  // skipped — it is never a documented method's return type). Keying on the
  // base relationship rather than a `*CallBuilder` name also picks up
  // FriendbotBuilder.
  const extendsCallBuilder = (refl: Reflection): boolean =>
    (refl.extendedTypes ?? []).some(
      (t) => t.type === "reference" && t.name === "CallBuilder",
    );
  const map = new Map<string, ChainableMethod[]>();
  const visit = (refl: Reflection): void => {
    if (refl.kind === KIND_CLASS && extendsCallBuilder(refl)) {
      const methods = collectPublicMembers(refl)
        .filter((member) => member.kind === KIND_METHOD)
        .map((member) => ({
          signature: renderMemberDeclarationLine(member),
          summary: firstSentence(renderSummary(findComment(member)?.summary)),
        }));
      map.set(refl.name, methods);
    }
    for (const child of refl.children ?? []) visit(child);
  };
  visit(project);
  return map;
}

function main(): void {
  console.log("Running typedoc to refresh api.json...");
  execSync("pnpm exec typedoc", { stdio: "inherit", cwd: REPO_ROOT });

  currentBuilderMembers = buildCallBuilderMembers();

  const pkg = JSON.parse(
    readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
  ) as { version: string };
  console.log(
    `Building reference docs: SDK v${pkg.version} with source ref '${DOCS_SOURCE_REF}'`,
  );

  const project = JSON.parse(readFileSync(TYPEDOC_JSON, "utf8")) as Reflection;

  const collected: SymbolRecord[] = [];
  const unmapped: UnmappedSymbol[] = [];
  walkReflection(project, [], collected, unmapped);

  if (unmapped.length > 0) {
    console.error(
      `[error] ${unmapped.length} target-kind symbol(s) live in src/ but match no FILE_OVERRIDES or DIRECTORY_PREFIXES rule:`,
    );
    for (const u of unmapped) {
      console.error(
        `  [unmapped] ${u.qname} at ${u.sourceFilePath}:${u.sourceLine}: add a routing rule in scripts/build-docs.ts.`,
      );
    }
    process.exit(1);
  }

  const byBucket = new Map<BucketName, SymbolRecord[]>(
    (Object.keys(BUCKET_TO_SLUG) as BucketName[]).map((b) => [b, []]),
  );
  for (const r of collected) {
    const list = byBucket.get(r.bucket);
    if (list === undefined) {
      throw new Error(
        `Internal: missing bucket for "${r.bucket}" — pre-population gap`,
      );
    }
    list.push(r);
  }

  // Build the qname → bucket/anchor map after collection so that
  // `{@link Foo}` references in any TSDoc summary can resolve to a
  // relative markdown URL during rendering. Set as module-level state
  // since renderSummary is called transitively from many sites and
  // threading the resolver as a parameter would touch every layer.
  currentLinkResolver = buildLinkResolver(collected);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const rendered: RenderedFile[] = [];
  let totalSymbols = 0;
  for (const [bucket, slug] of Object.entries(BUCKET_TO_SLUG) as [
    BucketName,
    string,
  ][]) {
    const list = byBucket.get(bucket);
    if (list === undefined) {
      throw new Error(`Internal: bucket "${bucket}" not pre-populated`);
    }
    const content = renderFile(bucket, list, DOCS_SOURCE_REF);
    rendered.push({ slug, content });
    console.log(`  ${slug}.md: ${list.length} symbol(s)`);
    totalSymbols += list.length;
  }

  // Guard before writing: a dead intra-page or cross-file anchor must
  // fail the build rather than ship (mirrors the unmapped-symbol gate
  // above). Only write once every link is known to resolve.
  validateAnchors(rendered);
  for (const { slug, content } of rendered) {
    writeFileSync(join(OUTPUT_DIR, `${slug}.md`), content, "utf8");
  }
  currentLinkResolver = undefined;
  currentRenderBucket = undefined;
  currentBuilderMembers = undefined;
  console.log(
    `Wrote ${rendered.length} reference files (${totalSymbols} symbols) to ${OUTPUT_DIR}.`,
  );
}

main();

import { nameKey, type Expr, type Statement } from '../parser/ast';
import type { Cst } from '../parser/cst';
import {
  definitionShape,
  differentialSpans,
  settleHeads,
  type DefinitionHead,
  type DefinitionShape,
} from '../parser/definitions';
import { MathError } from '../parser/errors';
import { parseLatex } from '../parser/parser';
import {
  displayName,
  resolveRow,
  type ImplicitVariables,
  type NameOccurrence,
  type ResolveOptions,
  type Rewrite,
} from '../parser/resolve';
import {
  functionOption,
  interpretationKey,
  interpretations,
  meaningOf,
} from '../registries/interpretations';
import { builtinFunctions } from '../registries/builtins/functions';
import { isUnitSymbol } from './units';
import { SymbolTable, type SymbolInfo } from '../parser/symbols';
import { ANS, OUT, createBuiltinScope } from './builtinScope';
import { children } from './walk';

/**
 * Document-level static analysis: parse every row, find definitions, build the symbol table,
 * resolve every row against it. Pure and synchronous; the engine calls it on each edit.
 */

export interface RowInput {
  id: string;
  latex: string;
}

export interface RowAnalysis {
  id: string;
  latex: string;
  cst: Cst | null;
  /** Null when the row has an error. */
  statement: Statement | null;
  error: MathError | null;
  /** Symbol key this row defines (a sequence's base cases define the same key as its rule). */
  defines: string | null;
  /** User symbol keys this row reads. */
  refs: string[];
  /** Symbol interpretations this row relied on: interpretation key → option id. */
  interpretations: Map<string, string>;
  /** Multi-letter names in the source and whether they are recognised (for upright display). */
  names: NameOccurrence[];
  /** Shorthand shown in its proper form once the row is left: [km], [1, 2; 3, 4] (decorate.ts). */
  rewrites: Rewrite[];
  /** Vector calculus without written variables: core/variables.ts writes them in. */
  implicitVariables: ImplicitVariables[];
  /**
   * A remark on a row that reads differently from what it looks like: `erf(x) = x^2` looks like a
   * definition, but erf is built in, so it is an equation.
   */
  notice: string | null;
}

export interface AnalyzeOptions {
  /**
   * The document's interpretation choices: interpretation key → option id (missing = registry
   * default).
   */
  interpretationChoices?: Readonly<Record<string, string>>;
}

const builtinScope = createBuiltinScope();

/** A piece of LaTeX outside the rows (a command's argument), read in the document's context. */
export type SnippetResult =
  { ok: true; statement: Statement; refs: string[] } | { ok: false; error: string };

export interface DocumentAnalysis {
  rows: RowAnalysis[];
  /**
   * Reads LaTeX against the document's names (`a` in "series about x = a" is the row that
   * defines a). `locals` are names bound where the snippet is used (a function's parameters).
   */
  resolve: (latex: string, locals?: readonly string[]) => SnippetResult;
}

export function analyzeRows(
  rows: readonly RowInput[],
  options: AnalyzeOptions = {},
): RowAnalysis[] {
  return analyzeDocument(rows, options).rows;
}

export function analyzeDocument(
  rows: readonly RowInput[],
  options: AnalyzeOptions = {},
): DocumentAnalysis {
  const { rows: analyses, table, resolveOptions } = analyze(rows, options);
  const resolve = (latex: string, locals: readonly string[] = []): SnippetResult => {
    try {
      const cst = parseLatex(latex);
      if (!cst) return { ok: false, error: 'Empty' };
      const r = resolveRow(cst, null, table.withLocals([...locals]), resolveOptions);
      return { ok: true, statement: r.statement, refs: [...r.refs] };
    } catch (e) {
      if (e instanceof MathError) return { ok: false, error: e.message };
      throw e;
    }
  };
  return { rows: analyses, resolve };
}

function analyze(
  rows: readonly RowInput[],
  { interpretationChoices = {} }: AnalyzeOptions,
): { rows: RowAnalysis[]; table: SymbolTable; resolveOptions: ResolveOptions } {
  const options: ResolveOptions = {
    interpret: (symbol, form, args) => {
      const found = meaningOf(symbol, form, interpretationChoices);
      if (!found) return undefined;
      // S(x) only stands for a function with that many arguments (B(x) is never the beta function).
      const fn = functionOption(found.interpretation);
      if (fn && !fitsArity(fn.meaning.name, (args ?? 0) + (form === 'appliedSubscripted' ? 1 : 0)))
        return undefined;
      const key = interpretationKey(found.interpretation);
      return { meaning: found.meaning, optionId: found.option.id, key };
    },
    isUnit: isUnitSymbol,
  };

  // 1. Parse.
  const parsed = rows.map((row) => {
    try {
      return { row, cst: parseLatex(row.latex), error: null };
    } catch (e) {
      if (e instanceof MathError) return { row, cst: null, error: e };
      throw e;
    }
  });

  // 2. Definition heads (shape only), settled across rows. A built-in function applied on the
  // left (sin(x) = 1/2) is an equation, not a new sin.
  // Such rows that look like definitions (erf(x) = x^2) get a notice (`redefinitionNotice`).
  const builtinHeads = new Map<number, DefinitionHead & { kind: 'func' }>();
  const shapes = parsed.map((p, i) => {
    const shape = p.error ? null : definitionShape(p.cst);
    const head = shape?.head;
    if (
      head?.kind === 'func' &&
      (isBuiltinFunction(nameKey(head.name)) || appliesSpecialFunction(head, interpretationChoices))
    ) {
      builtinHeads.set(i, head);
      return null;
    }
    return shape;
  });
  const heads = settleHeads(shapes.map((s) => s?.head ?? null));
  const settledShapes: (DefinitionShape | null)[] = shapes.map((s, i) => {
    const head = heads[i];
    return s && head ? { ...s, head } : null;
  });

  // 3. Duplicate definitions and definitions of reserved names are errors on the rows involved.
  const duplicateErrors = findDuplicates(heads);
  heads.forEach((head, i) => {
    const error = head && reservedNameError(head);
    if (error && !duplicateErrors.has(i)) duplicateErrors.set(i, error);
  });

  // 4. Symbol table; a constant whose body refers to itself (x = x + 1) is an equation instead.
  let excluded = new Set<number>();
  for (let attempt = 0; attempt < 2; attempt++) {
    const table = buildTable(heads, rows, duplicateErrors, excluded);
    const results = parsed.map((p, i): RowAnalysis => {
      const shape = excluded.has(i) ? null : (settledShapes[i] ?? null);
      const base = { id: p.row.id, latex: p.row.latex, cst: p.cst };
      const dup = duplicateErrors.get(i);
      const error = p.error ?? dup ?? null;
      if (error) {
        return {
          ...base,
          statement: null,
          error,
          defines: null,
          refs: [],
          interpretations: new Map(),
          names: [],
          rewrites: [],
          implicitVariables: [],
          notice: null,
        };
      }
      try {
        const r = resolveRow(p.cst, shape, table, options);
        const head = shape?.head;
        return {
          ...base,
          statement: r.statement,
          error: null,
          defines: head ? nameKey(head.name) : null,
          refs: [...r.refs],
          interpretations: r.interpretations,
          names: [
            // key 'dx' marks an integral's differential (it also gets a thin space before it).
            ...(p.cst ? differentialSpans(p.cst) : []).map(
              ({ span, integral }): NameOccurrence => ({
                key: integral ? 'dx' : 'd',
                span,
                known: 'differential',
              }),
            ),
            ...definedNameOccurrence(shape),
            ...r.names,
          ],
          rewrites: r.rewrites,
          implicitVariables: r.implicitVariables,
          notice: redefinitionNotice(builtinHeads.get(i), r.statement, interpretationChoices),
        };
      } catch (e) {
        if (!(e instanceof MathError)) throw e;
        return {
          ...base,
          statement: null,
          error: e,
          defines: shape ? nameKey(shape.head.name) : null,
          refs: [],
          interpretations: new Map(),
          names: [],
          rewrites: [],
          implicitVariables: [],
          notice: null,
        };
      }
    });
    const selfReferencing = new Set(
      results.flatMap((r, i) =>
        r.statement?.kind === 'defConst' && r.refs.includes(r.defines ?? '') ? [i] : [],
      ),
    );
    if (selfReferencing.size === 0) return { rows: results, table, resolveOptions: options };
    excluded = new Set([...excluded, ...selfReferencing]);
  }
  throw new Error('analyzeRows: did not converge');
}

/** The name a definition row defines, if it is a multi-letter name (shown upright). */
function definedNameOccurrence(shape: DefinitionShape | null): NameOccurrence[] {
  if (!shape) return [];
  const { name } = shape.head;
  const out: NameOccurrence[] = [];
  if (shape.baseSpan && /^[A-Za-z]{2,}$/.test(name.base)) {
    out.push({ key: name.base, span: shape.baseSpan, known: 'user' });
  }
  if (shape.subSpan && name.sub !== undefined && /^[A-Za-z]{2,}$/.test(name.sub)) {
    out.push({ key: name.sub, span: shape.subSpan, known: 'subscript' });
  }
  return out;
}

function buildTable(
  heads: (DefinitionHead | null)[],
  rows: readonly RowInput[],
  duplicateErrors: Map<number, MathError>,
  excluded: Set<number>,
): SymbolTable {
  const entries: SymbolInfo[] = [];
  heads.forEach((head, i) => {
    if (!head || duplicateErrors.has(i) || excluded.has(i)) return;
    const definedBy = rows[i]?.id ?? '';
    const key = nameKey(head.name);
    switch (head.kind) {
      case 'const':
        entries.push({ key, kind: 'variable', definedBy });
        break;
      case 'func':
        entries.push({
          key,
          kind: 'function',
          definedBy,
          arity: [head.params.length, head.params.length],
        });
        break;
      case 'seq':
        entries.push({ key, kind: 'sequence', definedBy });
        break;
      case 'seqBase':
        break; // the rule row defines the sequence symbol
    }
  });
  return new SymbolTable(entries, builtinScope);
}

function fitsArity(fn: string, args: number): boolean {
  const arity = builtinFunctions.get(fn)?.arity;
  return !!arity && args >= arity[0] && args <= arity[1];
}

/**
 * Whether a function head (`S(x) = …`, `\Gamma(x) = 7`) applies a special function the document
 * reads that notation as: then the row is an equation, as for `sin(x) = 1/2`.
 */
function appliesSpecialFunction(
  head: DefinitionHead & { kind: 'func' },
  choices: Readonly<Record<string, string>>,
): boolean {
  const form = head.name.sub === undefined ? 'applied' : 'appliedSubscripted';
  const found = meaningOf(head.name.base, form, choices);
  if (found?.meaning.kind !== 'function') return false;
  return fitsArity(found.meaning.name, head.params.length + (form === 'applied' ? 0 : 1));
}

/**
 * `erf(x) = x^2` (or `S(x) = x^2` where S is the Fresnel integral): the left side applies a
 * built-in function, so the row is an equation. When it looks like an attempt at a definition
 * (plain, distinct variables in the brackets, used on the right) the row says so, and how to
 * define your own. `sin(x) = 1/2` uses no x on the right: just an equation, no notice.
 */
function redefinitionNotice(
  head: (DefinitionHead & { kind: 'func' }) | undefined,
  statement: Statement,
  choices: Readonly<Record<string, string>>,
): string | null {
  if (!head || statement.kind !== 'relation') return null;
  const params = head.params.map(nameKey);
  if (new Set(params).size !== params.length) return null;
  const right = statement.expr.operands.slice(1);
  const used = new Set<string>();
  const collect = (e: Expr) => {
    if (e.kind === 'var') used.add(nameKey(e.name));
    for (const c of children(e)) collect(c);
  };
  right.forEach(collect);
  if (!params.some((p) => used.has(p))) return null;
  const name = displayName(nameKey(head.name)).replace(/^\\/, '');
  const args = params.map((p) => displayName(p).replace(/^\\/, '')).join(', ');
  if (isBuiltinFunction(nameKey(head.name))) {
    return `${name} is a built-in function, so this is an equation. To define your own, use another name, e.g. my${name}(${args}).`;
  }
  const form = head.name.sub === undefined ? 'applied' : 'appliedSubscripted';
  const label = meaningOf(head.name.base, form, choices)?.option.label ?? 'a built-in function';
  return `${name} is ${label} in this slate, so this is an equation. To define your own, use another name, or choose “a variable” on the row’s ${name} badge.`;
}

function isBuiltinFunction(key: string): boolean {
  return builtinScope.lookup(key)?.kind === 'builtinFunction';
}

/**
 * Names a document cannot define: built-in functions, the constants e, i and π (exact results
 * contain them, so a redefinition would make results mean something else), and ans / out.
 */
const RESERVED_CONSTANTS = new Set(
  interpretations.filter((i) => i.form === 'bare').map((i) => i.symbol),
);

function reservedNameError(head: DefinitionHead): MathError | null {
  const key = nameKey(head.name);
  const shown = `"${displayName(key).replace('\\pi', 'π').replace(/^\\/, '')}"`;
  if (head.name.sub === undefined && RESERVED_CONSTANTS.has(key)) {
    return new MathError(`${shown} is a constant; use another name`, head.nameSpan);
  }
  if (head.name.base === ANS) {
    return new MathError(`"ans" is the result above; use another name`, head.nameSpan);
  }
  if (head.name.base === OUT) {
    return new MathError(`"out" refers to outputs (out_3); use another name`, head.nameSpan);
  }
  if (isBuiltinFunction(key)) {
    return new MathError(`${shown} is a built-in function; use another name`, head.nameSpan);
  }
  if (isBuiltinFunction(head.name.base)) {
    // lcm_n = …: the error marks the name without its subscript.
    const { nameSpan } = head;
    const span = { start: nameSpan.start, end: nameSpan.start + head.name.base.length };
    return new MathError(`"${head.name.base}" is a built-in function; use another name`, span);
  }
  return null;
}

function findDuplicates(heads: (DefinitionHead | null)[]): Map<number, MathError> {
  const byKey = new Map<string, number[]>();
  heads.forEach((head, i) => {
    if (!head) return;
    const key =
      head.kind === 'seqBase' ? `${nameKey(head.name)}#${head.index}` : nameKey(head.name);
    byKey.set(key, [...(byKey.get(key) ?? []), i]);
  });
  const errors = new Map<number, MathError>();
  for (const [key, indices] of byKey) {
    if (indices.length < 2) continue;
    for (const i of indices) {
      const head = heads[i];
      if (!head) continue;
      const what = key.includes('#') ? `${key.replace('#', '_')} is` : `"${key}" is`;
      errors.set(i, new MathError(`${what} defined on more than one line`, head.nameSpan));
    }
  }
  return errors;
}

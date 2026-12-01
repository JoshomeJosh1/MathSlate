import type { CasExpr, CasValue } from '../cas/types';
import type { Expr } from '../parser/ast';
import { FUNCTION_LATEX } from '../parser/functionNames';
import { printLatex, withFullFunctionNames } from '../parser/printLatex';
import { builtinSequences } from '../registries/builtins/sequences';
import {
  chosenOption,
  findInterpretation,
  functionOption,
  interpretationKey,
  interpretations,
  notationOf,
  type Interpretation,
  type InterpretationOption,
} from '../registries/interpretations';
import { analyzeRows, type RowAnalysis } from './analyze';
import { children } from './walk';

/**
 * Special functions and integer sequences in results: textbook notation (S(x), J_n(x), Γ(x), C_k,
 * H_n) where the document reads it as the function or sequence, else the full name (fresnelS(x),
 * catalan(k)), so results always mean what they show and can be copied back. See
 * registries/interpretations/defs/specialFunctions.ts and the sequences' interpretations.
 */

/** A notation for a function, and the option of its interpretation that means the function. */
export interface Notation {
  interpretation: Interpretation;
  option: InterpretationOption;
}

/** Interpretations of textbook notation, by the function they stand for. */
const NOTATION = new Map(
  interpretations.flatMap((i): [string, Notation][] => {
    const fn = functionOption(i);
    if (fn && FUNCTION_LATEX[fn.meaning.name]) {
      return [[fn.meaning.name, { interpretation: i, option: fn }]];
    }
    // A built-in sequence's letter: C_k for catalan(k).
    return i.options.flatMap((o): [string, Notation][] => {
      const seq = o.meaning.kind === 'sequence' ? builtinSequences.get(o.meaning.sequence) : null;
      return seq ? [[seq.function, { interpretation: i, option: o }]] : [];
    });
  }),
);

/** The textbook notation for a function, if it has one: fresnelS → S(x), catalan → C_n. */
export function textbookNotation(fn: string): Notation | undefined {
  return NOTATION.get(fn);
}

const LOG = findInterpretation('log', 'applied');

/**
 * Functions whose textbook symbol the document reads as something else: it defines the letter
 * (S = 5, S(t) = t², J_0 = 1, C_n = …), or chose to read it as a variable (or switched Γ(x) or
 * F_n off); and `log`
 * when the document reads log(x) as the natural logarithm (base 10 then prints as log_10). An undecided
 * symbol still prints as textbook notation: using such a result adopts the function
 * (`adoptedChoices`).
 */
export function fullNameFunctions(
  analyses: readonly RowAnalysis[],
  choices: Readonly<Record<string, string>>,
): Set<string> {
  const defined = analyses.flatMap((a) => (a.defines ? [a.defines] : []));
  const out = new Set<string>();
  for (const [fn, { interpretation: i, option }] of NOTATION) {
    const definesSymbol = defined.some((d) => d === i.symbol || d.startsWith(`${i.symbol}_`));
    const declined = interpretationKey(i) in choices && chosenOption(i, choices) !== option;
    if (definesSymbol || declined) out.add(fn);
  }
  // log as the natural logarithm: base-10 logarithms in results print as log_10.
  const log = LOG && chosenOption(LOG, choices)?.meaning;
  if (log?.kind === 'function' && log.name !== 'log') out.add('log');
  return out;
}

function calls(e: Expr, found: Set<string>): Set<string> {
  if (e.kind === 'call') found.add(e.fn.base);
  for (const c of children(e)) calls(c, found);
  return found;
}

function respellExpr<T extends CasExpr>(e: T, full: ReadonlySet<string>): T {
  if (!e.expr || ![...calls(e.expr, new Set())].some((fn) => full.has(fn))) return e;
  const expr = e.expr;
  return { ...e, latex: withFullFunctionNames(full, () => printLatex(expr)) };
}

/** The value with the functions in `full` printed by their full names. */
export function respell(value: CasValue, full: ReadonlySet<string>): CasValue {
  if (full.size === 0) return value;
  switch (value.kind) {
    case 'expr':
      return respellExpr(value, full);
    case 'solutions':
      return { ...value, solutions: value.solutions.map((s) => respellExpr(s, full)) };
    case 'boolean':
      return value;
  }
}

/** A textbook symbol in a result and the function it stands for. */
export interface NotationNote {
  /** As printed: 'S', 'Jₙ', 'Γ', 'Hₙ'. */
  symbol: string;
  /** The full name, which always means the function: 'fresnelS'. */
  name: string;
  description: string;
}

/** Notes for the textbook symbols a result shows: "S = fresnelS", "Hₙ = harmonic". */
export function notationNotes(
  value: CasValue,
  full: ReadonlySet<string>,
  describe: (fn: string) => string,
): NotationNote[] {
  const exprs =
    value.kind === 'expr'
      ? [value.expr]
      : value.kind === 'solutions'
        ? value.solutions.map((s) => s.expr)
        : [];
  const used = new Set<string>();
  for (const e of exprs) if (e) calls(e, used);
  return [...used].flatMap((fn) => {
    const notation = NOTATION.get(fn);
    if (!notation || full.has(fn)) return [];
    const symbol = notationOf(notation.interpretation).replace(/\(.*$/, '');
    return [{ symbol, name: fn, description: describe(fn) }];
  });
}

/**
 * Choices to record when result rows (`latexRows`) are copied into the document: textbook
 * notation in them that the document has not decided on means the function (or sequence), since
 * that is what the result meant.
 */
export function adoptedChoices(
  latexRows: readonly string[],
  choices: Readonly<Record<string, string>>,
): Record<string, string> {
  const meant = new Map(
    [...NOTATION.values()].map((n) => [interpretationKey(n.interpretation), n.option.id]),
  );
  const undecided = [...meant.keys()].filter((key) => !(key in choices));
  if (undecided.length === 0) return {};
  const trial = {
    ...choices,
    ...Object.fromEntries(undecided.map((k) => [k, meant.get(k) ?? ''])),
  };
  const analyses = analyzeRows(
    latexRows.map((latex, k) => ({ id: `promote${k}`, latex })),
    { interpretationChoices: trial },
  );
  const out: Record<string, string> = {};
  for (const a of analyses) {
    for (const [key, option] of a.interpretations) {
      if (undecided.includes(key) && option === meant.get(key)) out[key] = option;
    }
  }
  return out;
}

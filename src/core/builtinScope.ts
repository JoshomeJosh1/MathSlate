import { setReservedLetterRuns, setSequenceLetters } from '../parser/printLatex';
import { builtinSequences } from '../registries/builtins/sequences';
import { SymbolTable, type SymbolInfo } from '../parser/symbols';
import { builtinFunctions, type BuiltinFunction } from '../registries/builtins/functions';

/**
 * Root scope with the built-in functions. User definitions live in a child scope, but cannot
 * define these names (`reservedNameError` in analyze.ts), nor e, i, π, ans or out. Constants
 * (e, i, π) and built-in sequences (p_n, F_n) are not symbols: they are interpretations of
 * otherwise undefined names (registries/interpretations).
 *
 * Textbook spellings of special functions (Γ(x), S(x), J_n(x)) are interpretations too
 * (registries/interpretations/defs/specialFunctions.ts), since S could be the document's own.
 */
export function createBuiltinScope(): SymbolTable {
  const entries: SymbolInfo[] = [];
  for (const f of builtinFunctions.values()) {
    const info: SymbolInfo = { key: f.name, kind: 'builtinFunction', arity: f.arity };
    if (f.inverse) info.inverse = f.inverse;
    if (f.subscriptArg) info.subscriptArg = f.subscriptArg;
    // Functions of two or more arguments can only be called with brackets, so without them their
    // letters keep their ordinary meaning (lcmab is l·c·m·a·b, not "lcm" next to ab).
    if (needsBrackets(f)) info.callOnly = true;
    entries.push(info);
    for (const alias of f.aliases ?? []) entries.push({ ...info, key: alias, canonical: f.name });
  }
  // References to results (core/outputRefs.ts): ans, the nearest result above, and out_k, an
  // output by its label. Shown upright like defined names; reserved.
  entries.push({ key: ANS, kind: 'variable' }, { key: OUT, kind: 'sequence' });
  return new SymbolTable(entries);
}

export const ANS = 'ans';
export const OUT = 'out';

/** Whether a built-in function only means itself when followed by brackets. */
export function needsBrackets(f: BuiltinFunction): boolean {
  return f.callOnly === true || f.arity[0] >= 2;
}

// Results print single letters side by side (xy) unless they would spell one of these names.
setReservedLetterRuns([
  ...[...builtinFunctions.values()].flatMap((f) => [f.name, ...(f.aliases ?? [])]),
  ANS,
  OUT,
]);

/** Functions that are a built-in sequence's terms, by letter: catalan → C (results print C_k). */
export const SEQUENCE_LETTERS: Readonly<Record<string, string>> = Object.fromEntries(
  [...builtinSequences.values()].map((s) => [s.function, s.name]),
);
setSequenceLetters(SEQUENCE_LETTERS);

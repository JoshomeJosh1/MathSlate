import { inlineDefinitions } from '../cas/inline';
import { nameKey, type Definition, type Expr, type Name } from '../parser/ast';
import { printName } from '../parser/printLatex';
import type { ImplicitVariables, Rewrite } from '../parser/resolve';
import type { RowAnalysis } from './analyze';
import { ANS, OUT } from './builtinScope';
import { shapeOf } from './shape';
import { children } from './walk';

/**
 * Vector calculus written without its variables (`\nabla(x^2y + yz)`, `grad(x^2y)`) gets them
 * written in once the row is left (decorate.ts, like units and upright names): ∇ as a subscript,
 * `\nabla_{x,y,z}(x^2y + yz)`, a function as its second argument, `grad(x^2y, (x, y))`. So a
 * row always shows what it computes, and means the same wherever it is copied. A defined function
 * (∇f) needs nothing: its parameters are its variables.
 *
 * The variables are the ones the SymPy runtime picks when none are given (`_vector_calculus`):
 * the operand's free variables, with definitions substituted, in alphabetical order (by name
 * without a leading backslash, as Python sorts them); div and curl of a 2- or 3-vector whose
 * variables are among x, y, z use x, y (, z).
 */
export function defaultVariables(
  op: string,
  operand: Expr,
  env: readonly Definition[],
  locals: readonly string[] = [],
): Name[] | null {
  if (usesResults(operand)) return null; // ans / out_k: not known until computed
  let expanded: Expr;
  try {
    expanded = inlineDefinitions(operand, env, locals);
  } catch {
    return null; // recursive sequences cannot be substituted: leave it to the backend
  }
  const sortKey = (n: Name) => nameKey(n).replace(/^\\/, '');
  const free = shapeOf(expanded, [])
    .freeVars.slice()
    .sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
  const length = vectorLength(expanded);
  if ((op === 'div' || op === 'curl') && (length === 2 || length === 3)) {
    const xyz = ['x', 'y', 'z'].slice(0, length);
    if (free.every((n) => xyz.includes(nameKey(n)))) return xyz.map((base) => ({ base }));
  }
  return free.length > 0 ? free : null;
}

function vectorLength(e: Expr): number | null {
  if (e.kind !== 'matrix') return null;
  const columns = e.rows[0]?.length ?? 0;
  if (columns === 1) return e.rows.length;
  return e.rows.length === 1 ? columns : null;
}

function usesResults(e: Expr): boolean {
  if (e.kind === 'var' && nameKey(e.name) === ANS) return true;
  if (e.kind === 'index' && nameKey(e.seq) === OUT) return true;
  return children(e).some(usesResults);
}

/** The edits that write a row's implicit variables in (see `defaultVariables`). */
export function variableRewrites(
  latex: string,
  implicit: readonly ImplicitVariables[],
  env: readonly Definition[],
  locals: readonly string[] = [],
): Rewrite[] {
  return implicit.flatMap(({ op, operand, site }): Rewrite[] => {
    const variables = defaultVariables(op, operand, env, locals);
    if (!variables) return [];
    const list = variables.map(printName).join(',');
    const at = (offset: number, text: string): Rewrite => ({
      span: { start: offset, end: offset },
      latex: text,
    });
    // A second argument: one variable as itself, several in brackets, grad(f, (x, y)).
    const argument = `,${variables.length === 1 ? list : `\\left(${list}\\right)`}`;
    switch (site.kind) {
      case 'subscript':
        return [at(site.at, `_{${list}}`)];
      case 'argument': {
        const before = latex.slice(0, site.end);
        const close = before.endsWith('\\right)') ? 7 : before.endsWith(')') ? 1 : 0;
        return close > 0 ? [at(site.end - close, argument)] : [];
      }
      case 'wrap':
        return [at(site.start, '\\left('), at(site.end, `${argument}\\right)`)];
    }
  });
}

/** The analysis with the edits writing its implicit variables in added to its rewrites. */
export function withWrittenVariables(
  analysis: RowAnalysis,
  env: readonly Definition[],
  locals: readonly string[] = [],
): RowAnalysis {
  if (analysis.implicitVariables.length === 0) return analysis;
  const extra = variableRewrites(analysis.latex, analysis.implicitVariables, env, locals);
  return extra.length === 0
    ? analysis
    : { ...analysis, rewrites: [...analysis.rewrites, ...extra] };
}

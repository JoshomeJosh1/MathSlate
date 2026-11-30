import { describe, expect, it } from 'vitest';
import { analyzeRows } from '../core/analyze';
import { printLatex, withFullFunctionNames } from '../parser/printLatex';
import { logBases } from './logBases';

/** Reads `latex` (as a CAS result would come back: ln quotients), tidies it and prints it. */
function tidy(latex: string): string {
  const [r] = analyzeRows([{ id: 'r', latex }]);
  if (r?.statement?.kind !== 'expr') throw new Error(r?.error?.message ?? 'not an expression');
  return printLatex(logBases(r.statement.expr));
}

describe('logarithms to other bases in results', () => {
  it.each([
    ['\\frac{\\ln x}{\\ln 2}', '\\log_{2}\\left(x\\right)'],
    ['\\frac{\\ln 2}{\\ln 10}', '\\log\\left(2\\right)'],
    ['\\frac{\\ln x}{\\ln a}', '\\log_{a}\\left(x\\right)'],
    [
      '\\frac{x\\ln x}{\\ln 2}-\\frac{x}{\\ln 2}',
      'x\\log_{2}\\left(x\\right)-\\frac{x}{\\ln\\left(2\\right)}',
    ],
    ['-\\frac{\\ln\\left(x+1\\right)}{\\ln 3}', '-\\log_{3}\\left(x+1\\right)'],
    // Left alone: not a quotient by one ln, or base e.
    ['\\frac{1}{x\\ln 10}', '\\frac{1}{x\\ln\\left(10\\right)}'],
    ['\\frac{\\ln x}{\\ln e}', '\\frac{\\ln\\left(x\\right)}{\\ln\\left(\\exponentialE\\right)}'],
    ['\\frac{\\ln x+1}{\\ln 2}', '\\frac{\\ln\\left(x\\right)+1}{\\ln\\left(2\\right)}'],
  ])('%s → %s', (input, expected) => {
    expect(tidy(input)).toBe(expected);
  });

  it('prints base 10 as log_10 where log means ln', () => {
    const [r] = analyzeRows([{ id: 'r', latex: '\\log x' }]);
    if (r?.statement?.kind !== 'expr') throw new Error('not an expression');
    const expr = r.statement.expr;
    expect(withFullFunctionNames(new Set(['log']), () => printLatex(expr))).toBe(
      '\\log_{10}\\left(x\\right)',
    );
  });
});

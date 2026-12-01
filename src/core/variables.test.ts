import { describe, expect, it } from 'vitest';
import { statementToSexpr } from '../parser/sexpr';
import { analyzeRows } from './analyze';
import { decorateLatex } from './decorate';
import { buildDependencies } from './deps';
import { targetOf } from './shape';
import { withWrittenVariables } from './variables';

/** The last row as the slate shows it once left: decorated, variables written in. */
function written(...latex: string[]): string {
  const analyses = analyzeRows(latex.map((l, i) => ({ id: `r${i}`, latex: l })));
  const i = analyses.length - 1;
  const analysis = analyses[i];
  if (!analysis?.statement) throw new Error(analysis?.error?.message ?? 'no statement');
  const target = targetOf(analysis.statement);
  const env = buildDependencies(analyses).environment(i);
  const full = withWrittenVariables(analysis, env, target?.locals ?? []);
  return decorateLatex(full.latex, full.names, full.rewrites);
}

const last = (...latex: string[]) => {
  const r = analyzeRows(latex.map((l, i) => ({ id: `r${i}`, latex: l }))).at(-1);
  return r?.error ? `!${r.error.message}` : r?.statement ? statementToSexpr(r.statement) : '?';
};

describe('vector calculus variables written into the row', () => {
  it.each([
    // ∇ forms: a subscript, alphabetical.
    ['\\nabla\\left(x^2y+yz\\right)', '\\nabla_{x,y,z}\\left(x^2y+yz\\right)'],
    [
      '\\nabla\\cdot\\begin{bmatrix}x^2\\\\xy\\end{bmatrix}',
      '\\nabla_{x,y}\\cdot\\begin{bmatrix}x^2\\\\xy\\end{bmatrix}',
    ],
    [
      '\\nabla\\times\\begin{bmatrix}y\\\\0\\\\0\\end{bmatrix}',
      '\\nabla_{x,y,z}\\times\\begin{bmatrix}y\\\\0\\\\0\\end{bmatrix}',
    ],
    ['\\nabla^2\\left(r^2\\theta\\right)', '\\nabla_{r,\\theta}^2\\left(r^2\\theta\\right)'],
    ['\\nabla\\left(x^2\\right)', '\\nabla_{x}\\left(x^2\\right)'],
    // Words: a second argument.
    ['\\grad\\left(x^2y\\right)', '\\grad\\left(x^2y,\\left(x,y\\right)\\right)'],
    ['\\hessian\\left(x^2\\right)', '\\hessian\\left(x^2,x\\right)'],
    ['\\grad x^2y', '\\grad \\left(x^2y,\\left(x,y\\right)\\right)'],
    ['grad(x^2y)', '\\grad(x^2y,\\left(x,y\\right))'],
    // Several ∇ in a row: each on its own.
    [
      '\\nabla\\left(xy\\right)+\\nabla\\left(yz\\right)',
      '\\nabla_{x,y}\\left(xy\\right)+\\nabla_{y,z}\\left(yz\\right)',
    ],
    // Already written, or a defined function: unchanged.
    ['\\nabla_{y,x}\\left(xy\\right)', '\\nabla_{y,x}\\left(xy\\right)'],
  ])('%s → %s', (input, expected) => {
    expect(written(input)).toBe(expected);
  });

  it('finds variables through definitions', () => {
    expect(written('h=xy', '\\nabla h')).toBe('\\nabla_{x,y} h');
    expect(written('f(s,t)=s^2t', '\\nabla f')).toBe('\\nabla f');
    expect(written('f(s,t)=s^2t', '\\nabla f\\left(1,2\\right)')).toBe(
      '\\nabla f\\left(1,2\\right)',
    );
  });

  it('writes the variables an undefined name stands for, as written', () => {
    expect(written('\\nabla f')).toBe('\\nabla_{f} f');
  });

  it('uses a function definition’s parameters inside its body', () => {
    expect(written('g(x,y)=\\nabla\\left(x^2y\\right)')).toBe(
      'g(x,y)=\\nabla_{x,y}\\left(x^2y\\right)',
    );
  });

  it('leaves rows without variables alone', () => {
    expect(written('\\nabla\\left(5\\right)')).toBe('\\nabla\\left(5\\right)');
  });

  it('writes what the row computed: the written row reads the same', () => {
    for (const input of [
      '\\nabla\\left(x^2y+yz\\right)',
      '\\grad\\left(x^2y\\right)',
      '\\hessian\\left(x^2\\right)',
      '\\grad x^2y',
      '\\nabla\\cdot\\begin{bmatrix}x^2\\\\xy\\end{bmatrix}',
    ]) {
      expect(last(written(input)), input).not.toMatch(/^!/);
      // With variables written, nothing is left to write.
      expect(written(written(input))).toBe(written(input));
    }
  });
});

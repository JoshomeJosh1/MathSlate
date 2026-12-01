import { describe, expect, it } from 'vitest';
import type { CasValue } from '../cas/types';
import { printLatex } from '../parser/printLatex';
import { analyzeRows } from './analyze';
import { adoptedChoices, fullNameFunctions, notationNotes, respell } from './specialNotation';

const rows = (...latex: string[]) => latex.map((l, i) => ({ id: `r${i}`, latex: l }));

/** A result as a backend returns it: textbook notation. */
function result(latex: string): CasValue {
  const [r] = analyzeRows(rows(latex));
  if (r?.statement?.kind !== 'expr') throw new Error(r?.error?.message ?? 'not an expression');
  const expr = r.statement.expr;
  return { kind: 'expr', expr, latex: printLatex(expr), numeric: null };
}

describe('special functions in results', () => {
  it('spells in full what the document reads otherwise', () => {
    const full = (choices: Record<string, string>, ...latex: string[]) =>
      [
        ...fullNameFunctions(
          analyzeRows(rows(...latex), { interpretationChoices: choices }),
          choices,
        ),
      ].sort();
    expect(full({}, 'x+1')).toEqual([]); // undecided: textbook notation
    expect(full({ 'S()': 'function' }, 'x')).toEqual([]);
    expect(full({ 'S()': 'variable' }, 'x')).toEqual(['fresnelS']);
    expect(full({ '\\Gamma()': 'variable' }, 'x')).toEqual(['gamma']);
    expect(full({}, 'S=5')).toEqual(['fresnelS']);
    expect(full({}, 'K(m)=m^2')).toEqual(['besselK', 'ellipticK']);
    expect(full({}, 'J_{0}=1')).toEqual(['besselJ']);
    expect(full({ 'log()': 'ln' }, 'x')).toEqual(['log']);
    expect(full({ 'log()': 'log10' }, 'x')).toEqual([]);
  });

  it('reprints results that use them', () => {
    const value = result('fresnelS(x)+erf(x)');
    expect(value.kind === 'expr' && value.latex).toBe(
      '\\operatorname{S}\\left(x\\right)+\\operatorname{erf}\\left(x\\right)',
    );
    const shown = respell(value, new Set(['fresnelS']));
    expect(shown.kind === 'expr' && shown.latex).toBe(
      '\\operatorname{fresnelS}\\left(x\\right)+\\operatorname{erf}\\left(x\\right)',
    );
    expect(respell(value, new Set(['besselJ']))).toBe(value);
  });

  it('notes what textbook symbols stand for', () => {
    const value = result('fresnelS(x)+besselJ(0,x)+erf(x)');
    const notes = (full: Set<string>) =>
      notationNotes(value, full, (fn) => fn).map((n) => `${n.symbol} = ${n.name}`);
    expect(notes(new Set())).toEqual(['S = fresnelS', 'Jₙ = besselJ']);
    expect(notes(new Set(['fresnelS']))).toEqual(['Jₙ = besselJ']);
  });

  it('adopts the functions a copied result uses', () => {
    const latex = '\\operatorname{S}\\left(x\\right)+\\operatorname{J}_{0}\\left(x\\right)+W';
    expect(adoptedChoices([latex], {})).toEqual({ 'S()': 'function', 'J_()': 'function' });
    // Decided notation is left alone.
    expect(adoptedChoices([latex], { 'S()': 'variable' })).toEqual({ 'J_()': 'function' });
    expect(adoptedChoices(['x^2'], {})).toEqual({});
  });

  it('prints integer sequences as their letters where the slate reads them so', () => {
    const value = result('harmonic(n)+catalan(k)+prime(3)+bell(4)');
    expect(value.kind === 'expr' && value.latex).toBe(
      'H_{n}+C_{k}+p_{3}+\\operatorname{bell}\\left(4\\right)',
    );
    const full = (choices: Record<string, string>, ...latex: string[]) =>
      [
        ...fullNameFunctions(
          analyzeRows(rows(...latex), { interpretationChoices: choices }),
          choices,
        ),
      ].sort();
    expect(full({}, 'x')).toEqual([]); // undecided C: still C_k (copying adopts it)
    expect(full({ C: 'variable' }, 'x')).toEqual(['catalan']);
    expect(full({ F: 'variable' }, 'x')).toEqual(['fibonacci']);
    expect(full({}, 'H_n=n^2')).toEqual(['harmonic']);
    const shown = respell(value, new Set(['catalan']));
    expect(shown.kind === 'expr' && shown.latex).toBe(
      'H_{n}+\\operatorname{catalan}\\left(k\\right)+p_{3}+\\operatorname{bell}\\left(4\\right)',
    );
    const notes = notationNotes(value, new Set(), (fn) => fn).map((n) => `${n.symbol} = ${n.name}`);
    expect(notes).toEqual(['Hₙ = harmonic', 'Cₙ = catalan', 'pₙ = prime']);
  });

  it('adopts the sequences a copied result uses', () => {
    expect(adoptedChoices(['C_{3}+H_{n}'], {})).toEqual({ C: 'catalan', H: 'harmonic' });
    expect(adoptedChoices(['C_{3}'], { C: 'variable' })).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { printStatement, withFullFunctionNames } from '../parser/printLatex';
import { statementToSexpr } from '../parser/sexpr';
import { interpretationKey, interpretations } from '../registries/interpretations';
import { analyzeRows } from './analyze';
import { decorateLatex } from './decorate';

/** A document that chose every textbook notation to mean its special function. */
const FUNCTIONS: Record<string, string> = Object.fromEntries(
  interpretations
    .filter((i) => i.form === 'applied' || i.form === 'appliedSubscripted')
    .map((i) => [interpretationKey(i), 'function']),
);

function analyzeIn(choices: Record<string, string>, latex: string[]) {
  return analyzeRows(
    latex.map((l, i) => ({ id: `r${i}`, latex: l })),
    { interpretationChoices: choices },
  );
}

function lastIn(choices: Record<string, string>, ...latex: string[]): string {
  const r = analyzeIn(choices, latex).at(-1);
  if (!r) return '?';
  if (r.error) return `!${r.error.message}`;
  return r.statement ? statementToSexpr(r.statement) : '?';
}

function last(...latex: string[]): string {
  const r = analyzeIn(FUNCTIONS, latex).at(-1);
  if (!r) return '?';
  if (r.error) return `!${r.error.message}`;
  return r.statement ? statementToSexpr(r.statement) : '?';
}

describe('special functions', () => {
  it.each([
    // Typed names (called with brackets)
    ['erf(x)', '(erf x)'],
    ['Si(x)+Ci(x)', '(+ (Si x) (Ci x))'],
    ['Beta(2,3)', '(Beta 2 3)'],
    ['LambertW(1)', '(LambertW 1)'],
    ['besselJ(0,x)', '(besselJ 0 x)'],
    ['besselJ_0(x)', '(besselJ 0 x)'],
    ['Li_2(x)', '(Li 2 x)'],
    // Conventional LaTeX spellings
    ['\\Gamma\\left(x\\right)', '(gamma x)'],
    ['\\Gamma\\left(s,x\\right)', '(gamma s x)'],
    ['\\gamma\\left(s,x\\right)', '(lowergamma s x)'],
    ['\\zeta\\left(2\\right)', '(zeta 2)'],
    ['\\psi\\left(x\\right)', '(digamma x)'],
    ['\\operatorname{S}\\left(x\\right)', '(fresnelS x)'],
    ['\\operatorname{C}\\left(x\\right)', '(fresnelC x)'],
    ['\\operatorname{B}\\left(2,3\\right)', '(Beta 2 3)'],
    ['\\operatorname{W}\\left(x\\right)', '(LambertW x)'],
    ['\\operatorname{J}_{n}\\left(x\\right)', '(besselJ n x)'],
    ['\\operatorname{K}_{1}\\left(x\\right)', '(besselK 1 x)'], // Bessel K: subscripted
    ['\\operatorname{K}\\left(m\\right)', '(ellipticK m)'], // elliptic K: no subscript
    ['\\operatorname{Li}_{2}\\left(x\\right)', '(Li 2 x)'],
    ['\\operatorname{erf}\\left(x\\right)', '(erf x)'],
    // MathLive's re-serialization of a typed \operatorname{erf} once "(" follows it
    ['\\operatorname{\\mathrm{erf}}\\left(1\\right)', '(erf 1)'],
    // Without brackets the names are ordinary symbols
    ['2\\zeta', '(* 2 \\zeta)'],
    ['\\Gamma+1', '(+ \\Gamma 1)'],
    ['Si', '(* S #i)'],
    ['C\\left(x+1\\right)', '(fresnelC (+ x 1))'], // when the document chose Fresnel C
    ['\\operatorname{S}', 'S'],
    // Inverse hyperbolic functions: ISO names, "arc" spellings, and ^{-1}
    ['arcoth(2)+arsech(x)+arcsch(x)', '(+ (+ (arcoth 2) (arsech x)) (arcsch x))'],
    ['arccosh(2)+\\arcsech\\left(x\\right)', '(+ (arcosh 2) (arsech x))'],
    ['\\coth^{-1}\\left(3\\right)', '(arcoth 3)'],
    // A user definition still shadows a built-in name
    [['erf(t)=t^2', 'erf(3)'], '(erf 3)'],
  ])('%j → %s', (input, expected) => {
    expect(last(...(Array.isArray(input) ? input : [input]))).toBe(expected);
  });

  it('rejects the wrong number of arguments', () => {
    expect(last('Beta(1)')).toBe('!"Beta" takes 2 arguments, got 1');
  });

  it.each([
    '\\Gamma\\left(x\\right)+\\gamma\\left(s,x\\right)+\\zeta\\left(s\\right)',
    'fresnelS(x)+fresnelC(x)',
    'besselJ(0,x)+besselK(1,x)+ellipticK(x)',
    'Li_2(x)+erf(x)+Si(x)+LambertW(x)',
    'Beta(2,3)+\\psi\\left(1,x\\right)',
  ])('round-trips %s in conventional notation', (input) => {
    const [first] = analyzeIn(FUNCTIONS, [input]);
    if (!first?.statement) throw new Error(first?.error?.message ?? 'no statement');
    const printed = printStatement(first.statement);
    const [again] = analyzeIn(FUNCTIONS, [printed]);
    expect(again?.error?.message).toBeUndefined();
    expect(again?.statement && statementToSexpr(again.statement)).toBe(
      statementToSexpr(first.statement),
    );
  });

  it('prints conventional names', () => {
    const print = (latex: string) => {
      const [r] = analyzeRows([{ id: 'r', latex }]);
      return r?.statement ? printStatement(r.statement) : '?';
    };
    expect(print('fresnelS(x)')).toBe('\\operatorname{S}\\left(x\\right)');
    expect(print('besselJ(0,x)')).toBe('\\operatorname{J}_{0}\\left(x\\right)');
    expect(print('gamma(x)')).toBe('\\Gamma\\left(x\\right)');
    expect(print('erf(x)')).toBe('\\operatorname{erf}\\left(x\\right)');
    // Only commands LaTeX/MathLive define print as \cmd; the rest as operator names.
    expect(print('\\cosh x')).toBe('\\cosh\\left(x\\right)');
    expect(print('\\sech x+arsinh(x)')).toBe(
      '\\operatorname{sech}\\left(x\\right)+\\operatorname{arsinh}\\left(x\\right)',
    );
  });
});

describe('textbook notation as interpretations', () => {
  const NONE = {};

  it.each([
    // Undecided: a product, as typed, and the row records the question.
    ['S\\left(x\\right)', '(* S x)', 'S()', 'variable'],
    ['\\operatorname{S}\\left(x\\right)', '(* S x)', 'S()', 'variable'],
    ['\\psi\\left(x\\right)', '(* \\psi x)', '\\psi()', 'variable'],
    ['\\gamma\\left(s,x\\right)', '(* \\gamma (tuple s x))', '\\gamma()', 'variable'],
    ['J_{0}\\left(x\\right)', '(* J_{0} x)', 'J_()', 'variable'],
    // Γ and ζ are functions without asking.
    ['\\Gamma\\left(x\\right)', '(gamma x)', '\\Gamma()', 'function'],
    ['\\zeta\\left(2\\right)', '(zeta 2)', '\\zeta()', 'function'],
  ])('%s undecided → %s', (latex, sexpr, key, option) => {
    const [r] = analyzeIn(NONE, [latex]);
    expect(r?.statement && statementToSexpr(r.statement)).toBe(sexpr);
    expect(r?.interpretations.get(key)).toBe(option);
  });

  it('asks only when the argument count fits', () => {
    const [beta] = analyzeIn(NONE, ['B\\left(x+1\\right)']);
    expect(beta?.interpretations.size).toBe(0);
    const [gamma] = analyzeIn(NONE, ['\\gamma\\left(x\\right)']);
    expect(gamma?.interpretations.size).toBe(0);
    expect(lastIn(FUNCTIONS, '\\gamma\\left(x\\right)')).toBe('(* \\gamma x)');
  });

  it('lets a definition win', () => {
    expect(lastIn(FUNCTIONS, 'S=5', 'S\\left(x\\right)')).toBe('(* S x)');
    expect(lastIn(NONE, 'S(t)=t^2', 'S\\left(3\\right)')).toBe('(S 3)');
    const [, use] = analyzeIn(NONE, ['W=2', 'W\\left(x\\right)']);
    expect(use?.interpretations.size).toBe(0);
  });

  it('keeps C(x) (Fresnel) and C_n (Catalan) as separate choices', () => {
    const choices = { 'C()': 'function', C: 'catalan' };
    expect(lastIn(choices, 'C\\left(x\\right)+C_{3}')).toBe('(+ (fresnelC x) (_ C 3))');
    expect(lastIn({ 'C()': 'function' }, 'C\\left(x\\right)+C_{3}')).toBe('(+ (fresnelC x) C_{3})');
  });

  it('reads an applied special function on the left as an equation', () => {
    expect(lastIn(NONE, '\\Gamma(x)=7')).toBe('(= (gamma x) 7)');
    expect(lastIn(FUNCTIONS, 'S(x)=\\frac12')).toBe('(= (fresnelS x) (/ 1 2))');
    expect(analyzeIn(NONE, ['S(x)=x^2'])[0]?.defines).toBe('S');
  });

  it('spells a letter read as a special function upright, and only then', () => {
    const decorate = (choices: Record<string, string>, latex: string) => {
      const [r] = analyzeIn(choices, [latex]);
      return r ? decorateLatex(latex, r.names, r.rewrites) : '?';
    };
    expect(decorate(FUNCTIONS, 'S\\left(x\\right)')).toBe('\\operatorname{S}\\left(x\\right)');
    expect(decorate(FUNCTIONS, 'J_{0}\\left(x\\right)')).toBe(
      '\\operatorname{J}_{0}\\left(x\\right)',
    );
    expect(decorate(NONE, '\\operatorname{S}\\left(x\\right)')).toBe('S\\left(x\\right)');
    expect(decorate(FUNCTIONS, '\\operatorname{S}')).toBe('S');
  });

  it('prints full names where the document reads the symbol as something else', () => {
    const [r] = analyzeRows([{ id: 'r', latex: 'fresnelS(x)+besselJ(0,x)+gamma(x)' }]);
    if (!r?.statement) throw new Error('no statement');
    const statement = r.statement;
    const printed = withFullFunctionNames(new Set(['fresnelS', 'besselJ', 'gamma']), () =>
      printStatement(statement),
    );
    expect(printed).toBe(
      '\\operatorname{fresnelS}\\left(x\\right)+\\operatorname{besselJ}_{0}\\left(x\\right)+\\operatorname{gamma}\\left(x\\right)',
    );
    // …which reads back as the functions whatever the document chose.
    expect(lastIn({ 'S()': 'variable' }, printed)).toBe(
      '(+ (+ (fresnelS x) (besselJ 0 x)) (gamma x))',
    );
  });
});

describe('log without a base', () => {
  it.each([
    [{}, '\\log x', '(log x)'],
    [{}, 'log(x)', '(log x)'],
    [{ 'log()': 'ln' }, '\\log x', '(ln x)'],
    [{ 'log()': 'ln' }, 'log(x)', '(ln x)'],
    [{ 'log()': 'ln' }, '\\log_2 x', '(log x 2)'],
    [{ 'log()': 'ln' }, '\\log_{10}x', '(log x 10)'],
    [{ 'log()': 'ln' }, '\\log(x,3)', '(log x 3)'],
  ])('%j: %s → %s', (choices, latex, expected) => {
    expect(lastIn(choices, latex)).toBe(expected);
  });

  it('records the choice silently (base 10 by default)', () => {
    const [r] = analyzeIn({}, ['\\log x']);
    expect(r?.interpretations.get('log()')).toBe('log10');
    const [based] = analyzeIn({}, ['\\log_2 x']);
    expect(based?.interpretations.size).toBe(0);
  });
});

describe('prime(n)', () => {
  it.each([
    ['prime(10)', '(prime 10)'],
    ['\\operatorname{prime}\\left(5\\right)', '(prime 5)'],
    ['f^{\\prime}(x)', '!'],
  ])('%s → %s', (latex, expected) => {
    const r = lastIn({}, latex);
    if (expected === '!') expect(r).not.toContain('prime');
    else expect(r).toBe(expected);
  });
});

describe('rows that look like redefining a built-in', () => {
  const notice = (choices: Record<string, string>, latex: string) =>
    analyzeIn(choices, [latex])[0]?.notice ?? null;

  it('say they are equations, and how to define your own', () => {
    expect(notice({}, 'erf(x)=x^2')).toBe(
      'erf is a built-in function, so this is an equation. To define your own, use another name, e.g. myerf(x).',
    );
    expect(notice({}, 'lcm(a,b)=ab')).toContain('mylcm(a, b)');
    expect(notice({ 'S()': 'function' }, 'S(x)=x^2')).toContain('S is the Fresnel integral S');
  });

  it('leave equations and real definitions alone', () => {
    expect(notice({}, '\\sin(x)=\\frac12')).toBeNull();
    expect(notice({}, 'S(x)=x^2')).toBeNull(); // undecided S: a definition
    expect(notice({}, 'f(x)=x^2')).toBeNull();
  });
});

describe('φ(n), the totient', () => {
  it('asks, and reads φ(n) as totient once chosen; ϕ stays a letter', () => {
    expect(lastIn({}, '\\varphi\\left(12\\right)')).toBe('(* \\varphi 12)');
    expect(lastIn({ '\\varphi()': 'function' }, '\\varphi\\left(12\\right)')).toBe('(totient 12)');
    expect(lastIn({ '\\varphi()': 'function' }, '\\phi\\left(12\\right)')).toBe('(* \\phi 12)');
  });
});

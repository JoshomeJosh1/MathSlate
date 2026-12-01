import type { Interpretation } from '../types';

/**
 * Special functions in textbook notation: S(x) is the Fresnel integral, J_n(x) the Bessel
 * function, Γ(x) the gamma function. Results are printed this way (parser/functionNames.ts), so
 * these are what a document reads them as. A letter only counts when its brackets hold as many
 * arguments as the function takes (B(x) with one argument is never asked about), and a
 * definition of the letter always wins.
 *
 * Latin letters (and ψ, γ) are often something else (your own S(x), a product, a wavefunction
 * ψ(x)), so the first use asks, and meanwhile the letter is a variable times the brackets. Γ(x) and ζ(s)
 * almost always mean the functions: they apply silently, and the row badge can switch them off.
 *
 * Every function keeps its full name (fresnelS(x), besselJ(n, x)), which always means it; results
 * use it instead wherever the document reads the textbook symbol as something else.
 */
const applied = (
  symbol: string,
  notation: string,
  fn: string,
  label: string,
  { subscripted = false, silent = false } = {},
): Interpretation => {
  // 'S(x)' → S and x; 'B(a, b)' → B and (a, b): "What is S in S(x)?", "a variable (S times x)".
  const letter = notation.replace(/\(.*$/, '');
  const args = notation.slice(letter.length).replace(/^\(([^,]*)\)$/, '$1');
  return {
    symbol,
    form: subscripted ? 'appliedSubscripted' : 'applied',
    notation,
    question: `What is ${letter} in ${notation}?`,
    options: [
      { id: 'function', label: `the ${label} (${fn})`, meaning: { kind: 'function', name: fn } },
      {
        id: 'variable',
        label: `a variable (${letter} times ${args})`,
        meaning: { kind: 'variable' },
      },
    ],
    defaultOption: silent ? 'function' : 'variable',
    promptOnFirstUse: !silent,
  };
};

const specialFunctions: Interpretation[] = [
  applied('\\Gamma', 'Γ(x)', 'gamma', 'gamma function', { silent: true }),
  applied('\\zeta', 'ζ(s)', 'zeta', 'Riemann zeta function', { silent: true }),
  applied('\\gamma', 'γ(s, x)', 'lowergamma', 'lower incomplete gamma function'),
  applied('\\psi', 'ψ(x)', 'digamma', 'digamma function'),
  applied('S', 'S(x)', 'fresnelS', 'Fresnel integral S'),
  applied('C', 'C(x)', 'fresnelC', 'Fresnel integral C'),
  applied('W', 'W(x)', 'LambertW', 'Lambert W function'),
  applied('B', 'B(a, b)', 'Beta', 'beta function'),
  applied('K', 'K(m)', 'ellipticK', 'complete elliptic integral K'),
  applied('E', 'E(m)', 'ellipticE', 'elliptic integral E'),
  applied('J', 'Jₙ(x)', 'besselJ', 'Bessel function J', { subscripted: true }),
  applied('Y', 'Yₙ(x)', 'besselY', 'Bessel function Y', { subscripted: true }),
  applied('I', 'Iₙ(x)', 'besselI', 'modified Bessel function I', { subscripted: true }),
  applied('K', 'Kₙ(x)', 'besselK', 'modified Bessel function K', { subscripted: true }),
  // An integer sequence written like a function: φ(n) (typed varphi; \\phi, ϕ, stays a letter).
  // Asks, as φ is often an angle.
  applied('\\varphi', 'φ(n)', 'totient', 'Euler totient'),
];

export default specialFunctions;

/**
 * How results print built-in functions when that is not `\name` (sin, log, …) or
 * `\operatorname{name}`: special functions have textbook names like Γ(x), S(x), J_n(x). A
 * document reads them back through interpretations (registries/interpretations/defs/
 * specialFunctions.ts, which must cover every entry here); where it reads one as something else,
 * results use the full name instead (`withFullFunctionNames` in printLatex.ts).
 */
export const FUNCTION_LATEX: Readonly<Record<string, string>> = {
  gamma: '\\Gamma',
  lowergamma: '\\gamma',
  zeta: '\\zeta',
  digamma: '\\psi',
  Beta: '\\operatorname{B}',
  fresnelS: '\\operatorname{S}',
  fresnelC: '\\operatorname{C}',
  LambertW: '\\operatorname{W}',
  besselJ: '\\operatorname{J}',
  besselY: '\\operatorname{Y}',
  besselI: '\\operatorname{I}',
  besselK: '\\operatorname{K}',
  ellipticK: '\\operatorname{K}',
  ellipticE: '\\operatorname{E}',
  totient: '\\varphi',
};

/** Functions whose first argument is written as a subscript: J_n(x) = besselJ(n, x), Li_s(x). */
export const SUBSCRIPT_FIRST: ReadonlySet<string> = new Set([
  'besselJ',
  'besselY',
  'besselI',
  'besselK',
  'Li',
]);

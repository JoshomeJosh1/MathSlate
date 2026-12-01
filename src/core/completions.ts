import { FUNCTION_LATEX } from '../parser/functionNames';
import { GREEK } from '../parser/lexer';
import { builtinFunctions } from '../registries/builtins/functions';
import { interpretationKey } from '../registries/interpretations';
import { textbookNotation } from './specialNotation';
import { units } from '../registries/units';
import { needsBrackets } from './builtinScope';
import { functionLatex } from './decorate';

/**
 * What the `\` menu in a math row offers: only commands MathSlate understands. `latex` is what
 * gets inserted; `#?` marks an empty box to fill in (the first one is selected).
 */
export interface LatexCompletion {
  /** The command name typed after `\`. */
  name: string;
  latex: string;
  description: string;
  /** Heading it is listed under; the menu shows groups in the order they first appear. */
  group: string;
  /** What its tile shows, if not `latex` (a function's name without the brackets). */
  display?: string;
  /** Wide tiles (function names) instead of symbol-sized ones. */
  wide?: boolean;
  /** LaTeX shown small under the tile: another way to type it, "or fresnelS(x)" under S(x). */
  caption?: string;
  /** Other names that find it: the letter of a textbook notation (\S finds fresnelS). */
  aliases?: readonly string[];
  /** The choice that picking it makes (S(x) means the Fresnel integral: `S()` → function). */
  adopts?: { key: string; option: string };
}

const symbols = (group: string, entries: [string, string, string][]): LatexCompletion[] =>
  entries.map(([name, latex, description]) => ({ name, latex, description, group }));

/** A 2×2 matrix and a column vector of empty boxes (grow them with , and ;). */
export const MATRIX_TEMPLATE = '\\begin{bmatrix}#?&#?\\\\#?&#?\\end{bmatrix}';
export const VECTOR_TEMPLATE = '\\begin{bmatrix}#?\\\\#?\\end{bmatrix}';

const STRUCTURES: LatexCompletion[] = [
  ...symbols('Structures', [
    ['frac', '\\frac{#?}{#?}', 'Fraction'],
    ['sqrt', '\\sqrt{#?}', 'Square root'],
    ['nthroot', '\\sqrt[#?]{#?}', 'n-th root'],
    ['binom', '\\binom{#?}{#?}', 'Binomial coefficient (n choose k)'],
    ['mat', MATRIX_TEMPLATE, 'Matrix: "," goes to the next entry, ";" to the next row'],
    ['vec', VECTOR_TEMPLATE, 'Column vector: ";" goes to the next entry'],
  ]),
  ...symbols('Calculus', [
    ['int', '\\int', 'Integral (type _ and ^ for bounds), then dx'],
    ['defint', '\\int_{#?}^{#?}', 'Definite integral, then dx'],
    ['sum', '\\sum_{#?}^{#?}', 'Sum'],
    ['prod', '\\prod_{#?}^{#?}', 'Product'],
    ['lim', '\\lim_{#?\\to#?}', 'Limit'],
    ['partial', '\\partial', 'Partial derivative ∂ (∂/∂x)'],
    ['nabla', '\\nabla', 'Nabla: ∇f gradient, ∇·F divergence, ∇×F curl, ∇²f Laplacian'],
    ['infty', '\\infty', 'Infinity'],
    ['to', '\\to', 'Arrow: in limits (x → 0), or to convert to a unit (→ [km])'],
  ]),
  ...symbols('Results', [
    ['ans', '\\mathrm{ans}', 'The nearest result above'],
    ['out', '\\mathrm{out}', 'An output by its label: type its number next (out3 → out₃)'],
  ]),
  ...symbols('Operators and relations', [
    ['cdot', '\\cdot', 'Multiplication dot'],
    ['times', '\\times', 'Multiplication cross'],
    ['divide', '\\div', 'Division sign'],
    ['pm', '\\pm', 'Plus or minus'],
    ['mp', '\\mp', 'Minus or plus'],
    ['le', '\\le', 'Less than or equal to'],
    ['ge', '\\ge', 'Greater than or equal to'],
    ['ne', '\\ne', 'Not equal to'],
  ]),
];

function greekDescription(name: string): string {
  const capital = name.charAt(0) === name.charAt(0).toUpperCase();
  const base = name.replace(/^var/, '').toLowerCase();
  return `${capital ? 'Capital Greek' : 'Greek'} letter ${base}${name.startsWith('var') ? ' (variant)' : ''}`;
}

/** log with a base box to fill in (log_2 8, log_a x), listed right after log. */
const LOG_BASE: LatexCompletion = {
  name: 'loga',
  latex: '\\log_{#?}',
  display: '\\log_{a}',
  description: 'Logarithm to base a: fill in the base, then type the argument',
  group: 'Exponentials and logarithms',
  wide: true,
};

const SPECIAL_FUNCTIONS = 'Special functions';
const INTEGER_SEQUENCES = 'Integer sequences';

const sample = (args: string) => `\\left(${args.replace(/\s+/g, '')}\\right)`;

/**
 * A special function's tile: its notation with sample arguments, S(x), found by the letter too
 * (\S), and underneath the other way to type it, "or fresnelS(x)" (LaTeX). Picking it inserts the
 * notation and answers the document's question for the letter. Where the document reads the
 * letter as something else (`fullNames`, see core/specialNotation.ts), the full name instead,
 * which always means it. Functions with only one name (erf, Si) have no caption.
 */
function specialTile(name: string, fullNames: ReadonlySet<string>): Partial<LatexCompletion> {
  const notation = textbookNotation(name);
  const textbook = FUNCTION_LATEX[name];
  if (!notation || !textbook) return { display: `${functionLatex(name)}${sample('x')}` };
  const { interpretation: i, option } = notation;
  const [, letter = '', args = 'x'] = /^([^(]*)\((.*)\)$/.exec(i.notation ?? '') ?? [];
  const subscripted = i.form === 'appliedSubscripted';
  // The full name takes the subscript as its first argument: besselJ(n, x).
  const full = `${functionLatex(name)}${sample(subscripted ? 'n,x' : args)}`;
  if (fullNames.has(name)) {
    return { display: full, caption: `\\text{${letter} is yours here}` };
  }
  return {
    latex: `${textbook}${subscripted ? '_{#?}' : ''}\\left(#?\\right)`,
    display: `${textbook}${subscripted ? '_{n}' : ''}${sample(subscripted ? 'x' : args)}`,
    caption: `\\text{or }${full}`,
    aliases: [i.symbol.replace(/^\\/, '')],
    adopts: { key: interpretationKey(i), option: option.id },
  };
}

/**
 * An integer sequence's tile, like a special function's: its letter, C_n, found by \C too, with
 * "or catalan(n)" underneath; picking it inserts C_{▢} and reads C as the Catalan numbers. Where
 * the document's C is its own, catalan(n). Sequences without a letter (bell, totient) show
 * their name with brackets, without a caption.
 */
function sequenceTile(name: string, fullNames: ReadonlySet<string>): Partial<LatexCompletion> {
  const full = `${functionLatex(name)}${sample('n')}`;
  const notation = textbookNotation(name);
  if (!notation) return { display: full };
  // Written like a function, ϕ(n) for totient: a tile like a special function's.
  if (notation.interpretation.form !== 'subscripted') return specialTile(name, fullNames);
  const { interpretation: i, option } = notation;
  if (fullNames.has(name)) return { display: full, caption: `\\text{${i.symbol} is yours here}` };
  return {
    latex: `${i.symbol}_{#?}`,
    display: `${i.symbol}_{n}`,
    caption: `\\text{or }${full}`,
    aliases: [i.symbol],
    adopts: { key: interpretationKey(i), option: option.id },
  };
}

/**
 * Every completion, in display order: structures, Greek letters, then functions by group.
 * `fullNames`: special functions the document reads by full name only (their letter is its own).
 */
export function latexCompletions(fullNames: ReadonlySet<string> = new Set()): LatexCompletion[] {
  // Greek letters that also name a special function say so (Γ: "…; Γ(x) is the gamma function").
  const functionByLatex = new Map<string, string>();
  for (const f of builtinFunctions.values()) {
    const latex = FUNCTION_LATEX[f.name];
    if (latex && !functionByLatex.has(latex)) functionByLatex.set(latex, f.description);
  }
  const greek = [...GREEK]
    .filter((name) => name !== 'ell')
    .map((name) => {
      const fn = functionByLatex.get(`\\${name}`);
      return {
        name,
        latex: `\\${name}`,
        description: greekDescription(name) + (fn ? `; with brackets: ${fn}` : ''),
        group: /^[A-Z]/.test(name) ? 'Capital Greek letters' : 'Greek letters',
      };
    });
  const functions = [...builtinFunctions.values()]
    .filter((f) => /^[A-Za-z]{2,}$/.test(f.name) && !GREEK.has(f.name))
    .map((f) => ({
      name: f.name,
      // Functions that need brackets come with them, the first argument box selected.
      latex: functionLatex(f.name) + (needsBrackets(f) ? '\\left(#?\\right)' : ''),
      display: functionLatex(f.name),
      description: f.description,
      group: f.group ?? 'Functions',
      wide: true,
      ...(f.group === SPECIAL_FUNCTIONS ? specialTile(f.name, fullNames) : {}),
      ...(f.group === INTEGER_SEQUENCES ? sequenceTile(f.name, fullNames) : {}),
    }))
    .flatMap((c) => (c.name === 'log' ? [c, LOG_BASE] : [c]));
  // Units, by group; typed by symbol (\km), or by name when the symbol is not plain letters (\ohm)
  // or already names something else (\minute: \min is the function).
  const taken = new Set([...STRUCTURES, ...greek, ...functions].map((c) => c.name));
  const unitEntries = [...units.values()]
    .filter((u) => u.inMenu)
    .map((u) => ({
      name:
        /^[A-Za-z]+$/.test(u.symbol) && !taken.has(u.symbol)
          ? u.symbol
          : u.name.replace(/\s*\(.*\)$/, '').replace(/[^A-Za-z]/g, ''),
      latex: `\\unit{${u.symbol}}`,
      description: u.name,
      group: `Units: ${u.group.toLowerCase()}`,
    }))
    .sort((a, b) => a.group.localeCompare(b.group));
  return [...STRUCTURES, ...greek, ...functions, ...unitEntries];
}

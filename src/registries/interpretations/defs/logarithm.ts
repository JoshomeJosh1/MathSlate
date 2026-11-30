import type { Interpretation } from '../types';

/**
 * log without a base: base 10 by default (as on calculators), or the natural logarithm, as in
 * much of mathematics and programming. Silent; the row badge switches it. A base written as a
 * subscript (log_2 x) or a second argument (log(x, 2)) always means that base, and results print
 * base 10 as log_{10} where the document reads log as ln (core/specialNotation.ts).
 */
const logarithm: Interpretation = {
  symbol: 'log',
  form: 'applied',
  notation: 'log(x)',
  question: 'Use log(x) for the base-10 logarithm, or the natural logarithm ln(x)?',
  options: [
    { id: 'log10', label: 'base-10 logarithm', meaning: { kind: 'function', name: 'log' } },
    { id: 'ln', label: 'natural logarithm', meaning: { kind: 'function', name: 'ln' } },
  ],
  defaultOption: 'log10',
  promptOnFirstUse: false,
};

export default logarithm;

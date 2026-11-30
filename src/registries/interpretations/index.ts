import type { Interpretation, InterpretationOption, Meaning } from './types';

export type { Interpretation, InterpretationOption, Meaning } from './types';

// Every module in defs/ is picked up automatically (Vite resolves this glob at build time). A
// module exports one interpretation or a list of them.
const modules = import.meta.glob<{ default: Interpretation | readonly Interpretation[] }>(
  './defs/*.ts',
  { eager: true },
);

/**
 * Where a document stores its choice for an interpretation (`Doc.interpretations`): the symbol
 * for bare and subscripted forms ('i', 'C'), with "()" for applied ones ('C()': Fresnel C, which
 * is a separate choice from C_n, the Catalan numbers; 'K_()': Bessel K_n).
 */
export function interpretationKey(i: Pick<Interpretation, 'symbol' | 'form'>): string {
  switch (i.form) {
    case 'bare':
    case 'subscripted':
      return i.symbol;
    case 'applied':
      return `${i.symbol}()`;
    case 'appliedSubscripted':
      return `${i.symbol}_()`;
  }
}

const asList = (d: Interpretation | readonly Interpretation[]): readonly Interpretation[] =>
  'symbol' in d ? [d] : d;

export const interpretations: readonly Interpretation[] = Object.values(modules).flatMap((m) =>
  asList(m.default),
);

const byFormAndSymbol = new Map(interpretations.map((i) => [`${i.form}:${i.symbol}`, i]));
const byKey = new Map(interpretations.map((i) => [interpretationKey(i), i]));

export function findInterpretation(
  symbol: string,
  form: Interpretation['form'],
): Interpretation | undefined {
  return byFormAndSymbol.get(`${form}:${symbol}`);
}

export function interpretationByKey(key: string): Interpretation | undefined {
  return byKey.get(key);
}

/** How an interpretation's notation reads in prompts and badges: 'S(x)', 'Cₙ', 'π'. */
export function notationOf(i: Interpretation): string {
  return i.notation ?? (i.form === 'subscripted' ? `${i.symbol}ₙ` : i.symbol);
}

/** The option in effect for a symbol given the document's choices (falls back to the default). */
export function chosenOption(
  interpretation: Interpretation,
  choices: Readonly<Record<string, string>>,
): InterpretationOption | undefined {
  const id = choices[interpretationKey(interpretation)] ?? interpretation.defaultOption;
  return (
    interpretation.options.find((o) => o.id === id) ??
    interpretation.options.find((o) => o.id === interpretation.defaultOption)
  );
}

/** The function an applied interpretation can stand for (fresnelS for S(x)). */
export function functionOption(
  interpretation: Interpretation,
): (InterpretationOption & { meaning: { kind: 'function'; name: string } }) | undefined {
  return interpretation.options.find(
    (o): o is InterpretationOption & { meaning: { kind: 'function'; name: string } } =>
      o.meaning.kind === 'function',
  );
}

export function meaningOf(
  symbol: string,
  form: Interpretation['form'],
  choices: Readonly<Record<string, string>>,
): { interpretation: Interpretation; option: InterpretationOption; meaning: Meaning } | undefined {
  const interpretation = findInterpretation(symbol, form);
  const option = interpretation && chosenOption(interpretation, choices);
  return interpretation && option ? { interpretation, option, meaning: option.meaning } : undefined;
}

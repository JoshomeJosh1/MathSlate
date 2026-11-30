import { notationOf, type Interpretation } from '../../registries/interpretations';

/**
 * Notation whose meaning is the document's choice (`Doc.interpretations`): built-in sequences on
 * subscripted letters (is C_5 the 5th Catalan number or a name of its own?) and special functions
 * in textbook notation (is S(x) the Fresnel integral or S times x?). Undecided notation asks
 * (the prompt, under the first row that uses it); a row using it shows a badge that changes it.
 */

/** "C_n for …" → "Cₙ for …": the question's subscript n, readable as text. */
const readable = (text: string) => text.replace(/_n\b/g, 'ₙ');

const isFunction = (i: Interpretation) => i.form === 'applied' || i.form === 'appliedSubscripted';

const optionLabel = (i: Interpretation, o: Interpretation['options'][number]) => {
  if (o.meaning.kind === 'variable') {
    // "Product: S·(…)", as typed.
    return isFunction(i)
      ? `Product: ${notationOf(i).replace(/\(.*$/, '')}·(…)`
      : 'Keep as a variable';
  }
  return o.label.charAt(0).toUpperCase() + o.label.slice(1);
};

export function SequencePrompt({
  interpretation,
  chosen,
  onChoose,
}: {
  interpretation: Interpretation;
  /** The option in effect, if the document has chosen one. */
  chosen: string | undefined;
  onChoose: (optionId: string) => void;
}) {
  return (
    <div className="sequence-prompt" role="group" aria-label="Meaning of a notation">
      <span>{readable(interpretation.question)}</span>
      {interpretation.options.map((o) => (
        <button
          key={o.id}
          className={o.id === chosen ? 'chosen' : undefined}
          aria-pressed={o.id === chosen}
          onMouseDown={(e) => {
            e.preventDefault(); // keep the row's focus
          }}
          onClick={() => {
            onChoose(o.id);
          }}
        >
          {optionLabel(interpretation, o)}
        </button>
      ))}
    </div>
  );
}

/**
 * "pₙ prime", "S(x) Fresnel integral S": notation this row reads with a built-in meaning, or
 * "Cₙ variable" / "S(x) product" once the document chose the ordinary meaning (so it can be
 * switched back); clicking shows the choice again.
 */
export function SequenceBadge({
  interpretation,
  optionId,
  chosen,
  onClick,
}: {
  interpretation: Interpretation;
  optionId: string;
  /** The document chose this meaning (rather than it being the default). */
  chosen: boolean;
  onClick: () => void;
}) {
  const option = interpretation.options.find((o) => o.id === optionId);
  if (!option) return null;
  const special = option.meaning.kind !== 'variable';
  if (!special && !chosen) return null;
  const notation = notationOf(interpretation);
  const kind = isFunction(interpretation) ? 'function' : 'sequence';
  const ordinary = isFunction(interpretation) ? 'product' : 'variable';
  return (
    <button
      className={`sequence-badge${special ? '' : ' plain'}`}
      title={
        special
          ? `${notation} means the ${option.label} ${kind === 'sequence' ? 'sequence ' : ''}here. Click to change.`
          : `${notation} is ${isFunction(interpretation) ? 'a product' : 'an ordinary name'} here. Click to use it as a built-in ${kind}.`
      }
      onClick={onClick}
    >
      {notation} {special ? option.label.replace(/^n-th /, '') : ordinary}
    </button>
  );
}

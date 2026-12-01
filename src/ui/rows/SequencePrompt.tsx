import { notationOf, type Interpretation } from '../../registries/interpretations';

/**
 * Notation whose meaning is the document's choice (`Doc.interpretations`): built-in sequences on
 * subscripted letters (is C_5 the 5th Catalan number or a name of its own?) and special functions
 * in textbook notation (is S in S(x) the Fresnel integral, or a variable times x?). Undecided notation asks
 * (the prompt, under the first row that uses it); a row using it shows a badge that changes it.
 */

/** "C_n for …" → "Cₙ for …": the question's subscript n, readable as text. */
const readable = (text: string) => text.replace(/_n\b/g, 'ₙ');

const isFunction = (i: Interpretation) => i.form === 'applied' || i.form === 'appliedSubscripted';

/** Textbook notation for a special function (S(x)), which could also be a variable times (x). */
const isSpecialFunction = (i: Interpretation) =>
  isFunction(i) && i.options.some((o) => o.meaning.kind === 'variable');

/** The letter of a function notation: 'S(x)' → 'S', 'Jₙ(x)' → 'Jₙ'. */
const letterOf = (i: Interpretation) => notationOf(i).replace(/\(.*$/, '');

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const optionLabel = (i: Interpretation, o: Interpretation['options'][number]) =>
  o.meaning.kind === 'variable' && !isFunction(i) ? 'Keep as a variable' : capitalized(o.label);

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
      {isSpecialFunction(interpretation) && (
        <span className="sequence-prompt-hint">
          or define {interpretation.notation} = … for your own function
        </span>
      )}
    </div>
  );
}

/**
 * "pₙ prime", "S = fresnelS" (as the notes under results say), "log(x) base-10 logarithm":
 * notation this row reads with a built-in meaning, or "Cₙ variable" / "S variable" once the
 * document chose the ordinary meaning (so it can be switched back); clicking shows the choice
 * again.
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
  if (isSpecialFunction(interpretation)) {
    const letter = letterOf(interpretation);
    const fn = option.meaning.kind === 'function' ? option.meaning.name : null;
    return (
      <button
        className={`sequence-badge${fn ? '' : ' plain'}`}
        title={
          fn
            ? `${letter} is ${option.label} here. Click to change.`
            : `${letter} is a variable here: ${notation} is ${letter} times the brackets. Click to change.`
        }
        onClick={onClick}
      >
        {fn ? `${letter} = ${fn}` : `${letter} variable`}
      </button>
    );
  }
  const kind = isFunction(interpretation) ? 'function' : 'sequence';
  return (
    <button
      className={`sequence-badge${special ? '' : ' plain'}`}
      title={
        special
          ? `${notation} means the ${option.label} ${kind === 'sequence' ? 'sequence ' : ''}here. Click to change.`
          : `${notation} is an ordinary name here. Click to use it as a built-in ${kind}.`
      }
      onClick={onClick}
    >
      {notation} {special ? option.label.replace(/^n-th /, '') : 'variable'}
    </button>
  );
}

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState, type MouseEvent, type Ref } from 'react';
import type { LatexCompletion } from '../../core/completions';
import { bracketOnlyShortcuts, functionMacros } from '../../core/decorate';
import type { RowView } from '../../core/engine';
import type { InputRow } from '../../document/model';
import { commands, type Command } from '../../registries/commands';
import {
  interpretationByKey,
  interpretationKey,
  type Interpretation,
} from '../../registries/interpretations';
import { MathEditor, type EditorKeyAction, type MathEditorHandle } from '../editor';
import { CommandPalette, type PaletteMode } from './CommandPalette';
import { NoteEditor } from './NoteEditor';
import { OutputRow } from './OutputRow';
import { RowDebug, RowError } from './RowDiagnostics';
import { SequenceBadge, SequencePrompt } from './SequencePrompt';
import { SuggestionChips } from './SuggestionChips';

// Built-in functions display as single units (\lcm) and lcm/gcd/binomial need brackets.
const FUNCTION_MACROS = functionMacros();
const BRACKET_ONLY = bracketOnlyShortcuts();

/** Which part of a dashed outline around several rows a row draws (top, sides, bottom). */
export type OutlinePiece = 'only' | 'first' | 'middle' | 'last';

interface Props {
  row: InputRow;
  view: RowView | undefined;
  /** Math rows' number (counting math rows only). */
  number: number;
  showDebug: boolean;
  focused: boolean;
  /** Shown indented, as a row of a folder. */
  inFolder: boolean;
  /** While dragging: this row's piece of the outline around the group the dragged row joins. */
  dropOutline: OutlinePiece | null;
  /** Folders: how many rows they hold (shown when collapsed). */
  folderSize: number;
  selected: boolean;
  /** Rows of a folder that is being dragged (they move with it). */
  movingWithFolder: boolean;
  editorRef: Ref<MathEditorHandle>;
  onChange: (latex: string) => void;
  onKeyAction: (action: EditorKeyAction) => void;
  onFocus: () => void;
  onBlur: () => void;
  /** Inline shortcuts for the math editor (defined multi-letter names → upright). */
  shortcuts: Readonly<Record<string, string>>;
  /** Click on the row number: Shift selects; on a folder, a plain click collapses/expands. */
  onGutterClick: (event: MouseEvent) => void;
  onDelete: () => void;
  onAddCommand: (command: Command, args?: Record<string, string>) => void;
  onSetOutputArgs: (outputId: string, args: Record<string, string>) => void;
  onRemoveOutput: (outputId: string) => void;
  /** Puts the caret back in the row (after the command palette closes). */
  onReturnFocus: () => void;
  onPromote: (latexRows: string[]) => void;
  /**
   * Notation this row asks about (C_n, S(x)): the first row using one the document has not
   * decided.
   */
  sequencePrompts: readonly Interpretation[];
  /** The document's choices of meaning, by interpretation key. */
  choices: Readonly<Record<string, string>>;
  onChooseInterpretation: (key: string, optionId: string) => void;
  /** Special functions results print by full name (see core/specialNotation.ts). */
  fullNames: ReadonlySet<string>;
  /** What the `\` menu offers: only commands MathSlate understands (core/completions.ts). */
  completions: readonly LatexCompletion[];
}

/**
 * One input row (math, note or folder title) with its diagnostics, output rows and suggestions;
 * drags as a unit.
 */
export function RowItem(props: Props) {
  const { row, view, number, showDebug, focused, editorRef } = props;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id, transition: { duration: 150, easing: 'ease-out' } });
  /** The command palette, when open: adding a command, or editing an output's arguments. */
  const [palette, setPalette] = useState<(PaletteMode & { outputId?: string }) | null>(null);
  /** A badge was clicked: the choice for its notation (interpretation key) is shown again. */
  const [choosing, setChoosing] = useState<string | null>(null);
  // Notation this row reads with a built-in meaning or asked about (p_5, C_3, S(x)), and the
  // option used. Constants (e, i, π) have no badge.
  const sequenceUses = [...(view?.analysis.interpretations ?? [])].flatMap(([key, option]) => {
    const interpretation = interpretationByKey(key);
    return interpretation && interpretation.form !== 'bare' ? [{ interpretation, option }] : [];
  });
  const prompts = [
    ...props.sequencePrompts,
    ...sequenceUses
      .map((u) => u.interpretation)
      .filter((i) => interpretationKey(i) === choosing && !props.sequencePrompts.includes(i)),
  ];
  const closePalette = () => {
    setPalette(null);
    props.onReturnFocus();
  };
  const isNote = row.kind === 'note';
  const isFolder = row.kind === 'folder';
  const isMath = !row.kind;
  const classes = [
    'row-item',
    isDragging && 'dragging',
    isNote && 'note',
    isFolder && 'folder',
    isFolder && row.collapsed && 'collapsed',
    props.inFolder && 'in-folder',
    props.selected && 'selected',
    props.movingWithFolder && 'moving-with-folder',
    props.dropOutline && `drop-outline drop-${props.dropOutline}`,
  ].filter(Boolean);

  const gutterLabel = isFolder
    ? `Folder: ${row.collapsed ? 'expand' : 'collapse'} (click), drag to reorder`
    : `${isNote ? 'Note' : `Row ${number}`}, drag to reorder, Shift+click to select`;

  return (
    <div
      ref={setNodeRef}
      className={classes.join(' ')}
      data-row-id={row.id}
      // Translate only: dnd-kit's transform also scales a row to the size of the row it is over,
      // which stretches rows of different heights.
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className="input-row">
        <button
          ref={setActivatorNodeRef}
          className="row-gutter"
          title={gutterLabel}
          aria-label={gutterLabel}
          aria-expanded={isFolder ? !row.collapsed : undefined}
          {...attributes}
          {...listeners}
          onClick={props.onGutterClick}
        >
          {isFolder ? (row.collapsed ? '▸' : '▾') : isNote ? '"' : number}
        </button>
        {isMath ? (
          <MathEditor
            ref={editorRef}
            value={row.latex}
            onChange={props.onChange}
            onKeyAction={(action) => {
              if (action === 'palette') setPalette({ kind: 'add' });
              else props.onKeyAction(action);
            }}
            onFocus={props.onFocus}
            onBlur={props.onBlur}
            shortcuts={props.shortcuts}
            macros={FUNCTION_MACROS}
            bracketOnly={BRACKET_ONLY}
            completions={props.completions}
            onCompletion={(c) => {
              // S(x) or C_n picked from the menu means the Fresnel integral or the Catalan
              // numbers: answer the slate's question.
              if (c.adopts && !(c.adopts.key in props.choices)) {
                props.onChooseInterpretation(c.adopts.key, c.adopts.option);
              }
            }}
            ariaLabel={`Input row ${number}`}
            error={view?.error?.span ? { latex: view.analysis.latex, ...view.error.span } : null}
          />
        ) : (
          <NoteEditor
            ref={editorRef}
            value={row.latex}
            onChange={props.onChange}
            onKeyAction={props.onKeyAction}
            onFocus={props.onFocus}
            variant={isFolder ? 'folder' : 'note'}
          />
        )}
        {isFolder && row.collapsed && (
          <span className="folder-size">
            {props.folderSize} {props.folderSize === 1 ? 'row' : 'rows'}
          </span>
        )}
        {isMath &&
          sequenceUses.map(({ interpretation, option }) => (
            <SequenceBadge
              key={interpretationKey(interpretation)}
              interpretation={interpretation}
              optionId={option}
              chosen={interpretationKey(interpretation) in props.choices}
              onClick={() => {
                const key = interpretationKey(interpretation);
                setChoosing((c) => (c === key ? null : key));
              }}
            />
          ))}
        <button
          className="row-delete"
          title={isFolder ? 'Delete folder (keeps its rows)' : 'Delete row'}
          aria-label={isFolder ? 'Delete folder' : 'Delete row'}
          onClick={props.onDelete}
        >
          ×
        </button>
      </div>
      {isMath && !view?.error && view?.analysis.notice && (
        <div className="row-notice">{view.analysis.notice}</div>
      )}
      {isMath && view?.error && row.latex !== '' && (
        <RowError
          latex={row.latex}
          message={view.error.message}
          // The field marks where the error is; Debug also shows it in the LaTeX.
          {...(view.error.span && showDebug ? { span: view.error.span } : {})}
        />
      )}
      {isMath &&
        prompts.map((interpretation) => (
          <SequencePrompt
            key={interpretationKey(interpretation)}
            interpretation={interpretation}
            chosen={props.choices[interpretationKey(interpretation)]}
            onChoose={(optionId) => {
              props.onChooseInterpretation(interpretationKey(interpretation), optionId);
              setChoosing(null);
            }}
          />
        ))}
      {isMath && showDebug && <RowDebug latex={row.latex} analysis={view?.analysis} />}
      {isMath && palette && (
        <CommandPalette
          mode={palette}
          context={view?.context ?? null}
          suggested={view?.suggestions.map((s) => s.command) ?? []}
          onAttach={(commandId, args) => {
            const outputId = palette.outputId;
            const command = commands.get(commandId);
            if (outputId) props.onSetOutputArgs(outputId, args);
            else if (command) props.onAddCommand(command, args);
            closePalette();
          }}
          onClose={closePalette}
        />
      )}
      {isMath &&
        view?.outputs.map((o) => (
          <OutputRow
            key={o.id}
            output={o}
            fullNames={props.fullNames}
            onPromote={props.onPromote}
            {...(o.commandId === 'auto'
              ? {}
              : {
                  onRemove: () => {
                    props.onRemoveOutput(o.id);
                  },
                })}
            {...(commands.get(o.commandId)?.params?.length
              ? {
                  onEditArgs: () => {
                    const spec = row.outputs.find((s) => s.id === o.id);
                    setPalette({
                      kind: 'edit',
                      commandId: o.commandId,
                      args: spec?.args ?? {},
                      outputId: o.id,
                    });
                  },
                }
              : {})}
          />
        ))}
      {isMath && focused && view && (
        <SuggestionChips
          suggestions={view.suggestions.slice(0, 5)}
          onPick={(command) => {
            props.onAddCommand(command);
          }}
          onMore={() => {
            setPalette({ kind: 'add' });
          }}
        />
      )}
    </div>
  );
}

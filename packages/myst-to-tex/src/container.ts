import type { GenericNode } from 'myst-common';
import type { Image, Table, Code, Math } from 'myst-spec';
import { select } from 'unist-util-select';
import { getColumnWidths } from './tables.js';
import type { Handler } from './types.js';
import { addIndexEntries } from './utils.js';

export enum CaptionKind {
  fig = 'fig',
  eq = 'eq',
  code = 'code',
  table = 'table',
}

function getClasses(className?: string) {
  const classes =
    className
      ?.split(' ')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => !!s) ?? [];
  return [...new Set(classes)];
}

function switchKind(node: Image | Table | Code | Math) {
  switch (node.type as string) {
    case 'iframe':
    case 'image':
      return CaptionKind.fig;
    case 'table':
      return CaptionKind.table;
    case 'code':
      return CaptionKind.code;
    case 'math':
      return CaptionKind.eq;
    default:
      return null;
  }
}

export function determineCaptionKind(node: GenericNode): CaptionKind | null {
  let kind = switchKind(node as any);
  node.children?.forEach((n) => {
    const nKind = determineCaptionKind(n);
    if (!kind) {
      kind = nKind;
    } else if (nKind) {
      // If there are multiple node kinds, revert to figure
      kind = CaptionKind.fig;
    }
  });
  return kind;
}

function nodeToCommand(node: Image | Table | Code | Math) {
  const kind = determineCaptionKind(node);
  const classes = getClasses((node as any).class);
  const fullWidth = classes.includes('full-width') || classes.includes('w-full');
  switch (kind) {
    case CaptionKind.fig:
      return fullWidth ? 'figure*' : 'figure';
    case CaptionKind.table:
      return fullWidth ? 'table*' : 'table';
    case CaptionKind.code:
      // TODO full width code
      return 'figure';
    case CaptionKind.eq:
      return 'figure'; // not sure what to do here.
    default:
      return 'figure';
  }
}

const FLOAT_KEYWORD_MAP: Record<string, string> = {
  here: 'h',
  top: 't',
  bottom: 'b',
  page: 'p',
};

/**
 * Parse a `:float:` directive value into a LaTeX float placement specifier.
 *
 * @param value    - The `:float:` option value (e.g. `'here top'`, `'false'`, `'true'`)
 * @param relaxed  - Whether to prepend `!` (the LaTeX override modifier) to the
 *                   placement string (from the separate `:float-relaxed:` option)
 *
 * Accepted formats for `value`:
 * - `undefined`        → `undefined` (caller falls back to default)
 * - `''` / `'true'`    → `'htbp'` (or `'!htbp'` when `relaxed` is true)
 * - `'false'`          → `'H'` (requires `float` package, ignores `relaxed`)
 * - Keywords: `'here'`, `'top'`, `'bottom'`, `'page'` or combinations
 *   separated by spaces / hyphens (e.g. `'here top'`, `'top-bottom'`)
 */
export function parseFloatPlacement(
  value: string | undefined,
  relaxed?: boolean,
): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === '' || trimmed === 'true') {
    return relaxed ? '!htbp' : 'htbp';
  }
  if (trimmed === 'false') return 'H';

  // Split on whitespace and hyphens to support "here top", "top-bottom", etc.
  const parts = trimmed.split(/[\s-]+/).filter((s) => s !== '');
  let result = '';
  for (const part of parts) {
    const mapped = FLOAT_KEYWORD_MAP[part];
    if (mapped) result += mapped;
  }

  if (!result) return relaxed ? '!htbp' : 'htbp'; // unrecognised value → safe default
  return relaxed ? `!${result}` : result;
}

function nodeToLaTeXOptions(node: Image | Table | Code | Math) {
  const floatValue = (node as any).float as string | undefined;
  const strict = (node as any).floatStrict as boolean | undefined;
  const relaxed = !(strict ?? false);

  // If the node has an explicit :float: value, use it
  if (floatValue !== undefined) {
    return parseFloatPlacement(floatValue, relaxed);
  }

  // Default behaviour when :float: is not specified
  const kind = determineCaptionKind(node);
  switch (kind) {
    case CaptionKind.fig:
    case CaptionKind.table:
      return relaxed ? '!htbp' : 'htbp';
    case CaptionKind.code:
      return relaxed ? '!h' : 'h';
    case CaptionKind.eq:
    default:
      return undefined;
  }
}

export const containerHandler: Handler = (node, state) => {
  if (state.data.isInTable) {
    state.renderChildren(node);
    return;
  }

  // Handle table containers with multipage: true separately
  // These will not be floating environments.
  // Check both the container's multipage flag (set by {table} directive) and
  // the child table node's multipage flag (set by {list-table} / {csv-table} directives).
  const childTableNode = node.children?.find((child: GenericNode) => child.type === 'table');
  const isMultipage =
    (node as any).multipage === true || (childTableNode as any)?.multipage === true;
  if (node.kind === 'table' && isMultipage) {
    if (node.landscape) {
      state.usePackages('pdflscape');
      state.write('\\begin{landscape}');
      state.ensureNewLine();
    }

    const captionNode = node.children?.find((child: GenericNode) => child.type === 'caption');
    const label = node.label ?? node.identifier;

    // Set up state for renderNodeToLatex (table renderer) to handle longtable caption
    state.data.isCapturingForLongTable = true;
    state.data.captionNodeForLongTable = captionNode;
    state.data.labelForLongTable = label;
    state.data.isLongTableEnumerated = node.enumerated ?? !!label;

    const lastContainer = state.data.isInContainer;
    state.data.isInContainer = true;

    if (childTableNode) {
      // Directly call the handler for the table node.
      // 'node' (the container) is passed as the parent argument.
      const tableClasses = getClasses(node.class).sort();
      if (tableClasses.length > 0) {
        state.data.hasTableWrap = true;
        for (const cls of tableClasses) {
          state.write(`\\mystmdtablewrapskin{${cls}}{%\n`);
        }
      }
      state.handlers.table(childTableNode, state, node);
      if (tableClasses.length > 0) {
        for (let i = tableClasses.length - 1; i >= 0; i--) {
          state.write('\n}%');
        }
      }
    } else {
      state.warn('Container with kind:table and multipage:true has no table child.');
      // Fallback: render all children if no specific table node is found
      // This might lead to unexpected behavior if caption is rendered by default captionHandler.
      state.renderChildren(node);
    }

    // Clean up state
    state.data.isCapturingForLongTable = undefined;
    state.data.captionNodeForLongTable = undefined;
    state.data.labelForLongTable = undefined;
    state.data.isLongTableEnumerated = undefined;
    state.data.isInContainer = lastContainer; // Restore isInContainer

    if (node.landscape) {
      state.ensureNewLine();
      state.write('\\end{landscape}');
    }
    addIndexEntries(node, state);
    state.closeBlock(node); // Handles potential \bigskip
    return; // Exit early, skipping float environment
  }

  // Existing logic for floating figures and tables (non-multipage or multipage handled by figure float)
  const table = select('table', node) as Table | undefined;
  const containsTable = !!table;
  // The `multipage` variable here refers to the container's property, which might be true
  // if it's a long figure that happens to contain a table, distinct from a table
  // directive explicitly setting :multipage: true (handled above).
  const multipageContainer = (node as any).multipage || (node as any).multiPage;

  let tableInfo: ReturnType<typeof getColumnWidths> | undefined;
  // getColumnWidths was used here if multipageContainer was true for a longtable command.
  // This is tricky because renderNodeToLatex for table also calls getColumnWidths.
  // For now, let's remove passing columnSpec to \begin{longtable} from here,
  // as renderNodeToLatex (for tables) will handle it if it decides to make a longtable.
  // If it's a non-multipage container but contains a table that itself is :multipage: true,
  // that's a more complex case. Assume container's multipage status dictates the float/non-float.

  let before: string | undefined;
  let after: string | undefined;
  if (node.landscape) {
    state.usePackages('pdflscape');
    before = '\\begin{landscape}';
    after = '\\end{landscape}';
  }

  const { enumerated, label, identifier } = node;
  const localId = label ?? identifier ?? undefined;

  // Determine command (figure, table, figure*, table*)
  // If multipageContainer is true AND it contains a table, this used to be 'longtable'.
  // This path is now for floating environments. If it's a `multipageContainer` (e.g. long figure)
  // it should still be a float (e.g. figure*).
  // `renderNodeToLatex` for table will decide if the *table itself* becomes longtable.
  const command = nodeToCommand(node); // nodeToCommand considers full-width for * suffix
  // `nodeToCommand` returns 'table' or 'table*' if node.kind is 'table'.
  // It returns 'figure' or 'figure*' otherwise. This is for the float environment.

  const bracketOpts = nodeToLaTeXOptions(node); // LaTeX options like [!htbp]

  // The [H] specifier requires the float package
  if (bracketOpts === 'H') {
    state.usePackages('float');
  }

  if (before) state.write(before);
  state.write(`\\begin{${command}}${bracketOpts ? `[${bracketOpts}]` : ''}\n`);

  // Centering: not for `table*` or `figure*` typically, but can be inside.
  // Original logic: if (!multipage || !containsTable) state.write('\\centering');
  // If command ends with *, it's a full-width float, centering might be different or implicit.
  // For now, retain centering for non-starred floats.
  if (!command.endsWith('*')) {
    state.write('\\centering');
  }
  state.ensureNewLine();

  state.data.longFigure = multipageContainer; // Used by table renderer if table's own :multipage is not set
  const lastContainer = state.data.isInContainer;
  state.data.isInContainer = true;
  state.data.nextCaptionNumbered = enumerated ?? !!localId;
  state.data.nextCaptionId = localId;

  const tableClasses = node.kind === 'table' ? getClasses(node.class).sort() : [];
  if (tableClasses.length > 0) {
    state.data.hasTableWrap = true;
    for (const cls of tableClasses) {
      state.write(`\\mystmdtablewrapskin{${cls}}{%\n`);
    }
  }

  // For {table} directive, :width: is stored on the container node; propagate it to the
  // child table node so renderNodeToLatex can compute column widths relative to table width.
  if ((node as any).width) {
    const tableChild = node.children?.find((c: GenericNode) => c.type === 'table');
    if (tableChild && !(tableChild as any).width) {
      (tableChild as any).width = (node as any).width;
    }
  }

  state.renderChildren(node); // Renders caption and then the content (image, table, etc.)

  state.trimEnd();
  if (tableClasses.length > 0) {
    for (let i = tableClasses.length - 1; i >= 0; i--) {
      state.write('\n}%');
    }
  }
  state.data.longFigure = undefined;
  state.data.isInContainer = lastContainer;
  state.write(`\n\\end{${command}}`);
  if (after) state.write(after);
  addIndexEntries(node, state);
  state.closeBlock(node);
};

export const captionHandler: Handler = (node, state) => {
  if (state.data.isInTable && node.type !== CaptionKind.table) {
    // Skip captions in tables
    return null;
  }
  state.ensureNewLine(true);
  const { nextCaptionNumbered: numbered, nextCaptionId: id } = state.data;
  // For unnumbered captions, use \caption* (no brackets needed).
  // For numbered captions, use \caption (without empty brackets) so that
  // the full caption text appears in the List of Tables/Figures.
  // Previously this used 'caption[]' which produced \caption[]{...},
  // causing blank entries in the ToC.  See https://tex.stackexchange.com/a/48313
  const command = numbered === false ? 'caption*' : 'caption';
  const after = numbered && id ? `\\label{${id}}` : '';
  state.renderInlineEnvironment(node, command, { after });
};

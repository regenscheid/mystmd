import type { GenericNode } from 'myst-common';
import type { Table, TableRow, TableCell as SpecTableCell } from 'myst-spec';
import type { ITexSerializer } from './types.js';
import { addIndexEntries } from './utils.js';

export const TOTAL_TABLE_WIDTH = 886;

type TableCell = SpecTableCell & { colspan?: number; width?: number | string };

export function renderAutoFitColumn(align?: 'left' | 'center' | 'right'): string {
  switch (align) {
    case 'center':
      return 'C';
    case 'right':
      return 'R';
    default:
      return 'L';
  }
}

export function renderPColumn(width: number, align?: 'left' | 'center' | 'right') {
  const dimExpr =
    width === 1
      ? `\\dimexpr \\linewidth-2\\tabcolsep`
      : `\\dimexpr ${width.toFixed(3)}\\linewidth-2\\tabcolsep`;
  switch (align) {
    case 'center':
      return `>{\\centering\\arraybackslash}p{${dimExpr}}`;
    case 'right':
      return `>{\\raggedleft\\arraybackslash}p{${dimExpr}}`;
    default:
      return `p{${dimExpr}}`;
  }
}

/**
 * given a table node, return the column widths
 *
 * @param node  - node.type.name === 'table'
 * @returns
 */
export function getColumnWidths(node: Table) {
  // TODO: unsure about rowspans
  let bestMaybeWidths: (number | null)[] = [];
  let mostNonNulls = 0;
  let isPercentageMode = false; // Flag to track if any width is a percentage

  for (let i = 0; i < node.children.length; i += 1) {
    const row = node.children[i] as TableRow;
    const currentRowWidths = row.children.reduce((acc: (number | null)[], cell: TableCell) => {
      let cellWidthVal: number | null = null;
      if (typeof cell.width === 'number') {
        // Numerical widths are now treated as percentages
        cellWidthVal = cell.width;
        isPercentageMode = true;
      } else if (typeof cell.width === 'string' && cell.width.endsWith('%')) {
        const percValue = parseFloat(cell.width.substring(0, cell.width.length - 1));
        if (!isNaN(percValue)) {
          cellWidthVal = percValue;
          isPercentageMode = true; // Set the flag if a percentage width is found
        }
      }
      // If cell.width is an unparseable string or undefined, cellWidthVal remains null.

      const colwidth = new Array(cell.colspan ?? 1).fill(
        cellWidthVal != null ? cellWidthVal / (cell.colspan ?? 1) : null,
      );
      return [...acc, ...colwidth];
    }, []);
    const nonNulls = currentRowWidths.filter(
      (maybeWidth): maybeWidth is number => maybeWidth != null && maybeWidth > 0,
    ).length;
    if (i === 0 || nonNulls >= mostNonNulls) {
      mostNonNulls = nonNulls;
      bestMaybeWidths = currentRowWidths; // Use currentRowWidths
      if (mostNonNulls === currentRowWidths.length) {
        // If all columns in this row have widths, and it's the best so far
        break;
      }
    }
  }

  let widths: number[];
  if (mostNonNulls === bestMaybeWidths.length && bestMaybeWidths.every((w) => w !== null)) {
    widths = bestMaybeWidths as number[];
  } else {
    // need to fill in the null colwidths
    const totalDefinedWidths = bestMaybeWidths.reduce(
      (acc: number, cur: number | null) => (cur == null || cur === 0 ? acc : acc + cur),
      0,
    );
    const numNullCells = bestMaybeWidths.filter((w) => w == null || w === 0).length;

    if (numNullCells === 0) {
      // All cells have values, even if some are 0, no division by zero risk for defaultWidth
      widths = bestMaybeWidths.map((w) => (w === null ? 0 : w)); // Convert nulls to 0 if any somehow slipped through
    } else {
      const targetTotal = isPercentageMode ? 100 : TOTAL_TABLE_WIDTH;
      const remainingSpace = targetTotal - totalDefinedWidths;
      // Ensure defaultWidth is non-negative and handles remainingSpace correctly
      const defaultWidth = remainingSpace > 0 ? Math.floor(remainingSpace / numNullCells) : 0;
      widths = bestMaybeWidths.map((w) => (w == null || w === 0 ? defaultWidth : w));
    }
  }

  // Filter out any potential zero widths that might cause issues if all widths sum to zero
  const finalWidths = widths.filter((w) => w > 0).length > 0 ? widths : widths.map(() => 1);
  const total = finalWidths.reduce((acc: number, cur: number) => acc + cur, 0);

  // If total is still 0 (e.g. all inputs were 0 or became 0), avoid division by zero.
  // Distribute equally in such a case.
  // columnProportions represent how the table's actual width is distributed among its columns. Sums to 1.0.
  const columnProportions =
    total === 0
      ? finalWidths.map(() => 1 / finalWidths.length)
      : finalWidths.map((w: number) => w / total);

  // Extract per-column alignment from the first row that has alignment info
  const columnAlignments: (('left' | 'center' | 'right') | undefined)[] = [];
  for (let i = 0; i < node.children.length; i += 1) {
    const row = node.children[i] as TableRow;
    let colIdx = 0;
    for (const cell of row.children as TableCell[]) {
      const span = (cell as any).colspan ?? 1;
      if ((cell as any).align) {
        for (let s = 0; s < span; s++) {
          columnAlignments[colIdx + s] = (cell as any).align;
        }
      }
      colIdx += span;
    }
    if (columnAlignments.some((a) => a != null)) break;
  }

  const columnSpec = columnProportions
    .map((w: number, i: number) => renderPColumn(w, columnAlignments[i]))
    .join('');

  let calculatedTotalUserSpecifiedProportion = 1.0;
  if (isPercentageMode) {
    // `widths` here is the array of percentage numbers (e.g., [30, 70] or [30, 30])
    // It's before the `finalWidths` safeguard which turns [0,0] into [1,1]
    const sumOfUserPercentageWidths = widths.reduce((acc, cur) => acc + (cur || 0), 0);
    if (sumOfUserPercentageWidths > 0) {
      calculatedTotalUserSpecifiedProportion = sumOfUserPercentageWidths / 100.0;
    } else {
      // If sum is 0 (e.g. widths: [0,0] or no widths specified in perc mode), default to 1.0
      // columnProportions will be equal in this case due to finalWidths logic.
      calculatedTotalUserSpecifiedProportion = 1.0;
    }
  }
  // If not isPercentageMode, widths were derived from TOTAL_TABLE_WIDTH,
  // implying they are meant to fill that space, so totalUserSpecifiedProportion is 1.0.

  const numColumns = widths.length > 0 ? widths.length : (node?.children[0]?.children?.length ?? 0);

  return {
    columnProportions,
    columnAlignments,
    totalUserSpecifiedProportion: calculatedTotalUserSpecifiedProportion,

    columnSpec,
    numColumns,
  };
}

function renderTableCell(
  state: ITexSerializer,
  cell: TableCell,
  i: number,
  spanIdx: number,
  columnProportions: number[], // Renamed from widths
  childCount: number,
  columnAlignments?: (('left' | 'center' | 'right') | undefined)[],
) {
  let renderedSpan = 1;
  const colspan = cell.colspan ?? 1;
  if (colspan > 1) {
    let widthProportion = 0;
    for (let j = 0; j < colspan; j += 1) {
      widthProportion += columnProportions[spanIdx + j];
    }
    const cellAlign = (cell as any).align ?? columnAlignments?.[spanIdx];
    state.write(`\\multicolumn{${colspan}}{${renderPColumn(widthProportion, cellAlign)}}{`);
    renderedSpan = colspan;
  }
  if (cell.children.length === 1 && (cell.children[0].type as string) === 'paragraph') {
    // Render simple things inline, otherwise render a block
    state.renderChildren(cell.children[0], true);
  } else {
    state.renderChildren(cell, true);
  }
  if (colspan > 1) state.write('}');
  if (i < childCount - 1) {
    state.write(' & ');
  }
  return renderedSpan;
}

/**
 * convert prosemirror table node into latex table
 */
export function renderNodeToLatex(node: Table, state: ITexSerializer) {
  state.usePackages('booktabs');
  const { columnProportions, columnAlignments, totalUserSpecifiedProportion, columnSpec, numColumns } =
    getColumnWidths(node);
  if (!numColumns) {
    throw new Error('invalid table format, no columns');
  }
  // Use the array package when column alignment modifiers (>{...}) are present
  if (columnAlignments.some((a) => a === 'center' || a === 'right')) {
    state.usePackages('array');
  }
  // TODO: Use totalUserSpecifiedProportion to influence table width if nodeWidth is not set
  // For now, it's calculated but not directly used in this function.
  // The main use is that columnProportions are now correctly normalized even if user percentages don't sum to 100.
  addIndexEntries(node, state);
  state.data.isInTable = true; // this is cleared at the end of this function
  if (!state.data.isInContainer) {
    state.write('\\bigskip\\noindent');
  }
  state.ensureNewLine();

  const nodeWidth = (node as any).width as string | undefined;
  const nodeMultipage = (node as any).multipage as boolean | undefined;
  const nodeAutofit = (node as any).autofit as boolean | undefined;

  let shouldUseLongTable = false;
  if (state.data.isCapturingForLongTable) { // Check if containerHandler initiated a non-floating longtable
    shouldUseLongTable = true;
  } else if (nodeMultipage === true) { // Check multipage flag on the table node itself
    shouldUseLongTable = true;
  } else if (nodeMultipage === false) { // Explicitly false on the table node
    shouldUseLongTable = false;
  } else { // Fallback to longFigure heuristic if no explicit multipage on table node and not in non-floating longtable mode
    shouldUseLongTable = state.data.longFigure ?? false;
  }

  // tabulary is incompatible with longtable; warn and fall back to longtable
  const useAutofit = nodeAutofit && !shouldUseLongTable;
  if (nodeAutofit && shouldUseLongTable) {
    state.warn('autofit is not supported with multipage (longtable); ignoring autofit', node);
  }

  let tableWrapperPrefix = '';
  let tableWrapperSuffix = '';
  let beginTableLine = '';
  let endTableCommand = '';

  if (shouldUseLongTable) {
    state.data.hasTable = true;
    state.usePackages('longtable');
    // The table-level 'width' option (nodeWidth) is currently ignored for longtable environments.
    // Standard longtable does not support a direct width argument like tabular*,
    // and wrapping with minipage prevents page breaks, defeating longtable's purpose.
    // The width of the longtable will be determined by its column specifications
    // relative to the ambient \linewidth.
    if (nodeWidth) {
      // This block was previously where minipage wrappers were set for longtable.
      // It's now a no-op for longtable regarding width, as explained above.
      // A warning could be logged here if nodeWidth is set for a longtable,
      // but for now, ignoring it is the implemented behavior.
    }
    beginTableLine = `\\begin{mystmdlongtable}{${columnSpec}}`;
    endTableCommand = `\\end{mystmdlongtable}`;
  } else {
    // Compute target table width
    let targetTableWidthLatex = '\\linewidth';
    if (nodeWidth) {
      if (nodeWidth.endsWith('%')) {
        const percentageValue = parseFloat(nodeWidth.substring(0, nodeWidth.length - 1));
        targetTableWidthLatex = !isNaN(percentageValue)
          ? `${(percentageValue / 100).toFixed(3)}\\linewidth`
          : nodeWidth;
      } else {
        targetTableWidthLatex = nodeWidth;
      }
    } else if (!useAutofit && totalUserSpecifiedProportion > 0 && totalUserSpecifiedProportion < 1.0) {
      // For standard tables, scale to column proportions if less than full width
      targetTableWidthLatex = `${totalUserSpecifiedProportion.toFixed(3)}\\linewidth`;
    }

    if (useAutofit) {
      // Autofit path: tabulary with L/C/R column types
      state.usePackages('tabulary');
      state.data.hasTableAutofit = true;
      const autoFitSpec = columnAlignments.map((a) => renderAutoFitColumn(a)).join('') ||
        'L'.repeat(numColumns);
      beginTableLine = `\\begin{mystmdtableautofit}{${targetTableWidthLatex}}{${autoFitSpec}}`;
      endTableCommand = `\\end{mystmdtableautofit}`;
    } else {
      // Standard table: use mystmdtable (wraps tabular* by default)
      state.data.hasTable = true;
      state.usePackages('array'); // For @{\extracolsep{\fill}} used in mystmdtable definition
      beginTableLine = `\\begin{mystmdtable}{${targetTableWidthLatex}}{${columnSpec}}`;
      endTableCommand = `\\end{mystmdtable}`;
    }
  }

  if (tableWrapperPrefix) {
    state.write(tableWrapperPrefix);
    state.ensureNewLine();
  }

  // if not in a longtable environment already (these replace the figure environment)
  // let dedent;
  // handle initial headers first
  let numHeaderRowsFound = 0;
  if (shouldUseLongTable) {
    state.write(beginTableLine); // \begin{longtable}...
    state.ensureNewLine();

    // Handle caption for non-floating longtable if data is present from containerHandler
    if (state.data.isCapturingForLongTable && state.data.captionNodeForLongTable) {
      const captionNode = state.data.captionNodeForLongTable as GenericNode;
      const captionCmd = state.data.isLongTableEnumerated !== false ? '\\caption' : '\\caption*';

      state.write(captionCmd + '{');
      // Render children of the caption MDAST node.
      // If the caption has a single paragraph child, render its children inline.
      // Otherwise, render all children of the caption node, attempting inline.
      const captionContentParent =
        captionNode.children?.length === 1 && captionNode.children[0].type === 'paragraph'
          ? (captionNode.children[0] as GenericNode)
          : captionNode;
      state.renderChildren(captionContentParent, true);
      state.write('}');
      if (state.data.labelForLongTable) {
        state.write(`\\label{${state.data.labelForLongTable}}`);
      }
      state.write(' \\\\'); // Required after caption in longtable
      state.ensureNewLine();

      // Clear the flags/data now that they are used
      state.data.isCapturingForLongTable = undefined;
      state.data.captionNodeForLongTable = undefined;
      state.data.labelForLongTable = undefined;
      state.data.isLongTableEnumerated = undefined;
    }

    state.write('\\toprule'); // Top rule for first head in longtable
    state.ensureNewLine();
    let endHeader = false;
    // write the first header section (for longtable)
    // This logic is largely from the original state.data.longFigure block
    node.children.forEach(({ children: rowContent }) => {
      if (endHeader) return;
      if (rowContent[0]?.header) {
        numHeaderRowsFound += 1;
        let spanIdx = 0;
        rowContent.forEach((cell, i) => {
          spanIdx += renderTableCell(state, cell, i, spanIdx, columnProportions, rowContent.length, columnAlignments);
        });
        state.write(' \\\\');
        state.ensureNewLine();
      }
      if (!rowContent[0]?.header) {
        endHeader = true;
      }
    });

    if (numHeaderRowsFound > 0) {
      state.ensureNewLine();
      state.write('\\midrule'); // End of first header rows
      state.ensureNewLine();
      state.write('\\endfirsthead');
      state.ensureNewLine();

      state.write('\\toprule'); // Top rule for continued header
      state.ensureNewLine();
      state.write(
        `\\multicolumn{${numColumns}}{c}{\\tablename\\ \\thetable\\ -- \\textit{Continued from previous page}}\\\\`,
      );
      state.ensureNewLine();
      // Re-write the header rows for the continued part
      node.children.forEach(({ children: rowContent }, index) => {
        if (index >= numHeaderRowsFound) return; // Only print header rows
        let spanIdx = 0;
        rowContent.forEach((cell, i) => {
          spanIdx += renderTableCell(state, cell, i, spanIdx, columnProportions, rowContent.length, columnAlignments);
        });
        state.write(' \\\\');
        state.ensureNewLine();
      });
      state.ensureNewLine();
      state.write('\\midrule'); // End of continued header rows
      state.ensureNewLine();
      state.write('\\endhead');
      state.ensureNewLine();
      // Note: \endfoot and \endlastfoot could be added here if needed
    }
  } else {
    // Not shouldUseLongTable
    state.write(beginTableLine); // \begin{tabular} or \begin{tabular*}
    state.ensureNewLine();
    // dedent = indent(state);
    state.write(`\\toprule`); // Toprule for tabular
    state.ensureNewLine();
  }

  // Body of the table (same for longtable, tabular, tabular*)
  // numHeaderRowsFound is correctly determined above for longtable if it has headers.
  // For non-longtable, numHeaderRowsFound will be 0 if this part of code is reached directly,
  // or it will have a value if the longtable header logic was (incorrectly) run.
  // Ensure numHeaderRowsFound is reset if not shouldUseLongTable and headers are handled by \toprule
  const isNonLongtableWithHeaders = !shouldUseLongTable && node.children.some(child => (child as TableRow).children[0]?.header);
  if (isNonLongtableWithHeaders) {
      // For tabular/tabular*, header rows are visually distinct due to \toprule and \midrule (if used)
      // The numHeaderRowsFound counter is mainly for longtable's \endfirsthead, \endhead.
      // We still need to skip rendering them again if they were part of caption logic.
      // However, the current loop structure iterates all rows after the caption.
      // The check `if (rowContent[0]?.header)` inside the loop handles `\hline` for tabular.
      // For now, let's assume numHeaderRowsFound is implicitly handled or less critical for tabular.
  }


  node.children.forEach((row, index) => {
    const rowContent = row.children;
    // For longtable, header rows are already rendered as part of \endfirsthead, \endhead
    // So they must be skipped here.
    if (shouldUseLongTable && index < numHeaderRowsFound) return;

    let spanIdx = 0;
    rowContent.forEach((cell, i) => {
      spanIdx += renderTableCell(state, cell, i, spanIdx, columnProportions, rowContent.length, columnAlignments);
    });
    state.write(' \\\\');
    state.ensureNewLine();
    // If the first cell in this row is a table header, make a line (for tabular)
    // For longtable, this is usually handled by \endhead or similar, but \hline can be used.
    if (!shouldUseLongTable && rowContent[0]?.header) {
      state.write('\\midrule');
      state.ensureNewLine();
    }
    // Emit a light horizontal rule after this row if the source used +--- syntax
    if ((row as any).ruleAfter) {
      state.write('\\lightrule');
      state.ensureNewLine();
      state.data.hasTableRules = true;
    }
  });

  if (shouldUseLongTable) {
    state.write('\\bottomrule'); // Bottom rule for longtable
    state.ensureNewLine();
    state.write(endTableCommand); // \end{longtable}
    // tableWrapperSuffix is not set if shouldUseLongTable, so this block was dead code.
  } else {
    // Not longtable (tabular or tabular*)
    state.write('\\bottomrule');
    state.ensureNewLine();
    // dedent?.();
    state.write(endTableCommand); // \end{tabular} or \end{tabular*}
  }
  state.closeBlock(node);
  state.data.isInTable = false;
  if (!state.data.isInContainer) {
    state.write('\\bigskip\n\n');
  }
}

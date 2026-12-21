import type { GenericNode } from 'myst-common';
import type { Table, TableRow, TableCell as SpecTableCell } from 'myst-spec';
import type { ITexSerializer } from './types.js';
import { addIndexEntries } from './utils.js';

export const TOTAL_TABLE_WIDTH = 886;

// `myst-spec`'s TableCell declares `width?: number`; the :widths: option also accepts
// percentage strings, so drop the upstream `width` before widening it.
type TableCell = Omit<SpecTableCell, 'width'> & { colspan?: number; width?: number | string };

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
    numColumns,
  };
}

function renderTableCell(
  state: ITexSerializer,
  cell: TableCell,
  i: number,
  spanIdx: number,
  columnProportions: number[],
  childCount: number,
  columnAlignments?: (('left' | 'center' | 'right') | undefined)[],
  isHeaderRow?: boolean,
  tableWidthFactor?: number,
) {
  let renderedSpan = 1;
  const colspan = cell.colspan ?? 1;
  if (colspan > 1) {
    let widthProportion = 0;
    for (let j = 0; j < colspan; j += 1) {
      widthProportion += columnProportions[spanIdx + j];
    }
    const cellAlign = (cell as any).align ?? columnAlignments?.[spanIdx];
    const colSpec = renderPColumn(widthProportion * (tableWidthFactor ?? 1), cellAlign);
    if (isHeaderRow) {
      state.write(`\\multicolumn{${colspan}}{${colSpec}}{\\mystmdtableheadercell{`);
    } else {
      state.write(`\\multicolumn{${colspan}}{${colSpec}}{`);
    }
    renderedSpan = colspan;
  } else if (isHeaderRow) {
    state.write('\\mystmdtableheadercell{');
  }
  if (cell.children.length === 1 && (cell.children[0].type as string) === 'paragraph') {
    // Render simple things inline, otherwise render a block
    state.renderChildren(cell.children[0], true);
  } else {
    state.renderChildren(cell, true);
  }
  if (colspan > 1) {
    state.write(isHeaderRow ? '}}' : '}');
  } else if (isHeaderRow) {
    state.write('}');
  }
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
  const { columnProportions, columnAlignments, totalUserSpecifiedProportion, numColumns } =
    getColumnWidths(node);
  if (!numColumns) {
    throw new Error('invalid table format, no columns');
  }
  addIndexEntries(node, state);
  state.data.isInTable = true;
  if (!state.data.isInContainer) {
    state.write('\\bigskip\\noindent');
  }
  state.ensureNewLine();

  const nodeWidth = (node as any).width as string | undefined;
  const nodeMultipage = (node as any).multipage as boolean | undefined;
  const tableRules = ((node as any).rules as string) ?? 'none';
  const useRowRules = tableRules === 'rows' || tableRules === 'grid';
  const useColRules = tableRules === 'columns' || tableRules === 'grid';

  let shouldUseLongTable = false;
  if (state.data.isCapturingForLongTable) {
    shouldUseLongTable = true;
  } else if (nodeMultipage === true) {
    shouldUseLongTable = true;
  } else if (nodeMultipage === false) {
    shouldUseLongTable = false;
  } else {
    shouldUseLongTable = state.data.longFigure ?? false;
  }

  let beginTableLine = '';
  let endTableCommand = '';
  let tableWidthFactor = 1.0;

  if (shouldUseLongTable) {
    // Longtable: nodeWidth is ignored; columns are sized relative to \linewidth.
    const rawCols = columnProportions.map((w, i) => renderPColumn(w, columnAlignments[i]));
    const columnSpec = useColRules ? '|' + rawCols.join('|') + '|' : rawCols.join('');
    state.data.hasTable = true;
    state.usePackages('longtable', 'array');
    beginTableLine = `\\begin{mystmdlongtable}{${columnSpec}}`;
    endTableCommand = `\\end{mystmdlongtable}`;
  } else {
    // Compute table width factor from :width: or from :widths: sum < 100%
    if (nodeWidth) {
      if (nodeWidth.endsWith('%')) {
        const pct = parseFloat(nodeWidth.substring(0, nodeWidth.length - 1));
        if (!isNaN(pct)) tableWidthFactor = pct / 100;
      }
    } else if (totalUserSpecifiedProportion > 0 && totalUserSpecifiedProportion < 1.0) {
      tableWidthFactor = totalUserSpecifiedProportion;
    }
    // p{} columns are sized to sum exactly to tableWidthFactor * \linewidth
    const rawCols = columnProportions.map((w, i) =>
      renderPColumn(w * tableWidthFactor, columnAlignments[i]),
    );
    const columnSpec = useColRules ? '|' + rawCols.join('|') + '|' : rawCols.join('');
    state.data.hasTable = true;
    state.usePackages('array');
    beginTableLine = `\\begin{mystmdtable}{${columnSpec}}`;
    endTableCommand = `\\end{mystmdtable}`;
  }

  if (useRowRules) {
    state.data.hasTableRules = true;
  }

  // Pre-compute number of consecutive leading header rows (for longtable sections)
  let numHeaderRowsFound = 0;
  if (shouldUseLongTable) {
    for (const row of node.children as TableRow[]) {
      if ((row.children[0] as any)?.header) numHeaderRowsFound++;
      else break;
    }
  }

  // Pre-count body rows for useRowRules inter-row rule placement
  const totalBodyRows = (node.children as TableRow[]).filter((row, idx) => {
    if (shouldUseLongTable && idx < numHeaderRowsFound) return false;
    return !(row.children[0] as any)?.header;
  }).length;

  if (shouldUseLongTable) {
    state.write(beginTableLine);
    state.ensureNewLine();

    // Handle caption for non-floating longtable if data is present from containerHandler
    if (state.data.isCapturingForLongTable && state.data.captionNodeForLongTable) {
      const captionNode = state.data.captionNodeForLongTable as GenericNode;
      const captionCmd = state.data.isLongTableEnumerated !== false ? '\\caption' : '\\caption*';
      state.write(captionCmd + '{');
      const captionContentParent =
        captionNode.children?.length === 1 && captionNode.children[0].type === 'paragraph'
          ? (captionNode.children[0] as GenericNode)
          : captionNode;
      state.renderChildren(captionContentParent, true);
      state.write('}');
      if (state.data.labelForLongTable) {
        state.write(`\\label{${state.data.labelForLongTable}}`);
      }
      state.write(' \\\\');
      state.ensureNewLine();
      state.data.isCapturingForLongTable = undefined;
      state.data.captionNodeForLongTable = undefined;
      state.data.labelForLongTable = undefined;
      state.data.isLongTableEnumerated = undefined;
    }

    state.write('\\toprule');
    state.ensureNewLine();

    // Write first header section (\endfirsthead)
    let endHeader = false;
    node.children.forEach(({ children: rowContent }) => {
      if (endHeader) return;
      if (rowContent[0]?.header) {
        state.write('\\mystmdtableheaderrow ');
        let spanIdx = 0;
        rowContent.forEach((cell, i) => {
          spanIdx += renderTableCell(
            state,
            cell,
            i,
            spanIdx,
            columnProportions,
            rowContent.length,
            columnAlignments,
            true,
            tableWidthFactor,
          );
        });
        state.write(' \\\\');
        state.ensureNewLine();
      }
      if (!rowContent[0]?.header) endHeader = true;
    });

    if (numHeaderRowsFound > 0) {
      state.write('\\midrule');
      state.ensureNewLine();
      state.write('\\endfirsthead');
      state.ensureNewLine();

      state.write('\\toprule');
      state.ensureNewLine();
      state.write(
        `\\multicolumn{${numColumns}}{c}{\\tablename\\ \\thetable\\ -- \\textit{Continued from previous page}}\\\\`,
      );
      state.ensureNewLine();

      // Re-write header rows for continued pages (\endhead)
      node.children.forEach(({ children: rowContent }, index) => {
        if (index >= numHeaderRowsFound) return;
        state.write('\\mystmdtableheaderrow ');
        let spanIdx = 0;
        rowContent.forEach((cell, i) => {
          spanIdx += renderTableCell(
            state,
            cell,
            i,
            spanIdx,
            columnProportions,
            rowContent.length,
            columnAlignments,
            true,
            tableWidthFactor,
          );
        });
        state.write(' \\\\');
        state.ensureNewLine();
      });
      state.write('\\midrule');
      state.ensureNewLine();
      state.write('\\endhead');
      state.ensureNewLine();
    }
  } else {
    state.write(beginTableLine);
    state.ensureNewLine();
    state.write('\\toprule');
    state.ensureNewLine();
  }

  // Body of the table (longtable skips already-rendered header rows)
  let bodyRowIdx = 0;
  node.children.forEach((row, index) => {
    const rowContent = row.children;
    if (shouldUseLongTable && index < numHeaderRowsFound) return;

    const isHeaderRow = !!(rowContent[0] as any)?.header;

    if (isHeaderRow) {
      state.write('\\mystmdtableheaderrow ');
    }

    let spanIdx = 0;
    rowContent.forEach((cell, i) => {
      spanIdx += renderTableCell(
        state,
        cell,
        i,
        spanIdx,
        columnProportions,
        rowContent.length,
        columnAlignments,
        isHeaderRow,
        tableWidthFactor,
      );
    });
    state.write(' \\\\');
    state.ensureNewLine();

    if (!shouldUseLongTable && isHeaderRow) {
      state.write('\\midrule');
      state.ensureNewLine();
    }

    if (!isHeaderRow) {
      bodyRowIdx++;
      if (useRowRules && bodyRowIdx < totalBodyRows) {
        state.write('\\lightrule');
        state.ensureNewLine();
      }
    }

    if ((row as any).ruleAfter) {
      state.write('\\lightrule');
      state.ensureNewLine();
      state.data.hasTableRules = true;
    }
  });

  state.write('\\bottomrule');
  state.ensureNewLine();
  state.write(endTableCommand);
  state.closeBlock(node);
  state.data.isInTable = false;
  if (!state.data.isInContainer) {
    state.write('\\bigskip\n\n');
  }
}

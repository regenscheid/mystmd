// In packages/myst-directives/src/table.spec.ts
import { describe, test, expect } from 'vitest';
import type { DirectiveData, Table, TableCell, GenericNode } from 'myst-common';
import { tableDirective } from './table.js';

// Helper function to create a mock table node for the directive body
const createMockTableNode = (rowCount: number, colCount: number): Table => {
  return {
    type: 'table',
    children: Array(rowCount)
      .fill(0)
      .map(() => ({
        type: 'tableRow',
        children: Array(colCount)
          .fill(0)
          .map(() => ({
            type: 'tableCell',
            children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Test' }] }],
          })),
      })),
  };
};

describe('tableDirective with :widths: option', () => {
  test('should apply :widths: to tableCell nodes in MDAST', () => {
    const mockTableDataNode = createMockTableNode(3, 2); // 3 rows, 2 cols
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: { start: { line: 0, column: 0}, end: {line: 0, column: 0}}}, // Mock position
      options: {
        widths: '25 75%',
      },
      body: [mockTableDataNode], // Directive body contains the pre-parsed table node
      arg: [], // No caption in this simple test
    };

    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any); // Pass mock VFile and Context
    expect(resultNodes.length).toBe(1);
    const containerNode = resultNodes[0] as GenericNode;
    expect(containerNode.type).toBe('container');
    expect(containerNode.kind).toBe('table');

    const tableNode = containerNode.children?.find(c => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();
    if (!tableNode) return;

    expect(tableNode.children?.length).toBe(3); // 3 rows

    tableNode.children?.forEach(row => {
      const cells = (row as GenericNode).children as TableCell[] | undefined;
      expect(cells?.[0]?.width).toBe(25);
      expect(cells?.[1]?.width).toBe('75%');
    });
  });

  test('should handle :widths: with numbers and percentages', () => {
    const mockTableDataNode = createMockTableNode(1, 3); // 1 row, 3 cols
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: { start: { line: 0, column: 0}, end: {line: 0, column: 0}}},
      options: {
        widths: '20 30% 50',
      },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find(c => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(20);
    expect(cells?.[1]?.width).toBe('30%');
    expect(cells?.[2]?.width).toBe(50);
  });

  test(':widths: fewer values than columns', () => {
    const mockTableDataNode = createMockTableNode(1, 2); // 1 row, 2 cols
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: { start: { line: 0, column: 0}, end: {line: 0, column: 0}}},
      options: {
        widths: '60',
      },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find(c => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(60);
    expect(cells?.[1]?.width).toBeUndefined();
  });

  test(':widths: more values than columns', () => {
    const mockTableDataNode = createMockTableNode(1, 2); // 1 row, 2 cols
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: { start: { line: 0, column: 0}, end: {line: 0, column: 0}}},
      options: {
        widths: '40 30 30',
      },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find(c => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(40);
    expect(cells?.[1]?.width).toBe(30);
  });
});

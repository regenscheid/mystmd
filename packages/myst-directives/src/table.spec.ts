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

const mockPosition = {
  start: { line: 0, column: 0 },
  end: { line: 0, column: 0 },
};

describe('tableDirective with :widths: option', () => {
  test('should apply :widths: to tableCell nodes (unquoted)', () => {
    const mockTableDataNode = createMockTableNode(3, 2);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { widths: '25 75%' },
      body: [mockTableDataNode],
      arg: [],
    };

    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    expect(resultNodes.length).toBe(1);
    const containerNode = resultNodes[0] as GenericNode;
    expect(containerNode.type).toBe('container');
    expect(containerNode.kind).toBe('table');

    const tableNode = containerNode.children?.find((c) => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();
    if (!tableNode) return;

    expect(tableNode.children?.length).toBe(3);
    tableNode.children?.forEach((row) => {
      const cells = (row as GenericNode).children as TableCell[] | undefined;
      expect(cells?.[0]?.width).toBe(25);
      expect(cells?.[1]?.width).toBe('75%');
    });
  });

  test('should apply :widths: when value has surrounding double quotes', () => {
    // The colon-option parser passes through literal quotes: :widths: "15 70% 15"
    const mockTableDataNode = createMockTableNode(2, 3);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { widths: '"15 70% 15"' },
      body: [mockTableDataNode],
    };

    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find((c) => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    tableNode?.children?.forEach((row) => {
      const cells = (row as GenericNode).children as TableCell[] | undefined;
      expect(cells?.[0]?.width).toBe(15);
      expect(cells?.[1]?.width).toBe('70%');
      expect(cells?.[2]?.width).toBe(15);
    });
  });

  test('should handle :widths: with numbers and percentages', () => {
    const mockTableDataNode = createMockTableNode(1, 3);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { widths: '20 30% 50' },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find((c) => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(20);
    expect(cells?.[1]?.width).toBe('30%');
    expect(cells?.[2]?.width).toBe(50);
  });

  test(':widths: fewer values than columns', () => {
    const mockTableDataNode = createMockTableNode(1, 2);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { widths: '60' },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find((c) => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(60);
    expect(cells?.[1]?.width).toBeUndefined();
  });

  test(':widths: more values than columns', () => {
    const mockTableDataNode = createMockTableNode(1, 2);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { widths: '40 30 30' },
      body: [mockTableDataNode],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    const tableNode = containerNode.children?.find((c) => c.type === 'table') as Table | undefined;
    expect(tableNode).toBeDefined();

    const cells = tableNode?.children?.[0]?.children as TableCell[] | undefined;
    expect(cells?.[0]?.width).toBe(40);
    expect(cells?.[1]?.width).toBe(30);
  });
});

describe('tableDirective with :width: option', () => {
  test('should strip surrounding double quotes from :width:', () => {
    // :width: "80%" arrives as the literal string '"80%"'
    const mockTableDataNode = createMockTableNode(1, 2);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { width: '"80%"' },
      body: [mockTableDataNode],
      arg: [],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    expect(containerNode.width).toBe('80%');
  });

  test('should keep :width: as-is when not quoted', () => {
    const mockTableDataNode = createMockTableNode(1, 2);
    const directiveData: DirectiveData = {
      node: { type: 'mystDirective', name: 'table', position: mockPosition },
      options: { width: '10cm' },
      body: [mockTableDataNode],
      arg: [],
    };
    const resultNodes = tableDirective.run(directiveData, {} as any, {} as any);
    const containerNode = resultNodes[0] as GenericNode;
    expect(containerNode.width).toBe('10cm');
  });
});

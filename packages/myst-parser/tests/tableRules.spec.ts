import { describe, expect, test } from 'vitest';
import { mystParse } from '../src';
import type { GenericParent } from 'myst-common';

describe('Table horizontal rules (+--- syntax)', () => {
  test('simple +--- between body rows sets ruleAfter on preceding row', () => {
    const md = [
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '+---',
      '| 3 | 4 |',
    ].join('\n');
    const tree = mystParse(md);
    const table = tree.children[0] as GenericParent;
    expect(table.type).toBe('table');
    // 3 rows: header, body row 1 (ruleAfter), body row 2
    // The +--- row should be removed
    expect(table.children).toHaveLength(3);
    // Header row
    expect((table.children[0] as any).children[0].header).toBe(true);
    expect((table.children[0] as any).ruleAfter).toBeUndefined();
    // Body row 1 — should have ruleAfter
    const bodyRow1 = table.children[1] as any;
    expect(bodyRow1.type).toBe('tableRow');
    expect(bodyRow1.ruleAfter).toBe('light');
    // Body row 2 — no ruleAfter
    const bodyRow2 = table.children[2] as any;
    expect(bodyRow2.type).toBe('tableRow');
    expect(bodyRow2.ruleAfter).toBeUndefined();
  });

  test('+---+---+ column-separated syntax also works', () => {
    const md = [
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '+---+---+',
      '| 3 | 4 |',
    ].join('\n');
    const tree = mystParse(md);
    const table = tree.children[0] as GenericParent;
    expect(table.children).toHaveLength(3);
    expect((table.children[1] as any).ruleAfter).toBe('light');
  });

  test('multiple +--- rows at different positions', () => {
    const md = [
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '+---',
      '| 3 | 4 |',
      '+---',
      '| 5 | 6 |',
    ].join('\n');
    const tree = mystParse(md);
    const table = tree.children[0] as GenericParent;
    // 4 rows: header, body1, body2, body3 (two +--- rows removed)
    expect(table.children).toHaveLength(4);
    expect((table.children[1] as any).ruleAfter).toBe('light');
    expect((table.children[2] as any).ruleAfter).toBe('light');
    expect((table.children[3] as any).ruleAfter).toBeUndefined();
  });

  test('no +--- rows means no ruleAfter on any row', () => {
    const md = [
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '| 3 | 4 |',
    ].join('\n');
    const tree = mystParse(md);
    const table = tree.children[0] as GenericParent;
    expect(table.children).toHaveLength(3);
    table.children.forEach((row: any) => {
      expect(row.ruleAfter).toBeUndefined();
    });
  });

  test('+--- with trailing spaces works', () => {
    const md = [
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '+---   ',
      '| 3 | 4 |',
    ].join('\n');
    const tree = mystParse(md);
    const table = tree.children[0] as GenericParent;
    expect(table.children).toHaveLength(3);
    expect((table.children[1] as any).ruleAfter).toBe('light');
  });
});

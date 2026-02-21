import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { unified } from 'unified';
import type { LatexResult } from '../src';
import mystToTex, { generatePreamble } from '../src';

type TestCase = {
  title: string;
  latex: string;
  mdast: Record<string, any>;
  printGlossaries: boolean;
  hasAbbreviationList: boolean;
  expectedPreamble?: string;
};

type TestCases = {
  title: string;
  cases: TestCase[];
};

const casesList: TestCases[] = fs
  .readdirSync(__dirname)
  .filter((file) => file === 'abbreviations.yml')
  .map((file) => {
    const content = fs.readFileSync(path.join(__dirname, file), { encoding: 'utf-8' });
    return yaml.load(content) as TestCases;
  });

casesList.forEach(({ title, cases }) => {
  describe(title, () => {
    test.each(cases.map((c): [string, TestCase] => [c.title, c]))(
      '%s',
      (_, { latex, mdast, printGlossaries, hasAbbreviationList, expectedPreamble }) => {
        const pipe = unified().use(mystToTex, { printGlossaries });
        pipe.runSync(mdast as any);
        const file = pipe.stringify(mdast as any);
        const result = file.result as LatexResult;
        expect(result.value).toEqual(latex);
        expect(result.preamble.hasAbbreviationList ?? false).toEqual(hasAbbreviationList);
        if (expectedPreamble) {
          const { preamble } = generatePreamble(result.preamble);
          expect(preamble).toEqual(expectedPreamble);
        }
      },
    );
  });
});

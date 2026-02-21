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
  bibFilename?: string;
  bibliography?: 'natbib' | 'biblatex';
  hasBibliography: boolean;
  expectedPreamble?: string;
};

type TestCases = {
  title: string;
  cases: TestCase[];
};

const casesList: TestCases[] = fs
  .readdirSync(__dirname)
  .filter((file) => file === 'bibliography.yml')
  .map((file) => {
    const content = fs.readFileSync(path.join(__dirname, file), { encoding: 'utf-8' });
    return yaml.load(content) as TestCases;
  });

casesList.forEach(({ title, cases }) => {
  describe(title, () => {
    test.each(cases.map((c): [string, TestCase] => [c.title, c]))(
      '%s',
      (_, { latex, mdast, bibFilename, bibliography, hasBibliography, expectedPreamble }) => {
        const pipe = unified().use(mystToTex, { bibFilename, bibliography });
        pipe.runSync(mdast as any);
        const file = pipe.stringify(mdast as any);
        const result = file.result as LatexResult;
        expect(result.value).toEqual(latex);
        expect(result.hasBibliography ?? false).toEqual(hasBibliography);
        if (expectedPreamble) {
          const { preamble } = generatePreamble(result.preamble);
          expect(preamble).toEqual(expectedPreamble);
        }
      },
    );
  });
});

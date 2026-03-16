import { writeTexLabelledComment } from 'myst-common';
import { TexProofSerializer } from './proof.js';
import { FIELD_LIST_PREAMBLE } from './fieldList.js';
import type { PreambleData } from './types.js';

class TexGlossaryAndAcronymSerializer {
  static COMMENT_LENGTH = 50;

  preamble: string;
  printedDefinitions: string;

  constructor(
    glossaryDefinitions: Record<string, [string, string]>,
    acronymDefinitions: Record<string, [string, string]>,
  ) {
    const withGlossary = Object.keys(glossaryDefinitions).length > 0;
    const withAcronym = Object.keys(acronymDefinitions).length > 0;
    if (!withGlossary && !withAcronym) {
      this.printedDefinitions = '';
      this.preamble = '';
    } else {
      this.printedDefinitions = this.renderGlossary();
      this.preamble = [
        this.renderCommonImports(withAcronym),
        this.renderImports('glossary', this.createGlossaryDirectives(glossaryDefinitions)),
        this.renderImports('acronyms', this.createAcronymDirectives(acronymDefinitions)),
      ]
        .filter((item) => !!item)
        .join('\n');
    }
  }

  private renderGlossary(): string {
    // Glossary and acronym lists are now printed at their node locations
    // via the glossary and abbreviationList handlers, so no suffix needed.
    return '';
  }

  private renderCommonImports(withAcronym?: boolean): string {
    const usepackage = withAcronym
      ? '\\usepackage[acronym]{glossaries}'
      : '\\usepackage{glossaries}';
    const makeglossaries = '\\makeglossaries';
    return `${usepackage}\n${makeglossaries}\n`;
  }

  private renderImports(commentTitle: string, directives: string[]): string | undefined {
    if (!directives) return '';
    const block = writeTexLabelledComment(
      commentTitle,
      directives,
      TexGlossaryAndAcronymSerializer.COMMENT_LENGTH,
    );
    if (!block) return;
    const percents = ''.padEnd(TexGlossaryAndAcronymSerializer.COMMENT_LENGTH, '%');
    return `${percents}\n${block}${percents}\n`;
  }

  private createGlossaryDirectives(
    glossaryDefinitions: Record<string, [string, string]>,
  ): string[] {
    const directives = Object.keys(glossaryDefinitions).map((k) => ({
      key: k,
      name: glossaryDefinitions[k][0],
      description: glossaryDefinitions[k][1],
    }));

    const entries = directives.map(
      (entry) =>
        `\\newglossaryentry{${entry.key}}{name=${entry.name},description={${entry.description}}}`,
    );
    return entries;
  }

  private createAcronymDirectives(acronymDefinitions: Record<string, [string, string]>): string[] {
    const directives = Object.keys(acronymDefinitions).map((k) => ({
      key: k,
      acronym: acronymDefinitions[k][0],
      expansion: acronymDefinitions[k][1],
    }));

    return directives.map(
      (entry) => `\\newacronym{${entry.key}}{${entry.acronym}}{${entry.expansion}}`,
    );
  }
}

export function generatePreamble(data: PreambleData): { preamble: string; suffix: string } {
  const preambleLines: string[] = [];
  let suffix = '';
  if (data.hasProofs) {
    preambleLines.push(new TexProofSerializer().preamble);
  }
  if (data.hasTable || data.hasTableAutofit) {
    // Named environments for mystmd tables.
    // Templates can override with \renewenvironment before \begin{document}.
    // \@ifundefined ensures we don't clobber a template's pre-existing definition.
    const lines = [
      '\\makeatletter',
    ];
    if (data.hasTable) {
      lines.push(
        '\\@ifundefined{mystmdtable}{%',
        '  \\newenvironment{mystmdtable}[2]{\\begin{tabular*}{#1}{@{\\extracolsep{\\fill}}#2}}{\\end{tabular*}}%',
        '}{}%',
        '\\@ifundefined{mystmdlongtable}{%',
        '  \\newenvironment{mystmdlongtable}[1]{\\begin{longtable}{#1}}{\\end{longtable}}%',
        '}{}%',
      );
    }
    if (data.hasTableAutofit) {
      lines.push(
        '\\@ifundefined{mystmdtableautofit}{%',
        '  \\newenvironment{mystmdtableautofit}[2]{\\begin{tabulary}{#1}{#2}}{\\end{tabulary}}%',
        '}{}%',
      );
    }

    lines.push('\\makeatother');
    preambleLines.push(lines.join('\n'));
  }
  if (data.hasFieldList) {
    preambleLines.push(FIELD_LIST_PREAMBLE);
  }
  if (data.hasIndex) {
    preambleLines.push('\\makeindex');
  }
  if (data.hasBibliography) {
    // Provide a default definition for \mystmdprintbibliography.
    // Templates can override this with \renewcommand before \begin{document}.
    // \providecommand only defines if not already defined.
    if (data.bibliography === 'biblatex') {
      preambleLines.push(
        '\\providecommand{\\mystmdprintbibliography}[1]{\\printbibliography}',
      );
    } else {
      preambleLines.push(
        '\\providecommand{\\mystmdprintbibliography}[1]{\\bibliography{#1}}',
      );
    }
  }
  if (data.hasGlossary) {
    // Provide a default definition for \mystmdprintglossary.
    // Templates can override this with \renewcommand before \begin{document}.
    // Default: suppress the glossary section heading and print the main glossary
    // with all terms (even unused) and without page number index.
    const lines = [
      '\\providecommand{\\mystmdprintglossary}{%',
      '  \\glsaddallunused[main]%',
      '  \\renewcommand*{\\glossarysection}[2][]{}%',
      '  \\printglossary[type=main,nonumberlist]%',
      '}',
    ];
    preambleLines.push(lines.join('\n'));
  }
  if (data.hasTableRules) {
    // Provide a thin horizontal rule command for use between table rows.
    // Requires the booktabs package (automatically loaded for all tables).
    // Templates can override this with \renewcommand.
    preambleLines.push(
      '\\providecommand{\\lightrule}{\\specialrule{0.25pt}{0pt}{0pt}}',
    );
  }
  if (data.hasTableWrap) {
    // Dispatch macro for class-based table wrappers.
    // \mystmdtablewrapskin{class}{content}: if \mystmdtableskin@<class> is defined,
    // calls it with content; otherwise renders content unchanged.
    // Templates can override individual variants with \renewcommand.
    const lines = [
      '\\makeatletter',
      '\\providecommand{\\mystmdtablewrapskin}[2]{%',
      '  \\@ifundefined{mystmdtableskin@#1}{#2}{\\csname mystmdtableskin@#1\\endcsname{#2}}%',
      '}',
      '% Descriptive size names',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-large\\endcsname[1]{{\\large #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-normal\\endcsname[1]{{\\normalsize #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-small\\endcsname[1]{{\\small #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-verysmall\\endcsname[1]{{\\footnotesize #1}}',
      '% Tailwind-style aliases',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-lg\\endcsname[1]{{\\large #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-base\\endcsname[1]{{\\normalsize #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-sm\\endcsname[1]{{\\small #1}}',
      '\\expandafter\\providecommand\\csname mystmdtableskin@text-xs\\endcsname[1]{{\\footnotesize #1}}',
      '\\makeatother',
    ];
    preambleLines.push(lines.join('\n'));
  }
  if (data.hasAbbreviationList) {
    // Provide a default definition for \mystmdprintacronyms.
    // Templates can override this with \renewcommand before \begin{document}.
    // Default: print all acronyms (even unused) without page number index.
    const lines = [
      '\\providecommand{\\mystmdprintacronyms}{%',
      '  \\glsaddallunused[acronym]%',
      '  \\renewcommand*{\\glossarysection}[2][]{}%',
      '  \\printglossary[type=\\acronymtype,nonumberlist]%',
      '}',
    ];
    preambleLines.push(lines.join('\n'));
  }
  if (data.printGlossaries) {
    const glossaryState = new TexGlossaryAndAcronymSerializer(data.glossary, data.abbreviations);
    preambleLines.push(glossaryState.preamble);
    if (glossaryState.printedDefinitions) {
      suffix = `\n${glossaryState.printedDefinitions}`;
    }
  }
  return { preamble: preambleLines.join('\n'), suffix };
}

export function mergePreambles(
  current: PreambleData,
  next: PreambleData,
  warningLogFn: (message: string) => void,
) {
  const hasProofs = current.hasProofs || next.hasProofs;
  const hasIndex = current.hasIndex || next.hasIndex;
  const hasBibliography = current.hasBibliography || next.hasBibliography;
  const hasGlossary = current.hasGlossary || next.hasGlossary;
  const hasAbbreviationList = current.hasAbbreviationList || next.hasAbbreviationList;
  const hasTable = current.hasTable || next.hasTable;
  const hasTableAutofit = current.hasTableAutofit || next.hasTableAutofit;

  const hasTableRules = current.hasTableRules || next.hasTableRules;
  const hasTableWrap = current.hasTableWrap || next.hasTableWrap;
  const hasFieldList = current.hasFieldList || next.hasFieldList;
  const bibFilename = current.bibFilename || next.bibFilename;
  const bibliography = current.bibliography || next.bibliography;
  const printGlossaries = current.printGlossaries || next.printGlossaries;
  Object.keys(next.glossary).forEach((key) => {
    if (Object.keys(current.glossary).includes(key)) {
      warningLogFn(`duplicate glossary entry for '${key}'`);
    }
  });
  Object.keys(next.abbreviations).forEach((key) => {
    if (Object.keys(current.abbreviations).includes(key)) {
      warningLogFn(`duplicate abbreviation definition for '${key}'`);
    }
  });
  const glossary = { ...next.glossary, ...current.glossary };
  const abbreviations = { ...next.abbreviations, ...current.abbreviations };
  return {
    hasProofs,
    hasIndex,
    hasBibliography,
    hasGlossary,
    hasAbbreviationList,
    hasTable,
    hasTableAutofit,

    hasTableRules,
    hasTableWrap,
    hasFieldList,
    bibFilename,
    bibliography,
    printGlossaries,
    glossary,
    abbreviations,
  };
}

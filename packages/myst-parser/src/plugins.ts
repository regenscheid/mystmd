import type MarkdownIt from 'markdown-it';
import type StateCore from 'markdown-it/lib/rules_core/state_core.js';
import type Token from 'markdown-it/lib/token.js';

export { default as frontMatterPlugin } from 'markdown-it-front-matter';
export { default as footnotePlugin } from 'markdown-it-footnote';
export { default as tasklistPlugin } from 'markdown-it-task-lists';
export { default as deflistPlugin } from 'markdown-it-deflist';
export {
  rolePlugin,
  directivePlugin,
  citationsPlugin,
  blockPlugin,
  colonFencePlugin,
  mystPlugin,
} from 'markdown-it-myst';
export type { MathExtensionOptions } from './math.js';
export { plugin as mathPlugin } from './math.js';

/**
 * Test whether a source line is a table horizontal-rule marker.
 *
 * Matches lines that start with `+-` and contain only `+`, `-`, and whitespace.
 * Both `+----------` and `+-----+------+` are accepted.
 */
function isTableRuleLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.length >= 2 && trimmed[0] === '+' && trimmed[1] === '-' && /^[+\-\s]+$/.test(trimmed)
  );
}

/**
 * Markdown-it plugin that recognises `+---` horizontal-rule rows inside GFM
 * pipe-tables.
 *
 * A line starting with `+-` and containing only `+`, `-`, and spaces is treated
 * as a **light horizontal rule** between table body rows.  The plugin runs as a
 * core rule (after block tokenisation) so it does not need to fork the upstream
 * table tokeniser.
 *
 * For every such row it:
 * 1. Removes the row's tokens (`tr_open … tr_close`) from the stream.
 * 2. Sets `meta.ruleAfter = 'light'` on the **preceding** row's `tr_open`
 *    token so downstream converters can emit the appropriate markup.
 */
export function tableRulePlugin(md: MarkdownIt) {
  md.core.ruler.after('block', 'table_horizontal_rules', (state: StateCore) => {
    const lines = state.src.split('\n');
    const tokens: Token[] = state.tokens;

    let i = 0;
    while (i < tokens.length) {
      if (tokens[i].type !== 'table_open') {
        i++;
        continue;
      }

      // Walk tokens inside this table
      let j = i + 1;
      let lastDataTrOpenIndex = -1;

      while (j < tokens.length && tokens[j].type !== 'table_close') {
        if (tokens[j].type === 'tr_open') {
          const map = tokens[j].map;
          if (map) {
            const sourceLine = lines[map[0]] || '';
            if (isTableRuleLine(sourceLine)) {
              // Mark the preceding data row
              if (lastDataTrOpenIndex >= 0) {
                if (!tokens[lastDataTrOpenIndex].meta) tokens[lastDataTrOpenIndex].meta = {};
                tokens[lastDataTrOpenIndex].meta.ruleAfter = 'light';
              }
              // Find the matching tr_close and remove the whole row
              let k = j + 1;
              while (k < tokens.length && tokens[k].type !== 'tr_close') k++;
              tokens.splice(j, k - j + 1); // remove tr_open … tr_close
              continue; // re-examine index j (now points to the next token)
            } else {
              lastDataTrOpenIndex = j;
            }
          }
        }
        j++;
      }

      i = j + 1;
    }

    return true;
  });
}

/** Markdown-it plugin to convert the front-matter token to a renderable token, for previews */
export function convertFrontMatter(md: MarkdownIt) {
  md.core.ruler.after('block', 'convert_front_matter', (state: StateCore) => {
    if (state.tokens.length && state.tokens[0].type === 'front_matter') {
      const replace = new state.Token('fence', 'code', 0);
      replace.map = state.tokens[0].map;
      replace.info = 'yaml';
      replace.content = state.tokens[0].meta;
      state.tokens[0] = replace;
    }
    return true;
  });
}

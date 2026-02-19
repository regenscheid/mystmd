import type { DirectiveSpec, DirectiveData, GenericNode } from 'myst-common';
import { addCommonDirectiveOptions, commonDirectiveOptions } from './utils.js';

/**
 * The `abbreviations` directive allows users to define abbreviations inline in their
 * document content using definition list syntax. Each term is the short form and each
 * description is the long form. The directive feeds these abbreviations into the existing
 * text-replacement transform so all instances are replaced throughout the page, and renders
 * as a visible list (like a glossary of abbreviations) in the output.
 *
 * The `:inherit:` option (default: true) controls whether abbreviations from page/project
 * frontmatter are merged in with the directive-defined abbreviations.
 */
export const abbreviationsDirective: DirectiveSpec = {
  name: 'abbreviations',
  alias: ['abbreviationlist'],
  body: {
    type: 'myst',
    required: true,
  },
  options: {
    ...commonDirectiveOptions('abbreviationList'),
    inherit: {
      type: Boolean,
    },
  },
  run(data: DirectiveData): GenericNode[] {
    const abbreviationList: GenericNode = {
      type: 'abbreviationList',
      inherit: data.options?.inherit !== false,
      children: data.body as GenericNode[],
    };
    addCommonDirectiveOptions(data, abbreviationList);
    return [abbreviationList];
  },
};

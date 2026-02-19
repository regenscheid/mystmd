import type { Plugin } from 'unified';
import type { GenericParent } from 'myst-common';
import { toText, fileError, RuleId } from 'myst-common';
import { selectAll } from 'unist-util-select';
import type { Abbreviation, Text } from 'myst-spec';
import { u } from 'unist-builder';
import type { FindAndReplaceSchema, RegExpMatchObject } from 'mdast-util-find-and-replace';
import { findAndReplace } from 'mdast-util-find-and-replace';
import type { VFile } from 'vfile';

type Options = {
  /** An object of abbreviations { "TLA": "Three Letter Acronym" } */
  abbreviations?: Record<string, string | null>;
  /**
   * Expand the abbreviation the first time it is encountered,
   *
   * i.e. `TLA` --> `Three Letter Acronym (TLA)`
   */
  firstTimeLong?: boolean;
};

// We will not replace abbreviation text inside of these nodes
const doNotModifyParents = new Set(['link', 'crossReference', 'cite', 'code', 'abbreviation', 'abbreviationList']);

function replaceText(mdast: GenericParent, opts: Options) {
  if (!opts?.abbreviations || Object.keys(opts.abbreviations).length === 0) return;
  const replacements: FindAndReplaceSchema = Object.fromEntries(
    Object.entries(opts.abbreviations)
      .filter(([abbr]) => abbr.length > 1) // We can't match on single characters!
      .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0])) // Sort by length (longest-first) then locale-ordering
      .map(([abbr, title]) => [
        abbr,
        (value: any, { stack }: RegExpMatchObject) => {
          if (!title) {
            // Change the type of this match to a transient node to guard from further replacements
            return u('__skippedAbbreviation__', value);
          }
          if (stack.slice(-1)[0].type !== 'text') return false;
          const parent = stack.find((p) => doNotModifyParents.has(p.type));
          if (parent) return false;
          return u('abbreviation', { title }, [u('text', value)]);
        },
      ]),
  );
  findAndReplace(mdast as any, replacements);
  // Restore the original `text` type of the transient replacements performed above
  selectAll('__skippedAbbreviation__', mdast).forEach((n) => {
    n.type = 'text';
  });
}

export function abbreviationTransform(mdast: GenericParent, opts?: Options, vfile?: VFile) {
  // Extract abbreviations from abbreviationList directive nodes
  const directiveAbbreviations: Record<string, string> = {};
  let hasInheritFalse = false;
  const abbreviationLists = selectAll('abbreviationList', mdast) as GenericParent[];
  abbreviationLists.forEach((abbrList) => {
    if (abbrList.inherit === false) {
      hasInheritFalse = true;
    }
    abbrList.children?.forEach((list) => {
      if (list.type !== 'definitionList') {
        if (vfile) {
          fileError(
            vfile,
            'Unexpected node as a child of an abbreviations directive, expected only `definitionList` children',
            {
              node: list,
              ruleId: RuleId.abbreviationListUsesDefinitionList,
            },
          );
        }
        return;
      }
      const children = (list as GenericParent).children ?? [];
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.type === 'definitionTerm') {
          const shortForm = toText(child);
          // Look for the next definitionDescription
          const next = children[i + 1];
          if (next && next.type === 'definitionDescription') {
            const longForm = toText(next);
            directiveAbbreviations[shortForm] = longForm;
          }
        }
      }
    });
  });

  // Merge abbreviations: directive takes priority over frontmatter
  let abbreviations: Record<string, string | null>;
  if (hasInheritFalse) {
    // If any abbreviationList has inherit: false, use only directive abbreviations
    abbreviations = { ...directiveAbbreviations };
  } else {
    // Default: merge frontmatter abbreviations with directive abbreviations (directive wins)
    abbreviations = { ...(opts?.abbreviations ?? {}), ...directiveAbbreviations };
  }

  if (Object.keys(abbreviations).length === 0 && (!opts?.abbreviations || Object.keys(opts.abbreviations).length === 0)) return;

  const mergedOpts: Options = {
    ...opts,
    abbreviations,
  };

  // Inline abbreviations have lower priority to passed-in abbreviations
  // So, we replace conflicting titles with those that have been passed-in
  const inlineAbbreviations = selectAll('abbreviation', mdast) as Abbreviation[];
  inlineAbbreviations.forEach((node) => {
    if (node.title) return;
    const abbr = toText(node);
    const title = mergedOpts.abbreviations?.[abbr];
    if (title) node.title = title;
  });

  // Replace instances of abbreviated constructs with their titles
  replaceText(mdast, mergedOpts);

  if (mergedOpts.firstTimeLong) {
    const new_abbreviations = selectAll('abbreviation', mdast) as Abbreviation[];
    const explained = new Set();
    new_abbreviations.forEach((node) => {
      if (explained.has(node.title)) return;
      explained.add(node.title);
      const short = node.children[0] as unknown as Text;
      short.value = `${node.title} (${short.value})`;
    });
  }
}

export const abbreviationPlugin: Plugin<[Options], GenericParent, GenericParent> =
  (opts) => (tree, vfile) => {
    abbreviationTransform(tree, opts, vfile);
  };

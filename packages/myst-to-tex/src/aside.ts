import type { Handler } from './types.js';
import { addIndexEntries } from './utils.js';

/**
 * Render `{aside}`, `{margin}`, `{sidebar}` and `{topic}` as an in-line block.
 *
 * On the web these sit in the page margin. Print has no margin column wide
 * enough for the multi-paragraph asides these directives usually carry, so the
 * LaTeX output keeps them in the text flow as a breakable box rather than
 * pushing them into `\marginpar`, which cannot break across pages and silently
 * drops overflow.
 *
 * All four directive names produce a single `aside` node, so one handler covers
 * them; `kind` (`sidebar`/`topic`) is not distinguished here. A template that
 * wants to tell them apart can read the class or redefine the environment.
 *
 * An `{aside} Some title` argument arrives as a leading `admonitionTitle`
 * child and is rendered by that node's own handler (bold, followed by a line
 * break), exactly as an admonition title is.
 */
export const asideHandler: Handler = (node, state) => {
  state.data.hasAside = true;
  // The default `mystmdaside` definition below wraps `framed`.
  state.usePackages('framed');
  addIndexEntries(node, state);
  state.write('\\begin{mystmdaside}\n');
  if (node.identifier) {
    // Asides are not enumerated, but they can still be a cross-reference
    // target; without the label `\hyperref` from the reference would dangle.
    state.write(`\\label{${node.identifier}}`);
  }
  state.renderChildren(node, true);
  state.ensureNewLine(true);
  state.write('\\end{mystmdaside}');
  state.closeBlock(node);
};

/**
 * LaTeX preamble block for the aside environment.
 *
 * The default delegates to `framed`, the same environment mystmd admonitions
 * use, so an aside is styled by every template that already styles admonitions
 * -- including those that restyle `framed` as a breakable tcolorbox.
 *
 * `\@ifundefined` means a template can give asides a look of their own by
 * defining `mystmdaside` before this preamble is emitted, and
 * `\renewenvironment{mystmdaside}` works afterwards.
 */
export const ASIDE_PREAMBLE = `%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%
% aside environment (mystmd)
% Rendered in the text flow, not the margin. Templates may override by
% defining 'mystmdaside' before this, or with \\renewenvironment after it.
\\makeatletter
\\@ifundefined{mystmdaside}{%
  \\newenvironment{mystmdaside}{\\begin{framed}}{\\end{framed}}%
}{}%
\\makeatother
%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%`;

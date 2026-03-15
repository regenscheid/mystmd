import type { Handler } from './types.js';

/**
 * Escape a field name string for safe use inside LaTeX macro arguments.
 * Handles the most common special characters.
 */
function escapeFieldName(name: string): string {
  return name
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/[%$&#^_{}~]/g, (c) => `\\${c}`)
    .replace(/</g, '\\textless{}')
    .replace(/>/g, '\\textgreater{}');
}

export const fieldListHandler: Handler = (node, state) => {
  state.data.hasFieldList = true;
  state.usePackages('tcolorbox');
  const title = node.title ?? '';
  state.write(`\\begin{fieldlist}{${title}}\n`);
  state.renderChildren(node);
  state.write('\\end{fieldlist}\n');
  state.closeBlock(node);
};

export const fieldHandler: Handler = (node, state) => {
  const escaped = escapeFieldName(node.field_name ?? '');
  state.write(`\\fielditem{${escaped}}{`);
  state.renderChildren(node, true);
  state.trimEnd();
  state.write('}\n');
};

/**
 * LaTeX preamble block for the fieldlist environment.
 *
 * Uses \@ifundefined / \providecommand so templates can override by defining
 * 'fieldlist' or '\fielditem' before this preamble is emitted.
 *
 * Layout strategy (no tables):
 *   - \fielditem entries are collected during the environment body.
 *   - Each entry measures its label width with \settowidth.
 *   - At \end{fieldlist} the max label width is known; rows are rendered with
 *     \makebox (fixed-width label) + minipage (value column).
 *   - tcolorbox[breakable] provides the surrounding box and soft page-break.
 */
export const FIELD_LIST_PREAMBLE = `%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%
% field-list environment (mystmd)
% Templates may override by defining 'fieldlist' or '\\fielditem' before this.
\\AtBeginDocument{\\tcbuselibrary{breakable,skins}}
\\makeatletter
\\@ifundefined{fieldlist}{%
  \\newlength{\\fieldlistlabelsep}%
  \\setlength{\\fieldlistlabelsep}{1.5em}%
  \\newlength{\\@fl@labelwidth}%
  \\newenvironment{fieldlist}[1]{%
    \\def\\@fltitle{#1}%
    \\global\\setlength{\\@fl@labelwidth}{0pt}%
    \\let\\@fl@items\\@empty
    \\def\\fielditem##1##2{%
      \\settowidth{\\@tempdima}{\\textbf{##1}}%
      \\ifdim\\@tempdima>\\@fl@labelwidth
        \\global\\setlength{\\@fl@labelwidth}{\\@tempdima}%
      \\fi
      \\expandafter\\g@addto@macro\\expandafter\\@fl@items\\expandafter{%
        \\noexpand\\@fl@row{##1}{##2}%
      }%
    }%
  }{%
    \\addtolength{\\@fl@labelwidth}{\\fieldlistlabelsep}%
    \\def\\@fl@row##1##2{%
      \\noindent
      \\makebox[\\@fl@labelwidth][l]{\\textbf{##1}}%
      \\begin{minipage}[t]{\\dimexpr\\linewidth-\\@fl@labelwidth\\relax}%
        ##2%
      \\end{minipage}\\par\\medskip
    }%
    \\ifx\\@fltitle\\@empty
      \\begin{tcolorbox}[breakable,boxrule=0.4pt,colback=white,colframe=black]%
    \\else
      \\begin{tcolorbox}[breakable,boxrule=0.4pt,colback=white,colframe=black,%
        title={\\textbf{\\@fltitle}}]%
    \\fi
    \\@fl@items
    \\end{tcolorbox}%
  }%
}{}%
\\providecommand{\\fielditem}[2]{}%
\\makeatother
%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%`;

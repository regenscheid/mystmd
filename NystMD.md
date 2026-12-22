# NystMD — Extended MyST Features

This document describes features added to this MyST fork beyond the upstream MyST specification.

**Upstream sync:** merged with `jupyter-book/main` at `171a7ff3` (2026-12-08).
To update again, see [Updating from upstream](#updating-from-upstream).

---

## Table Directives

The `table`, `list-table`, and `csv-table` directives all support the following additional options.

### `:widths:` — Column Widths

Sets individual column widths as a space-separated list.

```
.. list-table::
   :widths: 30 40 30

   * - A
     - B
     - C
```

Accepts:
- Numbers interpreted as percentages: `30 40 30` → 30%, 40%, 30%
- Explicit percentages: `30% 40% 30%`
- Mixed: `30 40%` (each value is normalized)

Values do not need to sum to 100%; they are used as proportions relative to the table width.

### `:width:` — Overall Table Width

Controls the total width of the table.

```
.. table:: My Table
   :width: 80%

   | A | B |
   |---|---|
   | 1 | 2 |
```

Accepts:
- Percentages relative to `\linewidth`: `"80%"`
- Absolute LaTeX lengths: `"10cm"`, `"120pt"`

### `:float:` — Float Placement

Controls LaTeX float placement. Accepts space- or hyphen-separated placement keywords.

| Value | LaTeX specifier | Meaning |
|-------|----------------|---------|
| `true` (default) | `[!htbp]` | Standard automatic placement |
| `false` | `[H]` | Pin exactly here (requires `float` package) |
| `here` | `[!h]` | Prefer current position |
| `top` | `[!t]` | Prefer top of page |
| `bottom` | `[!b]` | Prefer bottom of page |
| `page` | `[!p]` | Float page only |
| `here top` or `here-top` | `[!ht]` | Prefer here, then top |

```
.. table:: Fixed-position table
   :float: false
```

### `:float-strict:` — Strict Float Constraints

Boolean (default `false`). When `true`, removes the `!` override modifier from the placement specifier, letting LaTeX enforce its internal float constraints.

```
.. table::
   :float: top
   :float-strict: true
```

Results in `[t]` instead of `[!t]`.

### `:multipage:` — Multi-Page Tables

Boolean (default `false`). When `true`, uses LaTeX's `longtable` environment so the table can span multiple pages.

```
.. list-table::
   :multipage:
   :header-rows: 1

   * - Column A
     - Column B
```

### `:rules:` — Internal Table Rules

Controls internal grid lines within the table body.

| Value | Effect |
|-------|--------|
| `none` (default) | No internal rules |
| `rows` | Light horizontal rule (`\lightrule`) between body rows |
| `columns` | Vertical separators between columns |
| `grid` | Both horizontal and vertical rules |

```
.. list-table::
   :header-rows: 1
   :rules: rows

   * - Name
     - Value
   * - Alpha
     - 1
   * - Beta
     - 2
```

The `\lightrule` command is defined in the LaTeX preamble as `\specialrule{0.25pt}{0pt}{0pt}` (a thin rule from the `booktabs` package). Templates can override it with `\renewcommand`.

### `:class:` — Text Size Classes

Applying a text-size class to a table wraps the content with a size macro in LaTeX output.

| Class name | LaTeX size |
|------------|-----------|
| `text-large`, `text-lg` | `\large` |
| `text-normal`, `text-base` | `\normalsize` |
| `text-small`, `text-sm` | `\small` |
| `text-verysmall`, `text-xs` | `\footnotesize` |

```
.. table::
   :class: text-small

   | A | B |
   |---|---|
   | 1 | 2 |
```

---

## Table Syntax: Horizontal Rule Lines (`+---`)

In standard pipe-table syntax, you can insert a `+---` separator line between body rows to emit a light horizontal rule in LaTeX output.

```
| Name  | Value |
|-------|-------|
| Alpha | 1     |
| Beta  | 2     |
+---
| Gamma | 3     |
| Delta | 4     |
```

The separator line must start with `+-` and contain only `+`, `-`, and spaces. It triggers `\lightrule` in the LaTeX output between those rows, allowing visual grouping within a single table.

---

## Field Lists

### `field-list` Directive

Renders a structured list of field/value pairs. Field names support rich inline MyST content (math, formatting, links).

```
.. field-list::

   Algorithm: AES-128
   Key length: :math:`n = 128` bits
   **Status**: Active
```

In LaTeX, this renders using a `tcolorbox`-based `fieldlist` environment.

---

## Abbreviations

### `abbreviations` Directive

Defines abbreviations inline in the document. Defined abbreviations are automatically substituted throughout the document and rendered as a visible list at the directive location.

Aliases: `abbreviations`, `abbreviationlist`

```
.. abbreviations::

   SAML
     Security Assertion Markup Language

   OAuth
     Open Authorization
```

**`:inherit:`** option (boolean, default `true`): When `true`, merges with abbreviations defined in the document frontmatter. Directive definitions take priority over frontmatter on conflicts.

In LaTeX, the abbreviation list is rendered via the `glossaries` package using the `\mystmdprintacronyms` macro (see [Template Customization](#latex-template-customization) below).

---

## Glossary Enhancements

The `glossary` directive now emits a `\mystmdprintglossary` macro at the directive's position in LaTeX output, rather than relying solely on the template to place glossary output.

---

## Bibliography Directive

The `bibliography` directive now emits a `\mystmdprintbibliography{<file>}` macro at its position in the document. The appropriate default is defined in the preamble based on the bibliography backend:

- **natbib** (default): `\bibliography{<file>}`
- **biblatex**: `\printbibliography`

---

## LaTeX Template Customization

This fork emits several `\providecommand` hooks in the generated preamble. Since `\providecommand` only defines a command if it isn't already defined, templates can pre-define any of these with `\newcommand` at the top of the template file — mystmd's preamble will leave them untouched.

Alternatively, use `\renewcommand` after mystmd's preamble block (e.g., just before `\begin{document}`).

### Table Environments

Templates can replace the table environments entirely:

```latex
% Override the standard table environment (1 arg: column spec)
\renewenvironment{mystmdtable}[1]{\begin{tabular}{#1}}{\end{tabular}}

% Override the long table environment
\renewenvironment{mystmdlongtable}[1]{\begin{longtable}{#1}}{\end{longtable}}
```

### Header Row Shading

Two hooks control header row appearance:

| Macro | Default | Purpose |
|-------|---------|---------|
| `\mystmdtableheaderrow` | no-op | Inserted before each header row; use to add `\rowcolor` |
| `\mystmdtableheadercell{#1}` | `#1` | Wraps each header cell's content |

**Example — black header with white bold text:**

```latex
\usepackage[table]{xcolor}
\newcommand{\mystmdtableheaderrow}{\rowcolor{black}}
\newcommand{\mystmdtableheadercell}[1]{\textcolor{white}{\textbf{#1}}}
```

**Example — gray header, default text:**

```latex
\usepackage[table]{xcolor}
\newcommand{\mystmdtableheaderrow}{\rowcolor{gray!30}}
```

Place these definitions at the top of your template file (before mystmd's generated preamble content) using `\newcommand`, or after it using `\renewcommand`.

### Row Rule Style

```latex
% Override the thin rule used between rows with :rules: rows or :rules: grid
\renewcommand{\lightrule}{\specialrule{0.5pt}{2pt}{2pt}}
```

### Text Size Wrappers

```latex
% Override individual size classes
\renewcommand{\mystmdtableskin@text-small}[1]{{\footnotesize #1}}
```

### Glossary Rendering

```latex
% Override how the glossary is printed
\renewcommand{\mystmdprintglossary}{\printglossary[type=main]}

% Override how the acronym list is printed
\renewcommand{\mystmdprintacronyms}{\printglossary[type=\acronymtype]}

% Override how the bibliography is printed
\renewcommand{\mystmdprintbibliography}[1]{\bibliography{#1}}
```

### Aside Boxes

`mystmdaside` defaults to `framed`, the environment mystmd admonitions use, so
asides inherit whatever styling a template already gives admonitions. Give them
a look of their own by defining the environment before the mystmd preamble, or
redefining it after:

```latex
\usepackage{tcolorbox}
\newtcolorbox{mystmdaside}{
  breakable, colback=blue!5, colframe=blue!60,
  before={\par\vspace{4pt}}, after={\par\vspace{4pt}},
}
```

A template that restyles `framed` as a box after a heading should keep the
`\leavevmode\par` guard in it: a box opened while a heading's `\everypar` hook
is still pending unbalances tagpdf's paragraph tagging.

---

## Requirement Boxes

NIST technical publications state normative requirements in numbered boxes. The
`requirement` directive (an alias of the `proof` directive, with kind
`requirement`) renders one. `prf:requirement` and `proof:requirement` work too:

```
:::{requirement}
:label: req-server-use-tls13
TLS servers **shall** be configured to use TLS 1.3.
:::
```

Requirements are numbered and referenceable. A reference with empty link text
resolves to `Requirement 3.1`:

```
Cipher suites other than those in requirements [](#req-first) to [](#req-last)
**shall not** be used.
```

In LaTeX output the directive emits a `reqbox` environment, which the template
is expected to define (see [Template Customization](#latex-template-customization)):

```latex
\usepackage{tcolorbox}
\newtcolorbox[auto counter,number within=section]{reqbox}[1][]{
  colback=gray!5, colframe=gray!85, fonttitle=\bfseries,
  title=Requirement~\thetcbcounter:, #1,
}
```

---

## Asides in LaTeX

Upstream renders `{aside}`, `{margin}`, `{sidebar}` and `{topic}` on the web but
has no LaTeX handler for them, so their content is dropped from PDF output
without an error -- only an `Unhandled LaTeX conversion for node of "aside"`
warning. This fork renders them in the text flow:

```
:::{aside} SHA2 vs. SHA3
HMAC-SHA-512 is used here because CNSA 2.0 does not allow
Keccak-based PRFs in a KDF.
:::
```

becomes

```latex
\begin{mystmdaside}
\textbf{SHA2 vs. SHA3}\\
HMAC-SHA-512 is used here because CNSA 2.0 does not allow
Keccak-based PRFs in a KDF.
\end{mystmdaside}
```

Notes:

- **In the text flow, not the margin.** These asides routinely run to several
  paragraphs and can hold tables; `\marginpar` cannot break across pages and
  silently drops the overflow, so the box stays inline at full text width.
- **All four directive names produce one `aside` node**, and `kind`
  (`sidebar`, `topic`) is not distinguished in the output. A template that needs
  to tell them apart can key off the class.
- **The title** is a leading `admonitionTitle` child, rendered by that node's
  own handler exactly as an admonition title is.
- **`:label:` emits `\label`.** Asides are not numbered, so a reference to one
  renders as `\hyperref`, which needs the label as its anchor.

The `{card}` directive is still unhandled in LaTeX; its content is dropped from
PDF output.

---

## Numbering Within a Heading Level

`numbering.<kind>.within` numbers a kind inside a heading level, equivalent to
LaTeX's `number within=section`. The count restarts with each new heading at
that level and is prefixed by that heading's number:

```yaml
numbering:
  title: false
  headings: true
  "proof:requirement":
    within: heading_1
```

With the above, requirements in section 3 are numbered 3.1, 3.2, ... and the
first requirement in section 4 restarts at 4.1.

`within` accepts `heading_1` through `heading_6` (and the `h1`...`h6` aliases).
The numbering key for a `proof` kind is `proof:<kind>`, matching the node's
reference kind. Without `within`, numbering is sequential across the document.

---

## Authoring `.tex` Templates: Reserved Delimiters

jtex renders a template with nunjucks using LaTeX-friendly delimiters:

| Delimiter | Meaning |
|-----------|---------|
| `[# ... #]` | block (`if`, `for`, ...) |
| `[- ... -]` | variable |
| `%# ... #%` | comment |

These are matched by the lexer before anything else, so a template may not contain those two
character sequences anywhere, for any reason:

- **TeX comments are not exempt.** `% see [#1] above` breaks the render.
- **`raw` does not help.** `[# raw #]...[# endraw #]` still fails, because the opening `[#` of the
  inner text is tokenized regardless.

This matters in practice because `[#1]` is ordinary LaTeX: it is how an environment forwards its
optional argument.

```latex
% Breaks the template render:
\newenvironment{mybox}[1][]{\begin{tcolorbox}[#1]}{\end{tcolorbox}}

% Works — TeX ignores the space in an optional argument:
\newenvironment{mybox}[1][]{\begin{tcolorbox}[ #1]}{\end{tcolorbox}}
```

Where the argument is not needed, `etoolbox`'s hooks avoid the question entirely:

```latex
\BeforeBeginEnvironment{mybox}{\leavevmode\par}
```

A template render error is reported and no output is written. `myst build --strict` exits
non-zero on it; without `--strict` the build continues and any earlier output file is left
untouched, so check for `Template render error` in the log.

---

## Updating from upstream

The fork's own commits sit on top of `jupyter-book/main`; merge, don't rebase.

```bash
git fetch jupyter-book
git switch -c update-fork main
git merge jupyter-book/main
```

Files the fork owns outright — `tables.ts`, `table.ts`, `field-list.ts`,
`fieldList.ts`, `preamble.ts`, `abbreviations.ts` — rarely conflict. The ones
that do are where the fork adds to a file upstream also edits:

| File | What to watch for |
|------|-------------------|
| `myst-to-html/src/schema.ts` | Handler registration; upstream changed the handler API in unified 11 (`element(state, …)` / `state.all(node)`). Keep `abbreviationList`, `fieldList`, `field` in `mystHandlers`. |
| `myst-spec/src/index.ts` | Explicit export list — re-add `Field`, `FieldList`, `AbbreviationList`. |
| `myst-to-tex/src/container.ts` | Keep the multipage/longtable early-return branch. |
| `myst-cli/src/process/mdast.ts` | Keep the `numbering.title.enabled` guard on the offset. |
| `myst-ext-proof/src/proof.ts` | `requirement` lives in `PROOF_KINDS`; only the bare alias is appended. |
| `myst-transforms/src/enumerate.ts` | The `enumerated = false` marking must stay scoped to `equation`/`subequation`. |

After merging:

```bash
bun install && bun run build && bun run test
bun run lint:format          # upstream uses oxfmt, not prettier
```

Run the suite serially if it looks flaky — several tests hit the network and
fail under parallel turbo on upstream too:

```bash
npx turbo run test --concurrency 1
```

### Gotchas

- The repo is **bun**-managed. Never run `npm install` here; it writes a
  `package-lock.json` that does not belong in the tree.
- `node.enumerated = false` in `enumerate.ts` exists so `myst-to-tex` emits
  `equation*`. Applying it to headings, figures or tables makes LaTeX emit
  `\section*` and makes Typst drop heading `<label>` anchors, which silently
  breaks cross-references. Keep it scoped to math.
- `myst-spec`'s `TableCell` declares `width?: number`; the `:widths:` option
  also takes percentage strings, so `tables.ts` omits `width` before widening it.

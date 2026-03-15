import type { DirectiveSpec, DirectiveData, DirectiveContext, GenericNode } from 'myst-common';
import { fileError, RuleId } from 'myst-common';
import type { VFile } from 'vfile';

/** Pattern for a non-indented field-start line: `FIELD_NAME: value` */
const FIELD_START_RE = /^([^:]+):(.*)/;

/** Returns true if the line is indented (starts with space or tab). */
function isIndented(line: string): boolean {
  return line.length > 0 && (line[0] === ' ' || line[0] === '\t');
}

/** Returns true if the line is blank (empty or whitespace only). */
function isBlank(line: string): boolean {
  return line.trim() === '';
}

/**
 * Trim the indentation prefix from a continuation line.
 * Removes exactly one leading space or tab.
 */
function stripOneIndent(line: string): string {
  if (line.startsWith('\t')) return line.slice(1);
  if (line.startsWith(' ')) return line.slice(1);
  return line;
}

export const fieldListDirective: DirectiveSpec = {
  name: 'field-list',
  arg: {
    type: String,
    doc: 'Optional title for the field-list block.',
  },
  body: {
    type: String,
    doc: 'Field entries in the form "FIELD_NAME: value", with indented continuation lines.',
  },
  run(data: DirectiveData, vfile: VFile, ctx: DirectiveContext): GenericNode[] {
    const title = data.arg ? (data.arg as string).trim() : undefined;
    const rawBody = (data.body as string | undefined) ?? '';

    if (!rawBody.trim()) {
      return [{ type: 'fieldList', title, children: [] }];
    }

    const lines = rawBody.split('\n');

    type RawField = {
      field_name: string;
      valueLines: string[];
      startLine: number; // 0-based index into lines[]
    };

    const rawFields: RawField[] = [];
    let current: RawField | null = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Blank non-indented line at top level: not allowed unless inside a field
      if (isBlank(line) && !isIndented(line)) {
        if (current === null) {
          // Skip leading blank lines silently
          continue;
        }
        // Non-indented blank line terminates the current field
        if (current !== null) {
          rawFields.push(current);
          current = null;
        }
        continue;
      }

      if (isIndented(line) || (isBlank(line) && current !== null)) {
        // Continuation line (indented, or blank while inside a field)
        if (current === null) {
          fileError(
            vfile,
            `field-list: indented continuation line before any field (line ${i + 1}): ${JSON.stringify(line)}`,
            { node: data.node, ruleId: RuleId.directiveBodyCorrect },
          );
          return [];
        }
        current.valueLines.push(stripOneIndent(line));
        continue;
      }

      // Non-indented, non-blank line: must be a field start
      const match = FIELD_START_RE.exec(line);
      if (!match) {
        fileError(
          vfile,
          `field-list: non-indented line is not a valid "FIELD_NAME: value" entry (line ${i + 1}): ${JSON.stringify(line)}`,
          { node: data.node, ruleId: RuleId.directiveBodyCorrect },
        );
        return [];
      }

      const field_name = match[1].trim();
      if (!field_name) {
        fileError(
          vfile,
          `field-list: empty field name (line ${i + 1}): ${JSON.stringify(line)}`,
          { node: data.node, ruleId: RuleId.directiveBodyCorrect },
        );
        return [];
      }

      // Finalize the previous field
      if (current !== null) {
        rawFields.push(current);
      }

      const firstValueLine = match[2]; // everything after the first colon
      current = {
        field_name,
        valueLines: [firstValueLine],
        startLine: i,
      };
    }

    // Finalize the last field
    if (current !== null) {
      rawFields.push(current);
    }

    // Parse each field value as MyST content
    const fields: GenericNode[] = rawFields.map((raw) => {
      // Remove trailing blank lines from value to avoid extra spacing
      let valueLines = raw.valueLines;
      while (valueLines.length > 0 && isBlank(valueLines[valueLines.length - 1])) {
        valueLines = valueLines.slice(0, -1);
      }

      const rawValue = valueLines.join('\n');
      const parsed = ctx.parseMyst(rawValue, raw.startLine);
      const children = (parsed.children ?? []) as GenericNode[];

      // Parse the field name as inline MyST to support subscripts, superscripts, math, etc.
      const labelParsed = ctx.parseMyst(raw.field_name, raw.startLine);
      const firstBlock = labelParsed.children?.[0] as GenericNode | undefined;
      const label: GenericNode[] =
        firstBlock?.type === 'paragraph' && firstBlock.children
          ? (firstBlock.children as GenericNode[])
          : ((labelParsed.children as GenericNode[]) ?? []);

      return {
        type: 'field',
        field_name: label,
        children,
      } as unknown as GenericNode;
    });

    return [
      {
        type: 'fieldList',
        title,
        children: fields,
      } as GenericNode,
    ];
  },
};

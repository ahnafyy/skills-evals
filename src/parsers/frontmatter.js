'use strict';

/**
 * Minimal YAML-ish frontmatter parser.
 *
 * Supports the subset of YAML actually used by agent artifacts: scalar
 * values, quoted strings, booleans, inline arrays ([a, b]), and simple
 * block lists, and auto-indented literal/folded block scalars. Deliberately not a general YAML parser — zero dependencies.
 */

function unquote(v) {
  return v.replace(/^['"]|['"]$/g, '');
}

function blockScalar(lines, marker) {
  const first = lines.find((line) => line.trim());
  if (!first) return marker.endsWith('+') ? '\n'.repeat(lines.length) : '';
  const indent = first.search(/\S/);
  let text = '';
  let previous = '';
  let blanks = 0;
  for (const line of lines) {
    if (!line.trim()) {
      blanks++;
      continue;
    }
    const next = line.slice(indent);
    const fold = marker[0] === '>' && previous && !previous.startsWith(' ') && !next.startsWith(' ');
    text += '\n'.repeat(blanks);
    if (previous && !fold) text += '\n';
    if (fold && !blanks) text += ' ';
    text += next;
    previous = next;
    blanks = 0;
  }
  if (marker.endsWith('-')) return text;
  return text + '\n'.repeat(marker.endsWith('+') ? blanks + 1 : 1);
}

/**
 * Parse frontmatter from the top of a markdown file.
 * @param {string} content
 * @returns {{ data: object|null, body: string }} data is null when no
 *   frontmatter block is present; body is the content after the block.
 */
function parseFrontmatter(content) {
  const m = content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { data: null, body: content };

  const data = {};
  let currentKey = null;

  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;

    // Block list item under the current key: "  - value"
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentKey) {
      if (!Array.isArray(data[currentKey])) data[currentKey] = [];
      data[currentKey].push(unquote(listItem[1].trim()));
      continue;
    }

    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    if (!key || /\s/.test(key)) continue;
    let value = line.slice(idx + 1).trim();
    currentKey = key;

    const block = value.match(/^([>|][+-]?)(?:\s+#.*)?$/);
    if (block) {
      const indent = line.search(/\S/);
      const start = i + 1;
      while (i + 1 < lines.length && (!lines[i + 1].trim() || lines[i + 1].search(/\S/) > indent)) i++;
      data[key] = blockScalar(lines.slice(start, i + 1), block[1]);
      currentKey = null;
    } else if (value === '') {
      data[key] = ''; // may be filled in by a following block list
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((v) => unquote(v.trim()))
        .filter(Boolean);
    } else if (value === 'true' || value === 'false') {
      data[key] = value === 'true';
    } else {
      data[key] = unquote(value);
    }
  }

  return { data, body: content.slice(m[0].length) };
}

module.exports = { parseFrontmatter };

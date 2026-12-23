'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFrontmatter } = require('../src/parsers/frontmatter');

test('parses scalar frontmatter and body', () => {
  const { data, body } = parseFrontmatter('---\nname: foo\ndescription: "does a thing"\n---\n\n# Body\n');
  assert.equal(data.name, 'foo');
  assert.equal(data.description, 'does a thing');
  assert.equal(body.trim(), '# Body');
});

test('returns null data when no frontmatter', () => {
  const { data, body } = parseFrontmatter('# Just markdown\n');
  assert.equal(data, null);
  assert.equal(body, '# Just markdown\n');
});

test('parses inline arrays and booleans', () => {
  const { data } = parseFrontmatter("---\ntools: ['search', 'fetch']\nalwaysApply: false\n---\nx\n");
  assert.deepEqual(data.tools, ['search', 'fetch']);
  assert.equal(data.alwaysApply, false);
});

test('parses block lists', () => {
  const { data } = parseFrontmatter('---\nglobs:\n  - src/api/**\n  - src/server/**\n---\nx\n');
  assert.deepEqual(data.globs, ['src/api/**', 'src/server/**']);
});

test('handles crlf line endings', () => {
  const { data } = parseFrontmatter('---\r\nname: foo\r\n---\r\nbody');
  assert.equal(data.name, 'foo');
});

test('folded skill descriptions retain routing vocabulary without leaking metadata', () => {
  const { parse } = require('../src/parsers');
  const { buildCorpus, rank } = require('../src/trigger/text');
  const text = [
    '---', 'name: billing', 'description: >-', '  Handle refunds',
    '  for invoices', '  name: still text', 'tools: [read]', '---', 'Body',
  ].join('\r\n');
  const skill = parse('skill', text, 'billing/SKILL.md', 'billing/SKILL.md');
  assert.equal(skill.name, 'billing');
  assert.equal(skill.description, 'Handle refunds for invoices name: still text');
  assert.deepEqual(skill.meta.tools, ['read']);
  assert.equal(skill.body, 'Body');
  assert.ok(rank('refunds', buildCorpus([skill]))[0].score > 0);
});

test('block scalars preserve literal lines, paragraphs and indented text', () => {
  const { data } = parseFrontmatter([
    '---', 'literal: |-', '  first', '  - second', '  # third',
    'folded: >', '  first', '', '  next', '    code', '  last', 'active: true', '---',
  ].join('\n'));
  assert.equal(data.literal, 'first\n- second\n# third');
  assert.equal(data.folded, 'first\nnext\n  code\nlast\n');
  assert.equal(data.active, true);
});

test('block chomping applies only to the scalar and stops before the next key', () => {
  const { data } = parseFrontmatter('---\nkeep: |+ # trailing lines\n  line\n\nclip: |\n  line\n\nempty: >-\nnext: ok\n---');
  assert.deepEqual(data, { keep: 'line\n\n', clip: 'line\n', empty: '', next: 'ok' });
});

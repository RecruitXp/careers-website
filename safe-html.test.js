'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { escapeHtml, isSafeHref, mdToHtml } = require('./public/js/safe-html.js');

describe('escapeHtml', () => {
  test('escapes every character that can open a tag or leave an attribute', () => {
    assert.equal(escapeHtml(`<img src=x onerror="alert('1')">&`), '&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;');
  });

  test('renders null and numbers as text', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(42), '42');
  });
});

describe('mdToHtml', () => {
  test('keeps the supported markdown', () => {
    assert.equal(mdToHtml('## Role\n- **Node** and `SQL`'), '<h2>Role</h2><ul><li><strong>Node</strong> and <code>SQL</code></li></ul>');
  });

  test('escapes HTML typed into a description', () => {
    assert.equal(mdToHtml('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  });

  test('links only web and mail addresses', () => {
    assert.equal(mdToHtml('[site](https://acme.com/a?b=1&c=2)'), '<p><a href="https://acme.com/a?b=1&amp;c=2" target="_blank" rel="noopener">site</a></p>');
    const unsafe = mdToHtml('[click](javascript:alert(document.cookie))');
    assert.doesNotMatch(unsafe, /<a /);
    assert.doesNotMatch(mdToHtml('[click](data:text/html,x)'), /<a /);
    assert.equal(isSafeHref('mailto:jobs@acme.com'), true);
    assert.equal(isSafeHref('data:text/html,x'), false);
  });

  test('cannot break out of the href attribute', () => {
    const html = mdToHtml('[x](https://a.com/" onmouseover="alert`1`)');
    assert.doesNotMatch(html, /onmouseover="/);
  });
});

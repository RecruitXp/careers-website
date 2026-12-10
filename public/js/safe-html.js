'use strict';

// Everything a job carries (title, skills, benefits, description) is typed by a recruiter in the
// ATS and must reach the page as text. Loaded as a plain script in the browser (window.SafeHtml)
// and required by safe-html.test.js under node.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SafeHtml = api;
})(this, function () {
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Only web and mail links; a javascript: or data: URL in a description must not become clickable.
  function isSafeHref(url) {
    return /^(https?:\/\/|mailto:)/i.test(String(url).trim());
  }

  // Input is escaped first, so the patterns below only ever wrap escaped text.
  function inlineMd(text) {
    return escapeHtml(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/_([^_\n]+)_/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, href) {
        return isSafeHref(href) ? '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>' : label;
      });
  }

  function mdToHtml(md) {
    if (!md) return '';
    var html = '';
    var inList = false;
    function closeList() {
      if (inList) { html += '</ul>'; inList = false; }
    }
    String(md).split('\n').forEach(function (line) {
      if (/^### /.test(line)) { closeList(); html += '<h3>' + inlineMd(line.slice(4).trim()) + '</h3>'; }
      else if (/^## /.test(line)) { closeList(); html += '<h2>' + inlineMd(line.slice(3).trim()) + '</h2>'; }
      else if (/^# /.test(line)) { closeList(); html += '<h1>' + inlineMd(line.slice(2).trim()) + '</h1>'; }
      else if (/^- /.test(line)) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + inlineMd(line.slice(2)) + '</li>';
      } else if (line.trim() === '') closeList();
      else { closeList(); html += '<p>' + inlineMd(line) + '</p>'; }
    });
    closeList();
    return html;
  }

  return { escapeHtml: escapeHtml, isSafeHref: isSafeHref, mdToHtml: mdToHtml };
});

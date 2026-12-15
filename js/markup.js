// Turns the light markup used in card text into safe HTML.
//
//   **bold**  *italic*  `code`
//   {m:der Tisch}       colour highlight; the key ("m") is defined in the course's "highlights"
//   - item              bullet list
//   ### Heading         small heading
//   | a | b |           table (a "|---|---|" row after the first one makes it a header row)
//   blank line          new paragraph; a single line break stays a line break
//
// Everything is HTML-escaped first, so course files cannot inject markup or scripts.

import { localized } from './i18n.js';

const COLOR_PATTERN = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMarkup(source, highlights = {}) {
  const value = localized(Array.isArray(source) ? source.join('\n') : source);
  const text = Array.isArray(value) ? value.join('\n') : String(value ?? '');
  const lines = text.split('\n');
  const html = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
    } else if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      html.push(renderTable(rows, highlights));
    } else if (/^\s*[-•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i++].replace(/^\s*[-•]\s+/, ''), highlights)}</li>`);
      }
      html.push(`<ul>${items.join('')}</ul>`);
    } else if (/^\s*#{1,3}\s+/.test(line)) {
      html.push(`<h3>${inline(line.replace(/^\s*#{1,3}\s+/, ''), highlights)}</h3>`);
      i += 1;
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^\s*(\||[-•]\s|#{1,3}\s)/.test(lines[i])) {
        para.push(inline(lines[i++], highlights));
      }
      html.push(`<p>${para.join('<br>')}</p>`);
    }
  }
  return html.join('');
}

function splitRow(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function renderTable(rows, highlights) {
  const parsed = rows.map(splitRow);
  const hasHeader = parsed.length > 1 && parsed[1].every((cell) => /^:?-{2,}:?$/.test(cell));
  const head = hasHeader ? parsed[0] : null;
  const body = hasHeader ? parsed.slice(2) : parsed;
  const cell = (tag, text) => `<${tag}>${inline(text, highlights)}</${tag}>`;
  const thead = head ? `<thead><tr>${head.map((c) => cell('th', c)).join('')}</tr></thead>` : '';
  const tbody = body
    .map((r) => `<tr>${r.map((c, ci) => cell(ci === 0 && head ? 'th' : 'td', c)).join('')}</tr>`)
    .join('');
  return `<div class="table-wrap"><table>${thead}<tbody>${tbody}</tbody></table></div>`;
}

function inline(text, highlights) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\{([a-z0-9]+):([^{}]+)\}/gi, (match, key, inner) => {
    const hl = highlights[key];
    if (!hl) return match;
    const color = COLOR_PATTERN.test(hl.color ?? '') ? hl.color : 'currentColor';
    const label = escapeHtml(localized(hl.label));
    return `<span class="hl" style="--hl:${color}" title="${label}">${inner}</span>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out;
}

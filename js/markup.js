// Turns the light markup used in card text into safe HTML.
//
//   **bold**  *italic*
//   `code`              monospace; bold and italic do not apply inside it, colours do
//   ```python           a code block, up to a closing ``` line; the language name is
//   ...                 optional and only shown as a label. Spaces are kept as written
//   ```                 and colour highlights work inside it.
//   {m:der Tisch}       colour highlight; the key ("m") is defined in the course's "highlights"
//   \{  \}  \`  \*      a literal brace, backtick or asterisk (in JSON, write "\\{")
//   - item              bullet list
//   ### Heading         small heading
//   | a | b |           table (a "|---|---|" row after the first one makes it a header row)
//   blank line          new paragraph; a single line break stays a line break
//
// Everything is HTML-escaped first, so course files cannot inject markup or scripts.

import { localized } from './i18n.js';

const COLOR_PATTERN = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;
const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;

// Backslash escapes are swapped for private characters while the markup is processed,
// and swapped back at the end.
const ESCAPES = { '{': '\u0001', '}': '\u0002', '`': '\u0003', '*': '\u0004' };
const UNESCAPES = Object.fromEntries(Object.entries(ESCAPES).map(([char, code]) => [code, char]));
const protect = (text) => text.replace(/\\([{}`*])/g, (match, char) => ESCAPES[char]);
const restore = (text) => text.replace(/[\u0001-\u0004]/g, (code) => UNESCAPES[code]);
const CODE_SLOT = '\u0005';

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

  const startsBlock = (line) => FENCE.test(line) || /^\s*(\||[-•]\s|#{1,3}\s)/.test(line);

  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(FENCE);
    if (fence) {
      const close = fence[1][0];
      const code = [];
      i += 1;
      while (i < lines.length && !new RegExp(`^\\s*\\${close}{${fence[1].length},}\\s*$`).test(lines[i])) {
        code.push(lines[i++]);
      }
      i += 1; // the closing fence (a missing one closes at the end of the card)
      html.push(renderCodeBlock(code, fence[2], highlights));
    } else if (!line.trim()) {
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
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) {
        para.push(inline(lines[i++], highlights));
      }
      html.push(`<p>${para.join('<br>')}</p>`);
    }
  }
  return html.join('');
}

// A code block: monospace, spaces kept, colour highlights applied, nothing else.
function renderCodeBlock(lines, language, highlights) {
  const body = lines.map((line) => codeText(line, highlights)).join('\n');
  const label = language ? `<span class="code-lang">${escapeHtml(language)}</span>` : '';
  return `<div class="code-block">${label}<pre><code>${body}</code></pre></div>`;
}

function codeText(text, highlights) {
  return restore(applyHighlights(escapeHtml(protect(text)), highlights));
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

function applyHighlights(html, highlights) {
  return html.replace(/\{([a-z0-9]+):([^{}]+)\}/gi, (match, key, inner) => {
    const hl = highlights[key];
    if (!hl) return match;
    const color = COLOR_PATTERN.test(hl.color ?? '') ? hl.color : 'currentColor';
    const label = escapeHtml(localized(hl.label));
    return `<span class="hl" style="--hl:${color}" title="${label}">${inner}</span>`;
  });
}

// One line of ordinary text. Code spans are set aside first, so that bold and italic
// never touch them, then put back; bold may still wrap around a code span.
function inline(text, highlights) {
  const codes = [];
  let out = protect(text).replace(/`([^`]+)`/g, (match, code) => {
    codes.push(`<code>${applyHighlights(escapeHtml(code), highlights)}</code>`);
    return `${CODE_SLOT}${codes.length - 1}${CODE_SLOT}`;
  });
  out = applyHighlights(escapeHtml(out), highlights);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  out = out.replace(new RegExp(`${CODE_SLOT}(\\d+)${CODE_SLOT}`, 'g'), (match, n) => codes[Number(n)]);
  return restore(out);
}

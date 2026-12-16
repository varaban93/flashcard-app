// Screens and navigation. Routes live in the URL hash so the back button works:
//   #/                                       course list and labels in use
//   #/course/<id>                            chapters of one course
//   #/course/<id>/chapter/<ch>               what to study in a chapter (and its sections)
//   #/course/<id>/chapter/<ch>/section/<s>   what to study in a section
//   #/course/<id>/all                        what to study in the whole course
//   #/course/<id>/label/<label>              what to study among a label's cards, in one course
//   #/label/<label>                          the same, across all courses
//   <any of the five above>/study/<kind>     study: kind is theory, example, question or all
//   #/labels                                 the label library
//   #/settings                               settings and data backup

import { t, setLang, getLang, localized, LANGUAGES } from './i18n.js';
import * as store from './store.js';
import {
  loadCourses, validateCourse, findChapter, findSection, chapterSections, chapterEntries,
  sectionEntries, allCards, isAccepted,
} from './courses.js';
import { renderMarkup, escapeHtml } from './markup.js';
import { attachSwipe } from './swipe.js';

export const APP_VERSION = '0.9.0';

const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

const app = document.getElementById('app');
const notesDialog = document.getElementById('notes-dialog');
const notesText = document.getElementById('notes-text');
const labelsDialog = document.getElementById('labels-dialog');
const fileInput = document.getElementById('file-input');

let courses = [];
let loadErrors = [];
let session = null; // the cards being studied, see openStudy()
let editingLabelId = null; // label open in the label manager's form
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

// Start-up

init();

async function init() {
  setLang(store.getSettings().lang);
  applyTheme();
  darkQuery.addEventListener('change', applyTheme);
  store.setUpLabels(defaultLabels());
  await refreshCourses();
  window.addEventListener('hashchange', () => route());
  document.addEventListener('keydown', onKey);
  notesText.addEventListener('input', () => {
    if (notesDialog.dataset.key) store.setNote(notesDialog.dataset.key, notesText.value);
  });
  notesDialog.addEventListener('close', () => route({ keepScroll: true }));
  labelsDialog.addEventListener('close', () => route({ keepScroll: true }));
  labelsDialog.querySelector('#labels-manage').addEventListener('click', () => labelsDialog.close());
  route();
  registerServiceWorker();
}

function defaultLabels() {
  const names = t('defaultLabels');
  return [
    { id: 'hard', name: names.hard, icon: '🧠', color: '#c2410c' },
    { id: 'important', name: names.important, icon: '⭐', color: '#ca8a04' },
    { id: 'flag', name: names.flag, icon: '🚩', color: '#dc2626' },
    { id: 'delete', name: names.delete, icon: '❌', color: '#475569' },
  ];
}

// Light or dark: the Settings choice, or the device's when it is Automatic.
function applyTheme() {
  const choice = store.getSettings().theme;
  const theme = choice === 'light' || choice === 'dark' ? choice : (darkQuery.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0f172a' : '#f4f5f7');
}

async function refreshCourses() {
  ({ courses, errors: loadErrors } = await loadCourses());
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker', err));
  }
}

// Routing

const KINDS = ['theory', 'example', 'question', 'all'];
const NOTES_ICON = '✏️';

function route({ keepScroll = false } = {}) {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (!keepScroll) window.scrollTo(0, 0);
  if (!parts.length) return renderHome();
  if (parts[0] === 'settings') return renderSettings();
  if (parts[0] === 'labels') return renderLabelManager();

  // ".../study/<kind>" at the end of a place means: study that kind of card there.
  const studying = parts.length > 2 && parts.at(-2) === 'study' && KINDS.includes(parts.at(-1));
  const scope = resolveScope(studying ? parts.slice(0, -2) : parts);
  if (!scope) return renderNotFound();
  if (studying) return openStudy(scope, parts.at(-1));
  session = null;
  if (scope.kind === 'course-home') return renderCourse(scope.course);
  return renderPicker(scope);
}

const enc = encodeURIComponent;
const courseHash = (course) => `#/course/${enc(course.id)}`;
const chapterHash = (course, chapter) => `${courseHash(course)}/chapter/${enc(chapter.id)}`;
const withCourse = (entries, course) => entries.map((entry) => ({ ...entry, course }));
const positionKey = (course, chapterId, sectionId) =>
  `${course.id}::${chapterId}${sectionId ? `/${sectionId}` : ''}`;

// A "scope" is a place whose cards can be studied: a chapter, a section, a whole course,
// or a label (in one course or in all of them).
function resolveScope(parts) {
  if (parts[0] === 'label' && parts[1] && parts.length === 2) {
    const label = store.getLabel(parts[1]);
    if (!label) return null;
    return {
      kind: 'label', label, crossCourse: true, shuffle: true,
      hash: `#/label/${enc(label.id)}`, backHash: '#/', title: `${label.icon} ${label.name}`,
      key: `label:${label.id}`, entries: () => labelledEntries(label.id, courses),
    };
  }
  if (parts[0] !== 'course' || !parts[1]) return null;
  const course = courses.find((c) => c.id === parts[1]);
  if (!course) return null;
  const base = courseHash(course);
  if (parts.length === 2) return { kind: 'course-home', course };

  if (parts[2] === 'all' && parts.length === 3) {
    return {
      kind: 'course', course, hash: `${base}/all`, backHash: base, title: localized(course.title),
      key: `course:${course.id}`, entries: () => withCourse(allCards(course), course),
    };
  }
  if (parts[2] === 'label' && parts[3] && parts.length === 4) {
    const label = store.getLabel(parts[3]);
    if (!label) return null;
    return {
      kind: 'label', label, course, shuffle: true,
      hash: `${base}/label/${enc(label.id)}`, backHash: base, title: `${label.icon} ${label.name}`,
      key: `label:${label.id}@${course.id}`, entries: () => labelledEntries(label.id, [course]),
    };
  }
  if (parts[2] === 'chapter' && parts[3]) {
    const chapter = findChapter(course, parts[3]);
    if (!chapter) return null;
    const chHash = chapterHash(course, chapter);
    if (parts.length === 4) {
      return {
        kind: 'chapter', course, chapter, positions: true,
        hash: chHash, backHash: base, title: localized(chapter.title),
        key: positionKey(course, chapter.id), entries: () => withCourse(chapterEntries(chapter), course),
        target: store.chapterTarget(course.id, chapter.id), labelHint: t('labelsChapterHint'),
      };
    }
    if (parts[4] === 'section' && parts[5] && parts.length === 6) {
      const section = findSection(chapter, parts[5]);
      if (!section) return null;
      return {
        kind: 'section', course, chapter, section, positions: true,
        hash: `${chHash}/section/${enc(section.id)}`, backHash: chHash, title: localized(section.title),
        key: positionKey(course, chapter.id, section.id),
        entries: () => withCourse(sectionEntries(chapter, section), course),
        target: store.sectionTarget(course.id, chapter.id, section.id), labelHint: t('labelsSectionHint'),
      };
    }
  }
  return null;
}

function header(title, backHash, extra = '') {
  const back = backHash
    ? `<a class="icon-btn" href="${backHash}" aria-label="${t('back')}">←</a>`
    : '<span class="icon-btn placeholder"></span>';
  return `<header class="topbar">${back}<h1>${escapeHtml(title)}</h1>${extra || '<span class="icon-btn placeholder"></span>'}</header>`;
}

// Labels: what has them, and how they look

function labelledEntries(labelId, courseList) {
  return courseList.flatMap((course) => allCards(course)
    .filter(({ card, chapter, section }) =>
      store.cardLabels(course.id, chapter.id, section?.id, card.id).all.includes(labelId))
    .map((entry) => ({ ...entry, course })));
}

function safeColor(color) {
  return COLOR_PATTERN.test(color ?? '') ? color : '#64748b';
}

// A label as a small coloured pill. `count` and `href` are optional.
function chip(label, { count, href, inherited = false, big = false } = {}) {
  const tag = href ? 'a' : 'span';
  const classes = ['chip', inherited ? 'inherited' : '', big ? 'big' : ''].join(' ');
  const countText = count == null ? '' : ` <span class="chip-count">${count}</span>`;
  const title = inherited ? ` title="${escapeHtml(t('inheritedLabel'))}"` : '';
  return `<${tag} class="${classes}" style="--chip:${safeColor(label.color)}"${href ? ` href="${href}"` : ''}${title}>` +
    `<span class="chip-icon">${escapeHtml(label.icon)}</span>${escapeHtml(label.name)}${countText}</${tag}>`;
}

function labelChips(ids, options = {}) {
  return ids.map((id) => store.getLabel(id)).filter(Boolean).map((label) => chip(label, options)).join('');
}

// Course list

function renderHome() {
  session = null;
  const list = courses.map((course) => {
    const cards = allCards(course);
    const badge = course.source === 'imported' ? `<span class="badge">${t('imported')}</span>` : '';
    return `
      <a class="tile" href="${courseHash(course)}">
        <span class="tile-title">${escapeHtml(localized(course.title))} ${badge}</span>
        <span class="tile-meta">${t('cards', cards.length)}${course.source === 'imported' ? ` · ${importedWhen(course)}` : ''}</span>
        ${course.description ? `<span class="tile-desc">${escapeHtml(localized(course.description))}</span>` : ''}
      </a>`;
  }).join('');

  const used = store.getLabels()
    .map((label) => ({ label, count: labelledEntries(label.id, courses).length }))
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => chip(label, { count, href: `#/label/${enc(label.id)}`, big: true }))
    .join('');

  app.innerHTML = `
    ${header(t('appTitle'), null, `<a class="icon-btn" href="#/settings" aria-label="${t('settings')}">⚙</a>`)}
    <section class="page">
      ${errorBox()}
      <h2 class="section-title">${t('labels')} · ${t('allCourses')}</h2>
      <div class="chip-list">${used || `<p class="muted small">${t('noLabelsUsed')}</p>`}</div>
      <p class="small"><a class="link" href="#/labels">${t('manageLabels')}</a></p>
      <h2 class="section-title">${t('courses')}</h2>
      <div class="tiles">${list || `<p class="muted">${t('noCourses')}</p>`}</div>
      <button class="btn secondary wide" id="import-course">${t('importCourse')}</button>
      <p class="muted small center">v${APP_VERSION}</p>
    </section>`;
  app.querySelector('#import-course').addEventListener('click', () => pickFile(importCourseFile));
}

// "imported 15 Dec, 19:35": when an imported course was last read from its file.
function importedWhen(course) {
  const date = course.importedAt ? new Date(course.importedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return t('importedUnknown');
  const when = date.toLocaleString(getLang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return t('importedOn', when);
}

function errorBox() {
  if (!loadErrors.length) return '';
  const items = loadErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join('');
  return `<div class="notice error"><p>${t('loadErrors')}</p><ul>${items}</ul></div>`;
}

// One course

function renderCourse(course) {
  const chapters = course.chapters.map((chapter) => {
    const total = chapterEntries(chapter).length;
    const sections = chapterSections(chapter).length;
    const meta = sections ? `${t('sectionCount', sections)} · ${t('cards', total)}` : t('cards', total);
    const ids = store.getAssigned(store.chapterTarget(course.id, chapter.id));
    return `
      <div class="tile tile-row">
        <a class="tile-main" href="${chapterHash(course, chapter)}">
          <span class="tile-title">${escapeHtml(localized(chapter.title))}</span>
          <span class="tile-meta">${meta}</span>
          ${chapter.description ? `<span class="tile-desc">${escapeHtml(localized(chapter.description))}</span>` : ''}
          ${ids.length ? `<span class="chip-list small-chips">${labelChips(ids)}</span>` : ''}
        </a>
        <button class="icon-btn tag-btn" data-chapter="${escapeHtml(chapter.id)}"
                aria-label="${t('labelChapter')}" title="${t('labelChapter')}">🏷</button>
      </div>`;
  }).join('');

  const legend = Object.entries(course.highlights ?? {}).map(([key, hl]) =>
    renderMarkup(`{${key}:${localized(hl.label)}}`, course.highlights)).join('');

  const used = store.getLabels()
    .map((label) => ({ label, count: labelledEntries(label.id, [course]).length }))
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => chip(label, { count, big: true, href: `${courseHash(course)}/label/${enc(label.id)}` }))
    .join('');

  app.innerHTML = `
    ${header(localized(course.title), '#/')}
    <section class="page">
      ${course.description ? `<p class="muted">${escapeHtml(localized(course.description))}</p>` : ''}
      ${legend ? `<div class="legend" aria-label="${t('legend')}">${legend}</div>` : ''}
      <h2 class="section-title">${t('labels')}</h2>
      <div class="chip-list">${used || `<p class="muted small">${t('noLabelsUsed')}</p>`}</div>
      <div class="actions">
        <a class="btn secondary" href="${courseHash(course)}/all">${t('studyAll')}</a>
      </div>
      <h2 class="section-title">${escapeHtml(localized(course.chapterLabel) || t('chapters'))}</h2>
      <div class="tiles">${chapters}</div>
    </section>`;

  app.querySelectorAll('[data-chapter]').forEach((btn) => btn.addEventListener('click', () => {
    const chapter = findChapter(course, btn.dataset.chapter);
    openLabelsSheet({
      target: store.chapterTarget(course.id, chapter.id),
      title: localized(chapter.title),
      hint: t('labelsChapterHint'),
    });
  }));
}

// What to study: theory, examples or questions, for any scope.
// A chapter with sections also lists its sections below.

function renderPicker(scope) {
  const entries = scope.entries();
  const count = (kind) => (kind === 'all' ? entries.length : entries.filter((e) => e.card.type === kind).length);

  const tile = (kind) => {
    const n = count(kind);
    let meta = t('cards', n);
    if (kind === 'question') {
      const score = store.getScore(`${scope.key}|question`);
      if (score) meta += ` · ${t('lastScore', score.correct, score.total)}`;
    } else if (scope.positions) {
      const pos = store.getPosition(`${scope.key}|${kind}`);
      if (pos > 0 && pos < n) meta = t('continueAt', pos + 1, n);
    }
    const body = `
      <img class="kind-img" src="img/kind-${kind}.svg" alt="" width="60" height="60">
      <span class="kind-text">
        <span class="tile-title">${t('typeName')[kind]}</span>
        <span class="tile-meta">${t('typeHint')[kind]} · ${meta}</span>
      </span>`;
    return n
      ? `<a class="tile kind-tile kind-${kind}" href="${scope.hash}/study/${kind}">${body}</a>`
      : `<div class="tile kind-tile kind-${kind} empty" aria-disabled="true">${body}</div>`;
  };

  let sections = '';
  if (scope.kind === 'chapter' && chapterSections(scope.chapter).length) {
    const { course, chapter } = scope;
    sections = `
      <h2 class="section-title">${escapeHtml(localized(course.sectionLabel) || t('sections'))}</h2>
      <div class="tiles">${chapterSections(chapter).map((section) => {
        const sids = store.getAssigned(store.sectionTarget(course.id, chapter.id, section.id));
        return `
          <div class="tile tile-row">
            <a class="tile-main" href="${chapterHash(course, chapter)}/section/${enc(section.id)}">
              <span class="tile-title">${escapeHtml(localized(section.title))}</span>
              <span class="tile-meta">${t('cards', section.cards.length)}</span>
              ${section.description ? `<span class="tile-desc">${escapeHtml(localized(section.description))}</span>` : ''}
              ${sids.length ? `<span class="chip-list small-chips">${labelChips(sids)}</span>` : ''}
            </a>
            <button class="icon-btn tag-btn" data-section="${escapeHtml(section.id)}"
                    aria-label="${t('labelSection')}" title="${t('labelSection')}">🏷</button>
          </div>`;
      }).join('')}</div>`;
  }

  const description = (scope.section ?? (scope.kind === 'chapter' ? scope.chapter : null))?.description;
  const ownLabels = scope.target ? store.getAssigned(scope.target) : [];
  const tagButton = scope.target
    ? `<button class="icon-btn" id="scope-tag" aria-label="${t('labels')}" title="${t('labels')}">🏷</button>` : '';

  app.innerHTML = `
    ${header(scope.title, scope.backHash, tagButton)}
    <section class="page">
      ${description ? `<p class="muted">${escapeHtml(localized(description))}</p>` : ''}
      ${ownLabels.length ? `<div class="chip-list">${labelChips(ownLabels)}</div>` : ''}
      <h2 class="section-title">${sections ? `${t('wholeChapter')} · ` : ''}${t('whatToStudy')}</h2>
      <div class="tiles">
        ${tile('theory')}${tile('example')}${tile('question')}
      </div>
      <div class="tiles all-tile">${tile('all')}</div>
      ${scope.kind === 'label' && entries.length ? `
        <div class="export-box">
          <button class="btn secondary wide" id="export-label">${t('exportCards', entries.length)}</button>
          <p class="muted small">${t('exportCardsHint')}</p>
        </div>` : ''}
      ${sections}
    </section>`;

  app.querySelector('#export-label')?.addEventListener('click', () => exportLabelCards(scope.label, entries));
  app.querySelector('#scope-tag')?.addEventListener('click', () => openLabelsSheet({
    target: scope.target, title: scope.title, hint: scope.labelHint,
    from: scope.section ? Object.fromEntries(
      store.getAssigned(store.chapterTarget(scope.course.id, scope.chapter.id)).map((id) => [id, 'chapter'])) : {},
  }));
  app.querySelectorAll('[data-section]').forEach((btn) => btn.addEventListener('click', () => {
    const section = findSection(scope.chapter, btn.dataset.section);
    openLabelsSheet({
      target: store.sectionTarget(scope.course.id, scope.chapter.id, section.id),
      title: localized(section.title),
      hint: t('labelsSectionHint'),
    });
  }));
}

// Studying

function openStudy(scope, kind) {
  const id = `${scope.hash}|${kind}`;
  if (session?.id === id) return renderStudy(); // back from a dialog: keep the place
  let entries = scope.entries();
  if (kind !== 'all') entries = entries.filter((entry) => entry.card.type === kind);
  if (scope.shuffle && store.getSettings().shuffleLabels) entries = shuffle(entries);
  const posKey = scope.positions && kind !== 'question' ? `${scope.key}|${kind}` : null;
  let index = posKey ? store.getPosition(posKey) : 0;
  if (index >= entries.length) index = 0;
  session = {
    id, scope, kind, entries, index, posKey,
    title: `${t('typeName')[kind]}: ${scope.title}`,
    backHash: scope.hash,
    scoreKey: `${scope.key}|question`,
    results: new Map(), // card key -> true (right) or false (wrong), for question cards
    isRetry: false,
    scoreSaved: false,
    revealed: false,
    typed: '',
  };
  renderStudy();
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function moveTo(index, direction = 1) {
  if (!session) return;
  session.index = Math.max(0, Math.min(index, session.entries.length));
  session.revealed = false;
  session.typed = '';
  if (session.posKey) store.setPosition(session.posKey, session.index);
  renderStudy(direction);
}

const next = () => session && session.index < session.entries.length && moveTo(session.index + 1, 1);
const previous = () => session && session.index > 0 && moveTo(session.index - 1, -1);

function currentEntry() {
  if (!session || session.index >= session.entries.length) return null;
  return session.entries[session.index];
}

const entryKey = ({ course, card }) => store.cardKey(course.id, card.id);

function scoreOf(entries, results) {
  const questions = entries.filter((e) => e.card.type === 'question');
  const answered = questions.filter((e) => results.has(entryKey(e)));
  const correct = answered.filter((e) => results.get(entryKey(e)) === true);
  return { questions, total: questions.length, answered: answered.length, correct: correct.length };
}

function renderStudy(direction = 0) {
  const { entries, index, title, backHash, scope } = session;

  if (!entries.length) {
    app.innerHTML = `${header(title, backHash)}<section class="page"><p class="muted">${t('noCardsOfType')}</p></section>`;
    return;
  }
  if (index >= entries.length) return renderDone();

  const entry = entries[index];
  const { course, chapter, section, card } = entry;
  const key = entryKey(entry);
  const labels = store.cardLabels(course.id, chapter.id, section?.id, card.id);
  const note = store.getNote(key);
  const hl = course.highlights ?? {};
  const isQuestion = card.type === 'question';
  const pct = Math.round((index / entries.length) * 100);

  // Translation of the card's text, when the toggle is on. Examples and theory show it under
  // the front; a revealed question shows, in order: your answer, the correct answer, the
  // translation, then the verdict.
  const hasTranslation = (c) => Boolean(c.translation && textOf(c.translation).trim());
  const showTranslation = store.getSettings().showTranslation && hasTranslation(card)
    && (!isQuestion || session.revealed);

  const translationBlock = showTranslation
    ? `<div class="translation"><span class="label">${t('translation')}</span>${renderMarkup(card.translation, hl)}</div>` : '';

  let body = `<div class="card-front">${renderMarkup(card.front, hl)}</div>`;
  if (!isQuestion) body += translationBlock;
  if (isQuestion && !session.revealed) {
    body += `
      <input class="answer-input ${card.match === 'exact' ? 'mono' : ''}" id="typed" type="text" autocomplete="off" autocapitalize="off"
             spellcheck="false" placeholder="${t('yourAnswerPlaceholder')}" value="${escapeHtml(session.typed)}">
      <button class="btn primary wide" id="reveal">${t('showAnswer')}</button>`;
  } else if (isQuestion) {
    const typed = session.typed.trim()
      ? `<div class="typed"><span class="label">${t('yourAnswer')}</span><p${card.match === 'exact' ? ' class="mono"' : ''}>${escapeHtml(session.typed)}</p></div>` : '';
    const result = session.results.get(key);
    const verdict = result === undefined
      ? `<div class="grade"><button class="btn right" id="grade-right">${t('gotRight')}</button>
           <button class="btn wrong" id="grade-wrong">${t('gotWrong')}</button></div>`
      : `<div class="verdict ${result ? 'is-right' : 'is-wrong'}">
           <span>${result ? t('verdictRight') : t('verdictWrong')}</span>
           <button class="link-btn" id="flip">${result ? t('countAsWrong') : t('countAsRight')}</button></div>`;
    body += `<div class="card-back">${typed}<span class="label">${t('correctAnswer')}</span>${renderMarkup(card.back, hl)}${translationBlock}${verdict}</div>`;
  } else if (card.back) {
    body += `<div class="card-back">${renderMarkup(card.back, hl)}</div>`;
  }
  if (note) {
    body += `<div class="note-preview"><span class="label">${t('yourNote')}</span><p>${escapeHtml(note).replaceAll('\n', '<br>')}</p></div>`;
  }

  const whereParts = [];
  if (scope.crossCourse) whereParts.push(localized(course.title));
  if (!['chapter', 'section'].includes(scope.kind)) whereParts.push(localized(chapter.title));
  if (section && scope.kind !== 'section') whereParts.push(localized(section.title));
  const where = whereParts.join(' · ');
  const chips = labelChips(labels.direct) + labelChips(labels.inherited, { inherited: true });
  const slide = direction > 0 ? 'enter-next' : direction < 0 ? 'enter-prev' : '';

  const score = scoreOf(entries, session.results);
  const settings = store.getSettings();
  const scoreLine = score.total && settings.showScore
    ? `<div class="score-line">${t('scoreLine', score.correct, score.answered, score.total)}</div>` : '';
  // Switches above the card: the running score (rounds with questions) and translations
  // (rounds with translated cards).
  const switches = [
    score.total ? `<label class="switch-row"><input type="checkbox" id="score-toggle"
      ${settings.showScore ? 'checked' : ''}> ${t('showScore')}</label>` : '',
    entries.some((e) => hasTranslation(e.card)) ? `<label class="switch-row"><input type="checkbox" id="translation-toggle"
      ${settings.showTranslation ? 'checked' : ''}> ${t('showTranslation')}</label>` : '',
  ].join('');

  // Two one-tap label buttons: left (🧠 by default) and right (🚩 by default).
  const quickBtn = (slot) => {
    const label = store.getLabel(store.getSettings()[QUICK_SETTING[slot]]);
    if (!label) return '';
    const on = labels.all.includes(label.id);
    return `<button class="btn toggle quick ${on ? 'on' : ''}" data-quick="${slot}" style="--chip:${safeColor(label.color)}"
      aria-pressed="${on}" aria-label="${escapeHtml(label.name)}" title="${escapeHtml(label.name)}">${escapeHtml(label.icon)}</button>`;
  };

  app.innerHTML = `
    ${header(title, backHash, `<span class="counter">${index + 1}/${entries.length}</span>`)}
    <div class="progress"><div style="width:${pct}%"></div></div>
    ${switches ? `<div class="switches">${switches}</div>` : ''}
    ${scoreLine}
    <section class="study">
      <article class="card ${card.type} ${slide}" id="card">
        <div class="card-top">
          <span class="type-badge">${t(card.type)}</span>
          ${where ? `<span class="chapter-name">${escapeHtml(where)}</span>` : ''}
        </div>
        ${chips ? `<div class="chip-list small-chips card-chips">${chips}</div>` : ''}
        ${body}
      </article>
      <nav class="study-bar">
        <button class="icon-btn big" id="prev" aria-label="${t('previous')}" ${index === 0 ? 'disabled' : ''}>‹</button>
        ${quickBtn('left')}
        <button class="btn toggle ${labels.all.length ? 'on-labels' : ''}" id="labels" aria-label="${t('labels')}">🏷<span class="btn-text"> ${t('labels')}</span>${labels.all.length ? `<span class="btn-count">${labels.all.length}</span>` : ''}</button>
        <button class="btn toggle ${note ? 'on-note' : ''}" id="notes" aria-label="${t('notes')}"><span class="bar-icon">${NOTES_ICON}</span><span class="btn-text"> ${t('notes')}</span></button>
        ${quickBtn('right')}
        <button class="icon-btn big" id="next" aria-label="${t('next')}">›</button>
      </nav>
      <p class="muted small center hide-touch">${t('keyboardHint')}</p>
    </section>`;

  const cardEl = app.querySelector('#card');
  const forward = store.getSettings().swipeForward;
  attachSwipe(cardEl, (dir) => (dir === forward ? next() : previous()));
  app.querySelector('#prev').addEventListener('click', previous);
  app.querySelector('#next').addEventListener('click', next);
  app.querySelectorAll('[data-quick]').forEach((btn) => btn.addEventListener('click', () => toggleQuickLabel(btn.dataset.quick)));
  app.querySelector('#labels').addEventListener('click', openCardLabels);
  app.querySelector('#notes').addEventListener('click', openNotes);
  app.querySelector('#reveal')?.addEventListener('click', reveal);
  app.querySelector('#score-toggle')?.addEventListener('change', (event) => {
    store.setSetting('showScore', event.target.checked);
    renderStudy();
  });
  app.querySelector('#translation-toggle')?.addEventListener('change', (event) => {
    store.setSetting('showTranslation', event.target.checked);
    renderStudy();
  });
  app.querySelector('#grade-right')?.addEventListener('click', () => grade(true));
  app.querySelector('#grade-wrong')?.addEventListener('click', () => grade(false));
  app.querySelector('#flip')?.addEventListener('click', () => grade(!session.results.get(key)));
  const typed = app.querySelector('#typed');
  if (typed) {
    typed.addEventListener('input', () => { session.typed = typed.value; });
    typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reveal(); } });
  }
}

// Showing the answer. If the card lists accepted answers and something was typed, the app
// marks it right or wrong; otherwise the person says whether they got it.
function reveal() {
  const entry = currentEntry();
  if (!entry || entry.card.type !== 'question' || session.revealed) return;
  session.revealed = true;
  const { accept } = entry.card;
  if (session.typed.trim() && Array.isArray(accept) && accept.length) {
    session.results.set(entryKey(entry), isAccepted(session.typed, accept, entry.card.match));
  }
  renderStudy();
}

function grade(right) {
  const entry = currentEntry();
  if (!entry || entry.card.type !== 'question' || !session.revealed) return;
  session.results.set(entryKey(entry), right);
  renderStudy();
}

// A quick button toggles one label on the card. If the card only has it through its
// chapter or section, it opens the label sheet instead, where that is explained.
const QUICK_SETTING = { left: 'quickLabel', right: 'quickLabelRight' };

function toggleQuickLabel(slot = 'left') {
  const entry = currentEntry();
  const quick = store.getLabel(store.getSettings()[QUICK_SETTING[slot]]);
  if (!entry || !quick) return;
  const { course, chapter, section, card } = entry;
  const labels = store.cardLabels(course.id, chapter.id, section?.id, card.id);
  if (labels.inherited.includes(quick.id)) return openCardLabels();
  store.toggleLabel(store.cardTarget(course.id, card.id), quick.id);
  renderStudy();
}

function openCardLabels() {
  const entry = currentEntry();
  if (!entry) return;
  const { course, chapter, section, card } = entry;
  openLabelsSheet({
    target: store.cardTarget(course.id, card.id),
    title: stripMarkup(textOf(card.front)).slice(0, 40),
    hint: t('labelsHint'),
    from: store.cardLabels(course.id, chapter.id, section?.id, card.id).from,
  });
}

function openNotes() {
  const entry = currentEntry();
  if (!entry) return;
  const key = entryKey(entry);
  notesDialog.dataset.key = key;
  notesDialog.querySelector('#notes-title').textContent = t('notesFor', stripMarkup(textOf(entry.card.front)).slice(0, 40));
  notesDialog.querySelector('#notes-hint').textContent = t('notesHint');
  notesText.value = store.getNote(key);
  notesDialog.showModal();
  notesText.focus();
}

function textOf(value) {
  const v = localized(Array.isArray(value) ? value.join(' ') : value);
  return Array.isArray(v) ? v.join(' ') : String(v);
}

function stripMarkup(text) {
  return String(text).replace(/\{[a-z0-9]+:([^{}]+)\}/gi, '$1').replace(/[*`#|]/g, '').trim();
}

function renderDone() {
  const { entries, title, backHash, scope, kind } = session;
  const score = scoreOf(entries, session.results);
  const missed = score.questions.filter((e) => session.results.get(entryKey(e)) !== true);
  if (kind === 'question' && !session.isRetry && !session.scoreSaved && score.total) {
    store.setScore(session.scoreKey, score.correct, score.total);
    session.scoreSaved = true;
  }

  const quick = store.getLabel(store.getSettings().quickLabel);
  const scoreBlock = score.total
    ? `<p class="final-score">${t('finalScore', score.correct, score.total)}</p>` : '';
  app.innerHTML = `
    ${header(title, backHash)}
    <div class="progress"><div style="width:100%"></div></div>
    <section class="page center done">
      <h2>${t('doneTitle')}</h2>
      ${scoreBlock}
      <p class="muted">${t('doneBody', entries.length)}</p>
      <div class="actions column">
        ${score.total && missed.length ? `<button class="btn primary" id="retry">${t('retryMissed', missed.length)}</button>` : ''}
        ${score.total && missed.length && quick ? `<button class="btn secondary" id="add-missed">${t('addMissed', escapeHtml(quick.icon), escapeHtml(quick.name), missed.length)}</button>` : ''}
        <button class="btn ${score.total && missed.length ? 'secondary' : 'primary'}" id="again">${t('startOver')}</button>
        <a class="btn secondary" href="${backHash}">${t('backToCourse')}</a>
      </div>
    </section>`;

  app.querySelector('#again').addEventListener('click', () => {
    if (session.posKey) store.setPosition(session.posKey, 0);
    session = null; // a fresh round, rebuilt from the course and the current labels
    openStudy(scope, kind);
  });
  app.querySelector('#retry')?.addEventListener('click', () => {
    Object.assign(session, {
      entries: missed, index: 0, results: new Map(), isRetry: true, posKey: null, revealed: false, typed: '',
    });
    renderStudy();
  });
  app.querySelector('#add-missed')?.addEventListener('click', (event) => {
    missed.forEach(({ course, card }) => store.assignLabel(store.cardTarget(course.id, card.id), quick.id));
    event.target.disabled = true;
    event.target.textContent = t('addedMissed', missed.length);
  });
}

function onKey(event) {
  if (!session || notesDialog.open || labelsDialog.open) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
  if (event.key === 'ArrowRight') next();
  else if (event.key === 'ArrowLeft') previous();
  else if (event.key === ' ' || event.key === 'Enter') {
    if (app.querySelector('#reveal')) { event.preventDefault(); reveal(); }
  } else if (event.key === '1') grade(true);
  else if (event.key === '2') grade(false);
  else if (event.key === 'q') toggleQuickLabel('left');
  else if (event.key === 'f') toggleQuickLabel('right');
  else if (event.key === 'l') { event.preventDefault(); openCardLabels(); }
  else if (event.key === 'n') { event.preventDefault(); openNotes(); }
}

// The label sheet: toggles labels on one card or one chapter

function openLabelsSheet({ target, title, hint, from = {} }) {
  labelsDialog.querySelector('#labels-title').textContent = t('labelsFor', title);
  labelsDialog.querySelector('#labels-hint').textContent = hint;
  labelsDialog.querySelector('#labels-manage').textContent = t('manageLabels');
  const list = labelsDialog.querySelector('#labels-list');

  const draw = () => {
    const assigned = store.getAssigned(target);
    list.innerHTML = store.getLabels().map((label) => {
      const source = from[label.id];
      const on = Boolean(source) || assigned.includes(label.id);
      return `<button type="button" class="chip toggle-chip ${on ? 'on' : ''}" data-label="${escapeHtml(label.id)}"
        style="--chip:${safeColor(label.color)}" aria-pressed="${on}" ${source ? 'disabled' : ''}>
        <span class="chip-icon">${escapeHtml(label.icon)}</span>${escapeHtml(label.name)}
        ${source ? `<span class="chip-note">${t(source === 'section' ? 'fromSection' : 'fromChapter')}</span>` : ''}</button>`;
    }).join('');
    list.querySelectorAll('[data-label]').forEach((btn) => btn.addEventListener('click', () => {
      store.toggleLabel(target, btn.dataset.label);
      draw();
    }));
  };
  draw();
  labelsDialog.showModal();
}

// The label library

function renderLabelManager() {
  session = null;
  const labels = store.getLabels();
  const editing = labels.find((l) => l.id === editingLabelId);
  const form = editing ?? { name: '', icon: '🏷', color: '#2563eb' };

  const rows = labels.map((label) => `
    <li>
      <button class="row-btn" data-edit="${escapeHtml(label.id)}">${chip(label)}</button>
      <span class="muted small">${t('labelInUse', labelledEntries(label.id, courses).length)}</span>
    </li>`).join('');

  app.innerHTML = `
    ${header(t('labels'), '#/')}
    <section class="page form">
      <h2 class="section-title">${editing ? t('editLabel') : t('newLabel')}</h2>
      <form id="label-form" class="label-form">
        <label class="icon-field">${t('labelIcon')}
          <input name="icon" value="${escapeHtml(form.icon)}" maxlength="8" required></label>
        <label class="name-field">${t('labelName')}
          <input name="name" value="${escapeHtml(form.name)}" maxlength="40" required></label>
        <label class="color-field">${t('labelColor')}
          <input name="color" type="color" value="${safeColor(form.color)}"></label>
        <div class="actions">
          <button class="btn primary" type="submit">${t('save')}</button>
          ${editing ? `<button class="btn secondary" type="button" id="cancel-edit">${t('cancel')}</button>
                       <button class="btn danger" type="button" id="delete-label">${t('delete')}</button>` : ''}
        </div>
      </form>
      <h2 class="section-title">${t('labels')}</h2>
      <ul class="plain-list label-rows">${rows}</ul>
    </section>`;

  app.querySelector('#label-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const name = String(data.get('name')).trim();
    const icon = String(data.get('icon')).trim();
    if (!name || !icon) return;
    store.saveLabel({ id: editing?.id, name, icon, color: safeColor(String(data.get('color'))) });
    editingLabelId = null;
    renderLabelManager();
  });
  app.querySelector('#cancel-edit')?.addEventListener('click', () => {
    editingLabelId = null;
    renderLabelManager();
  });
  app.querySelector('#delete-label')?.addEventListener('click', () => {
    if (!confirm(t('deleteLabelConfirm', editing.name))) return;
    store.deleteLabel(editing.id);
    editingLabelId = null;
    renderLabelManager();
  });
  app.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    editingLabelId = btn.dataset.edit;
    renderLabelManager();
    window.scrollTo(0, 0);
  }));
}

// Settings

function renderSettings() {
  session = null;
  const settings = store.getSettings();
  const flagLabel = store.getLabel('flag');
  const flagged = flagLabel ? { label: flagLabel, entries: labelledEntries('flag', courses) } : null;
  const langOptions = Object.entries(LANGUAGES)
    .map(([code, name]) => `<option value="${code}" ${code === settings.lang ? 'selected' : ''}>${name}</option>`).join('');
  const quickOptions = (current) => [`<option value="">${t('none')}</option>`].concat(store.getLabels().map((label) =>
    `<option value="${escapeHtml(label.id)}" ${label.id === current ? 'selected' : ''}>${escapeHtml(label.icon)} ${escapeHtml(label.name)}</option>`)).join('');
  const imported = store.getImportedCourses().map((course) => `
    <li><span>${escapeHtml(localized(course.title))} <span class="muted small">(${escapeHtml(course.id)}) · ${importedWhen(course)}</span></span>
      <button class="btn small secondary" data-remove="${escapeHtml(course.id)}">${t('remove')}</button></li>`).join('');

  app.innerHTML = `
    ${header(t('settings'), '#/')}
    <section class="page form">
      <label>${t('language')}<select id="lang">${langOptions}</select></label>
      <label>${t('theme')}
        <select id="theme">
          ${['auto', 'light', 'dark'].map((value) => `<option value="${value}" ${settings.theme === value ? 'selected' : ''}>${
            t(`theme${value[0].toUpperCase()}${value.slice(1)}`)}</option>`).join('')}
        </select>
      </label>
      <label>${t('swipeForward')}
        <select id="swipe">
          <option value="right" ${settings.swipeForward === 'right' ? 'selected' : ''}>${t('swipeRight')} →</option>
          <option value="left" ${settings.swipeForward === 'left' ? 'selected' : ''}>← ${t('swipeLeft')}</option>
        </select>
      </label>
      <label>${t('quickLabel')}<select id="quick">${quickOptions(settings.quickLabel)}</select></label>
      <label>${t('quickLabelRight')}<select id="quick-right">${quickOptions(settings.quickLabelRight)}</select></label>
      <label class="check"><input type="checkbox" id="shuffle" ${settings.shuffleLabels ? 'checked' : ''}> ${t('shuffleLabels')}</label>
      <p class="small"><a class="link" href="#/labels">${t('manageLabels')}</a></p>

      <h2 class="section-title">${t('importedCourses')}</h2>
      ${imported ? `<ul class="plain-list">${imported}</ul>` : `<p class="muted">${t('noImported')}</p>`}

      ${flagged ? `
        <h2 class="section-title">${escapeHtml(flagged.label.icon)} ${escapeHtml(flagged.label.name)}</h2>
        <div class="export-box">
          <button class="btn secondary wide" id="export-flagged" ${flagged.entries.length ? '' : 'disabled'}>${t('exportCards', flagged.entries.length)}</button>
          <p class="muted small">${t('exportCardsHint')}</p>
        </div>` : ''}

      <h2 class="section-title">${t('myData')}</h2>
      <p class="muted small">${t('myDataHint')}</p>
      <div class="actions">
        <button class="btn secondary" id="export">${t('exportData')}</button>
        <button class="btn secondary" id="import">${t('importData')}</button>
      </div>
      <p class="muted small center">v${APP_VERSION}</p>
    </section>`;

  app.querySelector('#lang').addEventListener('change', (e) => {
    store.setSetting('lang', e.target.value);
    setLang(e.target.value);
    renderSettings();
  });
  app.querySelector('#theme').addEventListener('change', (e) => {
    store.setSetting('theme', e.target.value);
    applyTheme();
  });
  app.querySelector('#swipe').addEventListener('change', (e) => store.setSetting('swipeForward', e.target.value));
  app.querySelector('#quick').addEventListener('change', (e) => store.setSetting('quickLabel', e.target.value));
  app.querySelector('#quick-right').addEventListener('change', (e) => store.setSetting('quickLabelRight', e.target.value));
  app.querySelector('#shuffle').addEventListener('change', (e) => store.setSetting('shuffleLabels', e.target.checked));
  app.querySelector('#export').addEventListener('click', exportData);
  app.querySelector('#export-flagged')?.addEventListener('click', () => exportLabelCards(flagged.label, flagged.entries));
  app.querySelector('#import').addEventListener('click', () => pickFile(importDataFile));
  app.querySelectorAll('[data-remove]').forEach((btn) => btn.addEventListener('click', async () => {
    const course = store.getImportedCourses().find((c) => c.id === btn.dataset.remove);
    if (course && confirm(t('removeConfirm', localized(course.title)))) {
      store.removeImportedCourse(course.id);
      await refreshCourses();
      renderSettings();
    }
  }));
}

function renderNotFound() {
  session = null;
  app.innerHTML = `${header(t('notFound'), '#/')}<section class="page"><p>${t('notFound')}</p></section>`;
}

// Files

function pickFile(handler) {
  fileInput.value = '';
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      handler(JSON.parse(await file.text()));
    } catch (err) {
      alert(`${file.name}: ${err.message}`);
    }
  };
  fileInput.click();
}

async function importCourseFile(course) {
  const problems = validateCourse(course);
  if (problems.length) {
    alert(`${t('importErrors')}\n\n- ${problems.join('\n- ')}`);
    return;
  }
  const existing = courses.find((c) => c.id === course.id);
  if (existing && !confirm(t('importReplaceConfirm', localized(existing.title)))) return;
  store.saveImportedCourse(course);
  await refreshCourses();
  alert(t('importOk', localized(course.title)));
  renderHome();
}

const today = () => new Date().toISOString().slice(0, 10);

function downloadFile(text, name, type) {
  const blob = new Blob([text], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function exportData() {
  downloadFile(JSON.stringify(store.exportAll(), null, 2), `flashcards-data-${today()}.json`, 'application/json');
}

// One Markdown file with every card that has a label: where it is, its text exactly as in
// the course file, its labels and the person's note. Made to correct the course files from.
function exportLabelCards(label, entries) {
  const fileSlug = label.id.replace(/[^a-z0-9-]/gi, '') || 'label';
  downloadFile(cardsToMarkdown(label, entries), `flashcards-${fileSlug}-${today()}.md`, 'text/markdown');
}

function rawText(value) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.join('\n');
  if (typeof value === 'object') {
    return Object.entries(value).map(([lang, v]) => `[${lang}]\n${rawText(v)}`).join('\n\n');
  }
  return String(value);
}

function fenced(text) {
  const fence = text.includes('```') ? '~~~~' : '```';
  return `${fence}text\n${text}\n${fence}`;
}

function cardsToMarkdown(label, entries) {
  const lines = [
    `# ${label.icon} ${label.name}`,
    '',
    t('mdIntro', today(), APP_VERSION, entries.length),
    '',
  ];
  let lastCourse = null;
  let lastPlace = null;
  for (const entry of entries) {
    const { course, chapter, section, card } = entry;
    if (course !== lastCourse) {
      lines.push(`## ${localized(course.title)} (\`${course.id}\`)`, '');
      lastCourse = course;
      lastPlace = null;
    }
    const place = section ? `${chapter.id}/${section.id}` : chapter.id;
    if (place !== lastPlace) {
      const title = section ? `${localized(chapter.title)}, ${localized(section.title)}` : localized(chapter.title);
      lines.push(`### ${title} (\`${place}\`)`, '');
      lastPlace = place;
    }
    const labels = store.cardLabels(course.id, chapter.id, section?.id, card.id).all
      .map((id) => store.getLabel(id)).filter(Boolean).map((l) => `${l.icon} ${l.name}`);
    const note = store.getNote(entryKey(entry)).trim();
    lines.push(`#### ${t(card.type)}: \`${card.id}\``, '');
    lines.push(`- **${t('mdLabels')}:** ${labels.join(', ')}`);
    if (card.accept?.length) lines.push(`- **${t('mdAccept')}:** ${card.accept.map((a) => `\`${a}\``).join(', ')}`);
    lines.push(`- **${t('yourNote')}:** ${note ? note.replace(/\n+/g, ' / ') : `*${t('mdNoNote')}*`}`, '');
    lines.push(`${t('mdFront')}:`, '', fenced(rawText(card.front)), '');
    if (card.back != null) lines.push(`${t('mdBack')}:`, '', fenced(rawText(card.back)), '');
    if (card.translation != null) lines.push(`${t('mdTranslation')}:`, '', fenced(rawText(card.translation)), '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

async function importDataFile(data) {
  if (data?.app !== 'flashcards') {
    alert(t('dataImportBad'));
    return;
  }
  if (!confirm(t('importDataConfirm'))) return;
  store.importAll(data);
  setLang(store.getSettings().lang);
  applyTheme();
  store.setUpLabels(defaultLabels());
  await refreshCourses();
  alert(t('dataImportOk'));
  renderSettings();
}

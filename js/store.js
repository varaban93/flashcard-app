// Everything the person creates (notes, labels, positions, settings, imported courses)
// is kept in the browser's localStorage, separate from the course files.
// Card and chapter data are keyed by course, chapter and card ids, so ids must never change.

const USER_KEY = 'flashcards.user.v1';
const IMPORTED_KEY = 'flashcards.imported.v1';
const EXPORT_SCHEMA = 2;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Could not save to localStorage', err);
  }
}

function emptyUser() {
  // labels: the library, in display order, or null before it is first created.
  // assign: target key -> list of label ids (see cardTarget and chapterTarget).
  // scores: last question-round result per place studied, { correct, total, at }.
  return { notes: {}, positions: {}, settings: {}, labels: null, assign: {}, scores: {} };
}

let user = { ...emptyUser(), ...read(USER_KEY, {}) };
let imported = read(IMPORTED_KEY, {});

const saveUser = () => write(USER_KEY, user);
const saveImported = () => write(IMPORTED_KEY, imported);

export const cardKey = (courseId, cardId) => `${courseId}::${cardId}`;
export const cardTarget = (courseId, cardId) => `card:${courseId}::${cardId}`;
export const chapterTarget = (courseId, chapterId) => `chapter:${courseId}::${chapterId}`;
export const sectionTarget = (courseId, chapterId, sectionId) =>
  `section:${courseId}::${chapterId}/${sectionId}`;

// Settings

export function getSettings() {
  const browserLang = (navigator.language || 'en').slice(0, 2);
  return {
    lang: browserLang === 'es' ? 'es' : 'en',
    swipeForward: 'right',
    shuffleLabels: true,
    quickLabel: 'hard',
    quickLabelRight: 'flag',
    showTranslation: false,
    showScore: true,
    theme: 'auto',
    ...user.settings,
  };
}

export function setSetting(name, value) {
  user.settings = { ...user.settings, [name]: value };
  saveUser();
}

// Notes

export function getNote(key) {
  return user.notes[key] ?? '';
}

export function setNote(key, text) {
  if (text.trim()) user.notes[key] = text;
  else delete user.notes[key];
  saveUser();
}

// Label library

// Creates the starting library the first time, and turns the v0.1 "weak" marks into the
// first label. `defaults` comes from the app, in the interface language.
export function setUpLabels(defaults) {
  let changed = false;
  if (!Array.isArray(user.labels)) {
    user.labels = defaults.map((label) => ({ ...label }));
    changed = true;
  }
  // v0.7.0 retired "❓ To check" and added "❌ To delete": apply once to older libraries.
  if (!user.settings.labelsV070) {
    if (user.labels.some((l) => l.id === 'check')) deleteLabel('check');
    const del = defaults.find((l) => l.id === 'delete');
    if (del && !user.labels.some((l) => l.id === 'delete')) user.labels.push({ ...del });
    user.settings = { ...user.settings, labelsV070: true };
    changed = true;
  }
  // v0.5.0 added the 🚩 label: give it once to libraries created before, unless one exists.
  if (!user.settings.flagLabelAdded) {
    const flag = defaults.find((l) => l.id === 'flag');
    if (flag && !user.labels.some((l) => l.id === 'flag')) user.labels.push({ ...flag });
    user.settings = { ...user.settings, flagLabelAdded: true };
    changed = true;
  }
  if (user.weak && Object.keys(user.weak).length) {
    const target = user.labels.find((l) => l.id === 'hard') ?? user.labels[0];
    if (target) {
      for (const key of Object.keys(user.weak)) addLabel(`card:${key}`, target.id, false);
    }
  }
  if ('weak' in user) {
    delete user.weak;
    changed = true;
  }
  if (changed) saveUser();
}

export function getLabels() {
  return user.labels ?? [];
}

export function getLabel(id) {
  return getLabels().find((label) => label.id === id);
}

// Adds a label, or updates it when `label.id` already exists. Returns its id.
export function saveLabel(label) {
  const labels = getLabels();
  const existing = labels.find((l) => l.id === label.id);
  if (existing) {
    Object.assign(existing, { name: label.name, icon: label.icon, color: label.color });
  } else {
    const base = slug(label.name) || 'label';
    let id = base;
    for (let n = 2; labels.some((l) => l.id === id); n += 1) id = `${base}-${n}`;
    labels.push({ id, name: label.name, icon: label.icon, color: label.color });
    label = { ...label, id };
  }
  user.labels = labels;
  saveUser();
  return label.id;
}

export function deleteLabel(id) {
  user.labels = getLabels().filter((label) => label.id !== id);
  for (const [target, ids] of Object.entries(user.assign)) {
    const rest = ids.filter((labelId) => labelId !== id);
    if (rest.length) user.assign[target] = rest;
    else delete user.assign[target];
  }
  saveUser();
}

function slug(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}

// Labels on cards and chapters

export function getAssigned(target) {
  const known = new Set(getLabels().map((l) => l.id));
  return (user.assign[target] ?? []).filter((id) => known.has(id));
}

export function assignLabel(target, labelId) {
  addLabel(target, labelId);
}

function addLabel(target, labelId, save = true) {
  const ids = user.assign[target] ?? [];
  if (!ids.includes(labelId)) user.assign[target] = [...ids, labelId];
  if (save) saveUser();
}

export function toggleLabel(target, labelId) {
  const ids = user.assign[target] ?? [];
  if (ids.includes(labelId)) {
    const rest = ids.filter((id) => id !== labelId);
    if (rest.length) user.assign[target] = rest;
    else delete user.assign[target];
  } else {
    user.assign[target] = [...ids, labelId];
  }
  saveUser();
}

// A card's labels: those put on the card itself, and those it inherits from its chapter
// and, when it is in one, its section. `from` says where each inherited label comes from.
export function cardLabels(courseId, chapterId, sectionId, cardId) {
  const direct = getAssigned(cardTarget(courseId, cardId));
  const from = {};
  const inherit = (ids, source) => ids.forEach((id) => {
    if (!direct.includes(id) && !(id in from)) from[id] = source;
  });
  if (sectionId) inherit(getAssigned(sectionTarget(courseId, chapterId, sectionId)), 'section');
  inherit(getAssigned(chapterTarget(courseId, chapterId)), 'chapter');
  const inherited = Object.keys(from);
  return { direct, inherited, from, all: [...direct, ...inherited] };
}

// Where the person stopped in each chapter

export function getPosition(key) {
  return user.positions[key] ?? 0;
}

export function setPosition(key, index) {
  user.positions[key] = index;
  saveUser();
}

// Last score of a question round, per place studied (a chapter, section, label...)

export function getScore(key) {
  return user.scores?.[key] ?? null;
}

export function setScore(key, correct, total) {
  user.scores = { ...user.scores, [key]: { correct, total, at: new Date().toISOString() } };
  saveUser();
}

// Courses imported through the app

export function getImportedCourses() {
  return Object.values(imported);
}

// The import time is kept with the course, so an outdated copy can be spotted.
export function saveImportedCourse(course) {
  imported[course.id] = { ...course, importedAt: new Date().toISOString() };
  saveImported();
}

export function removeImportedCourse(id) {
  delete imported[id];
  saveImported();
}

// Backup: one JSON file with everything above

export function exportAll() {
  return {
    app: 'flashcards',
    schema: EXPORT_SCHEMA,
    exportedAt: new Date().toISOString(),
    user,
    imported,
  };
}

// Accepts exports from v0.1 too; their weak marks become labels on the next setUpLabels().
export function importAll(data) {
  if (!data || data.app !== 'flashcards' || typeof data.user !== 'object') return false;
  user = { ...emptyUser(), ...data.user };
  imported = data.imported ?? {};
  saveUser();
  saveImported();
  return true;
}

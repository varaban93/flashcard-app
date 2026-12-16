// Loads the bundled courses listed in courses/index.json, adds the imported ones,
// and checks that every course follows the format described in the README.

import { getImportedCourses } from './store.js';

// The three kinds of card. "info" (v0.1 to v0.3) is read as "theory".
export const CARD_TYPES = ['theory', 'example', 'question'];
const TYPE_ALIASES = { info: 'theory' };
const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export async function loadCourses() {
  const errors = [];
  const byId = new Map();

  let files = [];
  try {
    const res = await fetch('courses/index.json', { cache: 'no-cache' });
    files = (await res.json()).courses ?? [];
  } catch (err) {
    errors.push(`courses/index.json: ${err.message}`);
  }

  const loaded = await Promise.all(files.map(async (file) => {
    try {
      const res = await fetch(`courses/${file}`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const course = await res.json();
      const problems = validateCourse(course);
      if (problems.length) throw new Error(problems.join('; '));
      return course;
    } catch (err) {
      errors.push(`${file}: ${err.message}`);
      return null;
    }
  }));

  for (const course of loaded) if (course) byId.set(course.id, { ...normalize(course), source: 'bundled' });
  // An imported course with the same id replaces the bundled one (handy for testing a new draft).
  for (const course of getImportedCourses()) byId.set(course.id, { ...normalize(course), source: 'imported' });

  return { courses: [...byId.values()], errors };
}

// Turns older card types into current ones, without changing the stored file.
function normalize(course) {
  const fix = (cards) => (cards ?? []).map((card) => ({ ...card, type: TYPE_ALIASES[card.type] ?? card.type }));
  return {
    ...course,
    chapters: course.chapters.map((chapter) => ({
      ...chapter,
      ...(chapter.cards ? { cards: fix(chapter.cards) } : {}),
      ...(chapter.sections ? {
        sections: chapter.sections.map((section) => ({ ...section, cards: fix(section.cards) })),
      } : {}),
    })),
  };
}

// Returns a list of problems; an empty list means the course is valid.
export function validateCourse(course) {
  const problems = [];
  if (!course || typeof course !== 'object') return ['not a JSON object'];
  if (!ID_PATTERN.test(course.id ?? '')) problems.push('"id" must be lowercase letters, digits and dashes');
  if (!course.title) problems.push('"title" is missing');
  if (!Array.isArray(course.chapters) || !course.chapters.length) {
    problems.push('"chapters" must be a non-empty list');
    return problems;
  }

  const chapterIds = new Set();
  const cardIds = new Set();

  const checkCards = (cards, where) => {
    if (!Array.isArray(cards)) {
      problems.push(`${where}: "cards" must be a list`);
      return;
    }
    cards.forEach((card, ki) => {
      const at = `${where}, card ${ki + 1}`;
      if (!ID_PATTERN.test(card.id ?? '')) problems.push(`${at}: invalid "id"`);
      else if (cardIds.has(card.id)) problems.push(`${at}: duplicate id "${card.id}"`);
      cardIds.add(card.id);
      const type = TYPE_ALIASES[card.type] ?? card.type;
      if (!CARD_TYPES.includes(type)) problems.push(`${at}: "type" must be theory, example or question`);
      if (!hasText(card.front)) problems.push(`${at}: "front" is missing`);
      if (type === 'question' && !hasText(card.back)) problems.push(`${at}: a question needs a "back"`);
      if (card.translation !== undefined && !hasText(card.translation)) {
        problems.push(`${at}: "translation" is empty`);
      }
      if (card.match !== undefined && !MATCH_MODES.includes(card.match)) {
        problems.push(`${at}: "match" must be normal or exact`);
      }
      if (card.accept !== undefined && !(Array.isArray(card.accept) && card.accept.every((a) => typeof a === 'string'))) {
        problems.push(`${at}: "accept" must be a list of texts`);
      }
    });
  };

  course.chapters.forEach((chapter, ci) => {
    const where = `chapter ${ci + 1}`;
    if (!ID_PATTERN.test(chapter.id ?? '')) problems.push(`${where}: invalid "id"`);
    else if (chapterIds.has(chapter.id)) problems.push(`${where}: duplicate id "${chapter.id}"`);
    chapterIds.add(chapter.id);
    if (!chapter.title) problems.push(`${where}: "title" is missing`);
    if (chapter.cards === undefined && chapter.sections === undefined) {
      problems.push(`${where}: needs "cards", "sections", or both`);
    }
    if (chapter.cards !== undefined) checkCards(chapter.cards, where);
    if (chapter.sections !== undefined) {
      if (!Array.isArray(chapter.sections)) {
        problems.push(`${where}: "sections" must be a list`);
        return;
      }
      const sectionIds = new Set();
      chapter.sections.forEach((section, si) => {
        const at = `${where}, section ${si + 1}`;
        if (!ID_PATTERN.test(section.id ?? '')) problems.push(`${at}: invalid "id"`);
        else if (sectionIds.has(section.id)) problems.push(`${at}: duplicate id "${section.id}"`);
        sectionIds.add(section.id);
        if (!section.title) problems.push(`${at}: "title" is missing`);
        checkCards(section.cards, at);
      });
    }
  });
  return problems.slice(0, 20);
}

function hasText(value) {
  if (Array.isArray(value)) return value.some((line) => String(line).trim());
  if (value && typeof value === 'object') return Object.values(value).some(hasText);
  return Boolean(value && String(value).trim());
}

export function findChapter(course, chapterId) {
  return course.chapters.find((ch) => ch.id === chapterId);
}

// Sections are optional: a chapter may hold cards directly, sections, or both.
export function chapterSections(chapter) {
  return chapter.sections ?? [];
}

export function findSection(chapter, sectionId) {
  return chapterSections(chapter).find((s) => s.id === sectionId);
}

// The cards of one section, as study entries.
export function sectionEntries(chapter, section) {
  return (section.cards ?? []).map((card) => ({ card, chapter, section }));
}

// All cards of a chapter in reading order: its own cards first, then each section's.
export function chapterEntries(chapter) {
  return [
    ...(chapter.cards ?? []).map((card) => ({ card, chapter, section: null })),
    ...chapterSections(chapter).flatMap((section) => sectionEntries(chapter, section)),
  ];
}

export function allCards(course) {
  return course.chapters.flatMap(chapterEntries);
}

// Answer checking. Normally case, punctuation and extra spaces are ignored. With
// "match": "exact" on the card (for code), only extra spaces are ignored.
export const MATCH_MODES = ['normal', 'exact'];

export function normalizeAnswer(text, match = 'normal') {
  if (match === 'exact') return String(text).normalize('NFC').replace(/\s+/g, ' ').trim();
  return String(text).normalize('NFC').toLowerCase()
    .replace(/[.,;:!?¡¿"'«»()[\]…]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAccepted(typed, accept = [], match = 'normal') {
  const answer = normalizeAnswer(typed, match);
  return answer !== '' && accept.some((option) => normalizeAnswer(option, match) === answer);
}

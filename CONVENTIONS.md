# Conventions: Flashcards

Rules for everyone who works on this repository, including any AI agent. Each rule has a
permanent number; a deleted rule leaves a gap.

## CO: Content

- **[CO #1]:** Card, section, chapter and course ids are lowercase letters, digits and
  dashes, and never change once a course is in use. To replace a card, give the new one a new id.
- **[CO #2]:** Course files are named after the course id (`german-basics.json`).
- **[CO #3]:** Content written by an AI is not added to `courses/` until Ivan has reviewed
  it. Until then it waits in the project's staging folder, outside this repository.
- **[CO #4]:** German nouns always appear with their article and gender colour:
  `{m:der Tisch}`, `{f:die Lampe}`, `{n:das Buch}`, `{p:die Tische}` for plurals.
- **[CO #5]:** Every card has a kind: `theory`, `example` or `question`. A question whose
  answer is a word or a short phrase lists its accepted forms in `accept`.
- **[CO #6]:** An example and the question that tests the same content share an id, with
  `ex-` in front for the example (`ex-noun-tisch`, `noun-tisch`).
- **[CO #7]:** Every German question and example carries a `translation` into English and
  Spanish (`{ "en": ..., "es": ... }`): the whole sentence, or the meaning of each German
  word in the card.

- **[CO #8]:** Commands, paths and code in card text go in backticks or a code block.

## CD: Code

- **[CD #1]:** Plain HTML, CSS and JavaScript modules. No framework, no build step and no
  package that must be installed to run the app.
- **[CD #2]:** Every piece of course text goes through `renderMarkup` (or `escapeHtml`)
  before it reaches the page.
- **[CD #3]:** Interface text is never written in `app.js`; it goes in both languages in
  `js/i18n.js`.
- **[CD #4]:** A new file the app needs offline is added to `APP_FILES` in `sw.js`, and the
  `CACHE` name is changed.
- **[CD #5]:** Labels are personal data and never appear in course files; courses stay
  shareable without anyone's labels.
- **[CD #6]:** Pictures are SVG files in `img/`, drawn in the same Greek vase style (black
  figures on `#d98b52`, meander band), and listed in `APP_FILES` in `sw.js`.

## WR: Writing

- **[WR #1]:** Markdown lines stay under 100 characters; headings in sentence case.
- **[WR #2]:** No em dashes. Use a comma, a colon, parentheses, or two sentences.

## NV: Versions

- **[NV #1]:** Versions are vMAJOR.MINOR.PATCH. Major: the course format or the stored data
  changes in a way older files or data cannot follow. Minor: a new feature. Patch: a fix or
  a small change.
- **[NV #2]:** The version is set in three places that must agree: `APP_VERSION` in
  `js/app.js`, `CACHE` in `sw.js`, and the header of `DESIGN.md`.
- **[NV #3]:** Every version gets an entry in `VERSION_LOG.md`, and each major or minor
  version an annotated git tag (`git tag -a v0.2.0`).
- **[NV #4]:** `TODO.md` holds code tasks as `[#RNN]`. Other project tasks are kept
  outside this repository, as `[#NN]`.

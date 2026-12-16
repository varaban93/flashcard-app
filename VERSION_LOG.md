# Version log: Flashcards

What changed in each version, and why, newest first. The rules are in
[CONVENTIONS.md](CONVENTIONS.md) (section NV).

## v0.9.0

Code in cards, 2026-12-16. No tag yet.

- **App.** Inline code in backticks is monospace and is no longer touched by bold or italic
  (the Git deck's `'refs/heads/*:refs/heads/*'` showed a stray italic). Code blocks between
  lines of three backticks, with an optional language label, keep spaces and scroll
  sideways. Colour highlights work inside both, with a light tint. A backslash makes a
  brace, backtick or asterisk literal. Questions can set `"match": "exact"` so that code
  answers are compared exactly (only extra spaces ignored); their answer box is monospace.
- **Why.** Programming flashcards, starting with the Git brush-up deck.
- **Checked.** All cards of the German, Git and app guide courses rendered with v0.8.0 and
  v0.9.0: identical except the Git card above.
- **Content.** The app guide's *Formatting cards* chapter has a new *Code* section: a theory
  card and an exact-match question.
- **New course.** *Git brush-up* (`courses/git-brush-up.json`, 9 chapters, 66 cards) moves
  from the staging folder into the app after Ivan's review, and is listed in
  `courses/index.json`.

## v0.8.0

Theme setting, 2026-12-15. No tag yet.

- **App.** Settings has **Theme**: Automatic (follows the device, as before), Light or Dark.
  The choice applies at once, is remembered, and is set before the page is drawn, so there
  is no flash of the other theme on opening.
- **Why.** The device was dark, so the app was always dark; Ivan wants a light option too.

## v0.7.0

Score switch, label changes and translations everywhere, 2026-12-15. No tag yet.

- **App v0.7.3 (2026-12-15).** A patch. The study screen's title names the kind instead of
  showing a pictograph ("Theory: Learning genders"), and the card badge shows only the kind's
  name; the pictographs are no longer used. The app guide's welcome card drops them too.
- **App v0.7.2 (2026-12-15).** A patch. A revealed question now shows your answer, the
  correct answer, the translation, then the verdict (the translation used to sit under the
  question). The running score sits in a highlighted box.
- **App v0.7.1 (2026-12-15).** A patch. An imported course is a copy kept in the browser, so
  changes to its file only arrive when it is imported again; the German translations seemed
  missing for that reason. The home screen and Settings now show when each imported course
  was imported (or "imported before v0.7.1: import again to update"). The keyboard hint no
  longer lists `1` and `2` (read as a counter) nor the 🚩 emoji; the keys still work.

- **App.** A **Show score** switch beside **Show translations** hides the running score
  during a round (the final score still shows). Notes uses ✏️.
- **Labels.** ❓ *To check* is retired, and removed from any card or chapter that had it; ❌
  *To delete* marks a card out of scope, to remove from the course. Existing libraries are
  updated once.
- **Content.** Every question in the German draft, and its matching example, has a
  translation into English and Spanish: the meaning for noun cards, the meaning of each
  German word for the gender patterns, the whole sentence for the case drills.

## v0.6.0

Export of labelled cards, 2026-12-15. No tag yet.

- **App.** The study menu of any label has **Export these cards with your notes**, and
  Settings has the same for 🚩 *Needs fixing*. It saves one Markdown file with each card's
  place, id, kind, labels, note, accepted answers, and front and back as written in the
  course file. Notes goes back to ✎, as Ivan preferred.
- **Translations.** A card may carry a `translation` (one per interface language). A
  **Show translations** switch above the card, shown when the round has translated cards,
  reveals it: under a question once the answer is shown, under an example straight away.
  The setting is kept. The German draft's 15 sentence drills and their examples have English
  and Spanish translations.
- **Fixes.** The two quick label buttons no longer look disabled when off; when on they are
  outlined and tinted in the label's colour. A revealed question now shows **Your answer**
  first and then **Correct answer** (before, the typed answer sat under the answer heading).
- **Why.** Cards marked 🚩 are corrections to make to the course files; the export gathers
  them, with what is wrong, in one place.
- **Content.** The app guide's welcome card uses the pictographs ♚ ⚓︎ ✎ (it still showed the
  old emojis; found through the first export).

## v0.5.0

Pictographs, menu drawings and the 🚩 flag, 2026-12-15. No tag yet.

- **App.** The card kinds use pictographs: ♚ theory, ⚓︎ examples, ✎ questions, ⚖︎ all
  cards; Notes moves to ✒︎. The study menu shows four drawings in a Greek vase style. A new
  label, 🚩 *Needs fixing*, has its own one-tap button on the right of the study bar; the
  right button's label is set in Settings, and `f` toggles it. On phones the Labels and
  Notes buttons show icons only, so six buttons fit on one row.
- **Why.** Pictographs and drawings look calmer than emojis. Wrong or disputed cards need to
  be found again to correct the course files, so marking them must be one tap.
- **Data.** Existing label libraries receive the 🚩 label once.

## v0.4.0

Card kinds and scoring, 2026-12-15. No tag yet.

- **App.** Three kinds of card: theory, examples and questions. Every chapter, section, label
  and course opens a menu to choose which kind to study. Questions are checked against a list
  of accepted answers when the card has one, or marked by the person; either verdict can be
  reversed. A running score (correct, answered, total) shows during the round; at the end
  the app offers to retry the missed questions or add them to the quick label, and keeps the
  last score. Keys `1` and `2` mark right and wrong.
- **Why.** Studying a topic has three moods (reread the rules, look at the material, test
  yourself), and testing needs feedback: how many right out of the whole round.
- **Course format.** Card types `theory`, `example`, `question`; `info` is still read as
  `theory`. New optional `accept` on questions.
- **Data.** Positions are now kept per kind of card; places reached under v0.3 start again
  at the first card.
- **Content.** The app guide explains the three kinds and has an example and a checked
  question.

## v0.3.0

Optional sections, 2026-12-15. No tag yet.

- **sw.js and app v0.3.1 (2026-12-15).** A patch. The service worker answered from its old
  copy first, so after an update the browser kept running the previous version until a
  second reload; importing the German draft failed with the v0.2.0 course check ("chapter
  3: cards must be a list"). It now fetches from the network first and uses the copy only
  offline.

- **App.** A chapter can be split into sections. A chapter with sections opens a list of
  them, with a button to study the whole chapter; a chapter without sections opens straight
  into its cards, as before. Sections can be labelled, and their cards inherit the labels.
  The place reached is remembered per section.
- **Why.** A third level of structure is useful for large chapters (German nouns by theme)
  but would be clutter in small ones, so it is optional per chapter.
- **Course format.** New optional `sections` on chapters and `sectionLabel` on courses.
  Existing course files stay valid.
- **Content.** The app guide explains sections and splits *Formatting cards* into two.

## v0.2.0

Labels, 2026-12-15. No tag yet.

- **App.** A label library (emoji, name, colour; create, edit, delete). Labels go on cards
  or whole chapters; a card inherits its chapter's labels. A label can be studied within a
  course or across all courses. A quick button toggles one label (🧠 by default) while
  studying. Keys: `q` quick label, `l` labels.
- **Why.** The "weak" mark was a single fixed grouping; labels let the person regroup cards
  in any way, across chapters and courses, without touching the course files.
- **Data.** Weak marks from v0.1.0 become the 🧠 *Hard to memorize* label on first start
  and when a v0.1.0 export is imported. The export format moves to schema 2.
- **Content.** The app guide's "Weak cards and notes" card now explains labels.

## v0.1.0

First working version, 2026-12-15. No tag yet.

- **App.** Courses, chapters, info and question cards; swipe and arrow navigation; optional
  typed answer before revealing; notes per card; weak marks and weak-card rounds; colour
  highlights defined per course; English and Spanish interface; light and dark themes;
  offline use through a service worker.
- **Data.** Notes, weak marks, positions and settings kept in the browser, with export and
  import of a backup file. Course files can be imported from the device.
- **Content.** `courses/app-guide.json`, a short bilingual tour of the features.

# Design: Flashcards

Version: v0.9.0 (2026-12-16).

How the app works, and why it is built this way. Changes to a decision are explained in
[VERSION_LOG.md](VERSION_LOG.md).

## Purpose

A flashcard app general enough for any subject: a language (German first), a technical
course, or a public exam syllabus such as Spanish *oposiciones*. One app, several courses,
each in its own language, with the interface in English or Spanish.

## Platform: an offline web app

**Adopted.** The app is a static web page (HTML, CSS and JavaScript, no framework and no
build step) that phones can install from the browser and use offline. Web developers call
this a *progressive web app* (PWA).

- **Why:** the same code runs on a computer, Android and iPhone; there is no app store, no
  Android Studio and no developer account; any static host can serve it.
- **Cost:** no access to phone features such as notifications; storage is per browser, so
  data does not move between devices on its own (see the section on personal data).

## Content model

Two fixed levels, **course** and **chapter**, an optional third, **section**, and the
**cards**.

- **Course:** one JSON file. Holds its title, description, colour highlights, the name its
  second level goes by (`chapterLabel`: "Topics", "Temas", "Units") and its chapters.
- **Chapter:** an ordered group of cards with a title. The app calls it a chapter in code;
  each course chooses the word shown to the reader.
- **Section (optional, since v0.3.0):** a named group of cards inside a chapter, added only
  where a chapter needs more structure (the German nouns chapter is split into food, home,
  people and animals, town, time). A chapter may hold cards directly, sections, or both.
  Each course chooses the word shown for it (`sectionLabel`).
  - **Why:** two levels fit most courses, but a large chapter becomes a long undivided list.
    Making the third level optional keeps small courses simple.
  - **Cost:** a chapter with sections lists them below its study menu, one more choice
    before the cards.
- **Card:** one of three kinds (see below). Text uses a small markup
  ([README.md](README.md#writing-a-course)) that is escaped before display, so a course file
  cannot run code.

Every course, chapter and card has an `id`. Ids are permanent, because personal data is
attached to them.

### Card kinds and what to study

**Adopted (since v0.4.0).** Every card is one of three kinds, matching three ways of
studying a topic:

- **Theory:** rules, explanations, context. Shown only.
- **Example:** the content itself with its answer in view (`{m:der Tisch}`, *table*), for
  learning before testing.
- **Question:** the answer is hidden; the person types a guess, reveals the answer and is
  scored.

Opening a chapter, a section, a label or a whole course shows a short menu: Theory, Examples,
Questions (each with its count), or all cards together. Each choice on the menu has a
small drawing in the style of a Greek vase (`img/kind-*.svg`): a philosopher teaching, a
teacher showing amphorae, a student writing on a wax tablet, and a balance. The study
screen names the kind in its title ("Theory: Learning genders") and on each card's badge
(since v0.7.3, replacing the pictographs ♚ ⚓︎ ✎ ⚖︎). A chapter with sections shows this menu
for the whole chapter above its list of sections.

- **Why:** the same topic is studied differently on different days: reread the rules, look
  at the material, or test yourself. Picking the kind first keeps each round focused.
- **Cost:** course authors must decide the kind of every card, and a topic studied by
  questions alone needs its examples written twice (once shown, once asked).

### Answer checking and score

A question may list accepted answers (`accept`). When the person types something, the app
compares it with that list, ignoring capitals, punctuation and extra spaces, and marks it
right or wrong. Without a list, or without a typed answer, the person marks it with **I got
it right** or **I got it wrong**. Either verdict can be reversed with one tap.

**Translations (since v0.6.0).** A card may carry a `translation` of its text, one per
interface language. A **Show translations** switch above the card (present when the round
has translated cards, and remembered) shows it. On a question it appears only once the
answer is revealed, so the grammar is tested first and the vocabulary checked after; the
revealed question reads, in order: **Your answer**, **Correct answer**, the translation, and
the verdict. On an example it shows under the front at once.

During a round a line under the progress bar (hidden with the **Show score** switch, since
v0.7.0; the final score still shows at the end) shows correct answers, answered questions and
the round's total. At the end the app shows the score, offers to retry the questions not
answered correctly, and to add them to the quick label (🧠). The last score of a full
question round is kept per place studied and shown on the menu.

- **Why:** a strict match on free text fails on harmless differences (capitals, a missing
  full stop), while listing the few right forms per card is cheap; self-marking covers
  answers too long to match.
- **Cost:** a right answer phrased in an unlisted way is marked wrong until reversed.

### Code

**Adopted (since v0.9.0).** Card text supports code, for programming courses such as the Git
brush-up: `` `inline code` `` in monospace, and code blocks between lines of three
backticks, with an optional language label. Inside code, bold and italic never apply (so
`a * b * c` and `refs/heads/*` stay as written), spaces are kept, and colour highlights
still work, with a light tint so a marked part stands out. A backslash makes a brace,
backtick or asterisk literal.

There is no automatic syntax colouring: colours inside code are the author's, used to point
at the part a card is about.

- **Why:** programming cards need code shown exactly, and the useful colour is the one that
  marks what the card teaches, not keyword colouring.
- **Cost:** a block with many colours is written by hand; automatic colouring would need a
  library, against [CD #1](CONVENTIONS.md#cd-code).

Questions whose answer is code can set `"match": "exact"`: only extra spaces are then
ignored, so a wrong bracket or capital counts as wrong.

### Colour highlights

**Adopted.** Each course defines named colours (`"m": { "label": "masculine", "color":
"#2563eb" }`) and card text uses them as `{m:der Tisch}`. The German course uses blue,
red, green and orange for masculine, feminine, neuter and plural.

- **Why:** visual memory helps fix noun genders, and keeping the colours in the course file
  (not in the app) lets other courses use colour for their own purposes.

## Labels

**Adopted (since v0.2.0).** Courses and chapters are the fixed structure; labels are a second,
personal way of grouping that cuts across it. Each label has an emoji, a name and a colour,
and the person can create, edit and delete them. The starting library is 🧠 *Hard to
memorize*, ⭐ *Important*, 🚩 *Needs fixing* and ❌ *To delete* (a card out of scope, to
remove from the course; since v0.7.0, replacing ❓ *To check*).

- **What can be labelled:** a card, a section, or a whole chapter. A card carries its own
  labels plus those of its section and chapter (shown with a dashed outline).
- **Studying a label:** from a course page (that course only) or the home screen (every
  course), in a shuffled round by default.
- **Quick buttons:** while studying, two labels are toggled with one tap, one on each side of
  the Labels and Notes buttons: 🧠 *Hard to memorize* on the left and 🚩 *Needs fixing* on
  the right by default (both set in Settings).
- **🚩 Needs fixing (since v0.5.0):** marks a card whose content is wrong, inaccurate, or
  that the person disagrees with, so the course file can be corrected. A note on the card
  says what to change. Libraries created before v0.5.0 receive this label once.
- **Exporting a label (since v0.6.0):** the study menu of any label, and Settings for 🚩,
  save its cards as one Markdown file: grouped by course and chapter, with each card's id,
  kind, labels, note, accepted answers, and front and back exactly as written in the course
  file (every language, markup included).
  - **Why:** flagged cards and their notes are the list of corrections to make; one file
    holds them all, ready to read or to hand to an AI to edit the course files.
  - **Cost:** the file is a snapshot; fixing a card does not remove its 🚩, which the
    person removes after checking the fix.
- **Why (since v0.2.0):** the "weak" mark of v0.1.0 was one fixed grouping. Labels generalise
  it, so any grouping (hard words, exam topics, a study day) is made the same way. See
  [VERSION_LOG.md](VERSION_LOG.md#v020).
- **Cost:** labels are personal data, so they live on one device until exported.

## Personal data

Notes, label library, label assignments, the position reached in each chapter, settings and
imported courses are kept in the browser's `localStorage`, apart from the course files.

- **Scores and positions:** the last question score and the place reached in theory and
  examples are kept per place studied and per kind.
- **Keys:** notes are keyed `<course id>::<card id>`; label assignments
  `card:<course id>::<card id>`, `chapter:<course id>::<chapter id>` or
  `section:<course id>::<chapter id>/<section id>`.
- **Backup and moving devices:** Settings has **Export my data** (one JSON file) and
  **Import my data** (replaces what is on the device). Exports from v0.1.0 still import;
  their weak marks become 🧠 labels.
- **Cost:** two devices do not sync. Clearing the browser's site data deletes everything
  not exported.

## Offline use

`sw.js` (a *service worker*, a script the browser runs in the background) keeps a copy of
the app and of every course file it has loaded. With a connection it always fetches fresh
files and refreshes the copy; without one it answers from the copy.

- **Why (since v0.3.1):** v0.1.0 answered from the copy first and refreshed it in the
  background, so the first visit after an update still ran the old version (an import was
  rejected by the old course check). See [VERSION_LOG.md](VERSION_LOG.md#v030).
- **Cost:** with a slow connection, pages wait for the network instead of opening at once
  from the copy.

## Theme

**Adopted (since v0.8.0).** Settings offers Automatic, Light or Dark. The page carries
`data-theme="light"` or `"dark"`, and all colours come from CSS variables that change with
it. A small script in `index.html` sets it before the page is drawn; with Automatic the app
follows the device, including when the device switches while the app is open.

## Interface language

Interface text lives in `js/i18n.js`, one block per language. Course text may be a single
string or one string per language; the app shows the one matching the interface language,
falling back to English.

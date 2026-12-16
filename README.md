# Flashcards

A small offline flashcard app that runs in any browser, on a computer or a phone (Android or
iPhone). Content is organised in **courses** (German, data science, an exam syllabus), each
split into **chapters** that hold **cards**. A chapter that grows can also be split into
**sections**, only where it is needed.

- **Three kinds of card:** **theory** (rules and explanations), **examples** (the content
  itself, with the answer in view) and **questions** (type an answer, then compare). For
  any chapter, section, label or course you choose which kind to study.
- **Score:** in a question round the app counts correct answers out of the whole round. A
  question can list accepted answers, so the app marks it by itself; otherwise you mark
  yourself. At the end you can retry the ones you missed; the last score is kept.
- **Notes:** every card can carry your own note, saved on the device.
- **Labels:** a library of your own labels (🧠 *Hard to memorize*, 🚩 *Needs fixing*, ❌ *To
  delete*, ⭐ *Important*, or any you create) to put on cards, sections or whole chapters,
  then study one label across chapters and courses. Two labels have one-tap buttons while
  studying. Any label's cards can be exported with your notes as one Markdown file, for
  example the 🚩 cards to correct the course.
- **Swiping:** swipe the card to move on (direction set in Settings), or use the arrows.
- **Colour highlights:** each course defines its own colours, for example one per German
  noun gender.
- **Interface language:** English or Spanish, chosen in Settings.
- **Theme:** light, dark, or the same as the device, chosen in Settings.

There is no build step and no dependency: plain HTML, CSS and JavaScript.

## Running it on a computer

The app loads its course files over HTTP, so it needs a small local web server (opening
`index.html` directly does not work). From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> in a browser. Stop the server with `Ctrl+C`.

## Putting it on a phone

A phone needs the app served from a web address with HTTPS. Once it is hosted (GitHub Pages
is the planned option), open the address in Chrome on Android or Safari on iPhone and choose
**Add to Home screen**. After the first visit the app works offline.

## Using a course file without adding it to the repository

The home screen has **Import a course file**. It reads a course JSON file from the device and
keeps it in the browser. This is how a draft course can be tried before it is added here, and
how someone else can use the app with their own content.

The browser keeps its own copy: after the file changes, import it again (and accept
**Replace**). The home screen shows when each imported course was last imported.

## Folder structure

```text
flashcard-app/
  index.html             the page shell
  manifest.webmanifest   lets phones install the app
  sw.js                  service worker: offline copy of the app
  css/style.css          all styling, light and dark
  js/
    app.js               screens and navigation
    courses.js           loads and checks course files
    markup.js            card text formatting
    store.js             notes, labels, settings (browser storage)
    i18n.js              interface text in English and Spanish
    swipe.js             swipe gesture
  courses/
    index.json           list of the bundled course files
    <course-id>.json     one file per course
  icons/                 app icons
  img/                   drawings for the study menu
```

## Writing a course

A course is one JSON file. To bundle it with the app, put it in `courses/` and add its file
name to `courses/index.json`.

```json
{
  "schema": 1,
  "id": "german-basics",
  "title": "German basics",
  "description": "Noun genders and cases.",
  "chapterLabel": "Topics",
  "sectionLabel": "Groups",
  "highlights": {
    "m": { "label": "masculine", "color": "#2563eb" },
    "f": { "label": "feminine", "color": "#dc2626" }
  },
  "chapters": [
    {
      "id": "learning-genders",
      "title": "Learning genders",
      "cards": [
        { "id": "colour-key", "type": "theory", "front": "Learn {m:der Tisch}, not *Tisch*." }
      ]
    },
    {
      "id": "common-nouns",
      "title": "Common nouns",
      "sections": [
        {
          "id": "home-and-things",
          "title": "Home and everyday things",
          "cards": [
            { "id": "ex-noun-lampe", "type": "example", "front": "{f:die Lampe}", "back": "lamp" },
            {
              "id": "noun-lampe", "type": "question", "front": "___ Lampe (lamp)",
              "back": "{f:die Lampe}", "accept": ["die lampe", "die"]
            }
          ]
        }
      ]
    }
  ]
}
```

- **Sections are optional:** a chapter has `cards`, `sections` (each with its own `cards`),
  or both; its own cards come before its sections. `sectionLabel` sets the word shown for
  sections, as `chapterLabel` does for chapters.
- **Ids:** `id` fields use lowercase letters, digits and dashes. Card ids must be unique
  within the course, section ids within their chapter, and no id may change once in use,
  since notes and labels are attached to them.
- **Card types:** `theory` and `example` need `front` and may have `back` (shown below
  it); `question` needs `front` and `back`. The older `info` is read as `theory`.
- **Translations:** any card may have `translation`, usually one per language
  (`{ "en": "I see the dog.", "es": "Veo al perro." }`). With **Show translations** on, it
  appears on a question after the correct answer once revealed, and on an example at once.
- **Accepted answers:** a question may list `accept`, the answers counted as right. The
  check ignores capitals, punctuation and extra spaces, so `"den n"` also accepts "den, -n".
  Without `accept`, the person marks the answer right or wrong themselves.
- **Exact answers for code:** with `"match": "exact"`, only extra spaces are ignored:
  capitals, brackets and punctuation must match (`s[::-1]` is right, `s(::-1)` is not). The
  answer box then uses a monospace font.
- **Long text:** `front` and `back` may be a list of lines instead of one string.
- **Several languages:** any `title`, `description`, `chapterLabel`, `sectionLabel`, `front`
  or `back` may be an object with one value per language, such as
  `{ "en": "...", "es": "..." }`. The app shows the one matching the interface language.

Card text supports a light markup:

| Markup            | Result                                                  |
|:------------------|:--------------------------------------------------------|
| `**bold**`        | bold                                                    |
| `*italic*`        | italic                                                  |
| `` `git log` ``   | monospace; bold and italic do not apply inside, colours do |
| `{m:der Tisch}`   | "der Tisch" in the colour defined for `m` in highlights |
| `\{`, `\}`, `` \` ``, `\*` | a literal brace, backtick or asterisk (`"\\{"` in JSON) |
| `- item`          | bullet list                                             |
| `### Title`       | small heading                                           |
| `\| a \| b \|`    | table; a `\|---\|---\|` row after the first makes a header |
| blank line        | new paragraph                                           |

A **code block** starts with a line of three backticks, optionally followed by a language
name shown as a label, and ends with another line of three backticks. Inside it, spaces are
kept exactly, long lines scroll sideways, and colour highlights still work:

```json
"front": [
  "```python",
  "def {fn:greet}(name):",
  "    return \"Hello, \" + {arg:name}",
  "```"
]
```

The bundled `courses/app-guide.json` shows every feature, in English and Spanish.

## Project records

- **[DESIGN.md](DESIGN.md):** how the app works and why it is built this way.
- **[CONVENTIONS.md](CONVENTIONS.md):** rules for code, content and versions.
- **[VERSION_LOG.md](VERSION_LOG.md):** what changed in each version.
- **[TODO.md](TODO.md):** code tasks.

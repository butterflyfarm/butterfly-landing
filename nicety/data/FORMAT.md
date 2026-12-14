# Nicety's Books for the website: the data format (format 1, 14 Dec 2026)

Written by `scripts/web_books.py` in the Nicety repository from the app's bundled content. Do not edit these files:
they are written again at each content build, and a correction is made in Nicety's own stores. The plan for the pages:
Nicety's `docs/notes/2026-12-14-website-nicety-page-draft.md`.

## Files

- `shelf.json`: `books`, every Book on the app's shelf in the shelf's order (`id`, `title`, `writer_id`, `writer`,
  `writer_sort` for an A–Z by surname, `year`, `date` to show where present, `translator`, `color`, `passages`, `tags`,
  and `published`: whether its pages are written here); `tags`, the shelves a Book can be found on (`id`, `title`).
  List an unpublished Book on the shelf only if the site wants to show what is coming.
- `books/<id>.json`: a Book.
- `writers/<id>.json`: a writer of a published Book: `name`, `dates`, `translator` (the translator's name, a string,
  where the app credits the writer's Books in translation; else null),
  `intro` (two paragraphs, separated by a blank line), `portrait`, `books` (all their Books), `published` (those written
  here).
- `covers/<id>.jpg`, `writers/<id>.jpg`: every Book's cover and every shelf writer's portrait, published or not, at
  the masters' full size: a cover is 720 by 900, a portrait 400 by 500. There is nothing larger: a cover is lettered art
  made at that size.

## A Book

`id` (the address: `/nicety/<id>/`), `title`, `writer` (`id`, `name`), `year`, `date` (show `date` where present, else
`year`), `translator` (a string, the translator's name, or null), `about` (the description; it hides the ending),
`reading_note` (how to read the passages: their forms and spellings), `cover`, `color` (the cover's colour, `#RRGGBB`,
from which the app tints the Book's pages: `bookLook` in Nicety's `app/src/lib/looks.ts`), `invitation` (the codes of
the two passages to show as notebook rows in the Book's invitation to the app: famous ones first, short enough to read
at a glance; chosen by rule), and `passages` in reading order.

## A passage

- `code`: its address, `/nicety/<book>/<code>/`. Eight characters from the passage's permanent id: it does not change
  when the passage's words are revised. `id` is the permanent id itself, the one the app knows the passage by (for
  links into the app later).
- `number`: its place in the Book (*Passage 3 of 51*); `previous`, `next`: neighbouring codes, or null.
- `title`: the taught word, as the Book's contents list it; `part`: where it falls in the work (*Act I, Scene I*, a
  story's title, a chapter), or null (40 of 4,045).
- `opening`: the passage's opening as the app shows it (Nicety's `lib/opening.ts`): verse as its first whole lines (four
  at most, the first stanza, with “…” on a line of its own where more follow), prose cut at a clause or a word end with
  “…”, a short passage whole; `opening_is_verse` says which. For a contents list and a page's title.
- `context`: what the reader needs before the quotation, shown first; or null where the quotation needs none (549 of
  4,045): show nothing in its place.
- `text`: the quotation. Line breaks are the edition's: in verse, every line stays a line; a blank line parts
  paragraphs or speakers. Prose in paragraphs is prose: only a single line break inside a paragraph makes it verse.
- `turns`: for a passage with speakers, each turn as `speaker` and `body` (the text opens each turn with “Name: ”).
  Set the speaker as the app does (small capitals or a run-in label), the body under it. In a passage with speakers,
  a bracketed span is a stage direction: italic, its brackets upright.
- `marked`: the forms of the taught word to mark in the quotation (only the lead word is marked, and only in the
  quotation). Never empty.
- `credit`: `writer`, `work`, `translator` (credit a translator where the app does: on the Book's page and the credit
  line, never inside a note).
- `plain_english`: a paraphrase of hard verse or prose, or null. Behind a control (*Plain English*), never shown in
  place of the original. `plain_english_groups`, where present, pairs each stretch of the original with its paraphrase
  for a side-by-side view.
- `words`: the taught words, the lead first (`lead: true`): `word`, `pronunciation` (IPA, American), `part_of_speech`,
  `register`, `meaning` (the short meaning line; the lead's is the sense in this passage), `definition` (the card's
  full definition; use for the lead's *The word in full*). None of these is empty.
- `explanation`: the editor's note under the quotation, for the lead word.
- `fine_points`: each distinction the passage belongs to, as the app's *A fine point*: `words` in order (`met`: the
  one in this passage), `gloss` (a general line), `parting` (how the words part), `test` (one or two questions that pick
  the word, as written), `test_read` (the test as the app reads it, Nicety's `lib/fine-point.ts`: `rungs`, each a
  `question` and the `answer` that picks a word, then `rest`, the editor's closing remark, always shown, set a little
  smaller and upright; or null, and then set `test` whole as written), `overlap` (where the words meet, or null), `id`.
  `fine_points` is empty for most passages.

## May be null or empty

On a passage: `part`, `context`, `turns`, `plain_english`, `plain_english_groups`, `fine_points` (empty), `previous`
(the first) and `next` (the last). On a Book: `translator`. On a writer: `translator`, `portrait`. On a fine point:
`overlap`, `test_read`. Everything else is always present.

## Text conventions

- **A line that opens with spaces is indented on purpose:** the edition indents it (a short line of a sonnet's close,
  a turned line, a song's refrain). Keep the step; do not trim it (577 such lines across the Books).
- `*word*` is italic (a word cited as a word, a title, a foreign phrase). There is no other markup.
- Quotes and apostrophes are curly; the em dash has no spaces. Spelling is the printing's in quotations and American in
  the editor's text.
- Every text is complete: show it whole, never cut it to a length.

## Order of a passage page (as in the app)

The context; the quotation; *The word* (the lead word, its pronunciation and meaning, then the explanation); the other
taught words; *A fine point* for each distinction; *Next passage* as the main action; then *Previous* and the Book.

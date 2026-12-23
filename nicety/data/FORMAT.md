# Nicety's Books for the website: the data format (format 1, 14 Dec 2026)

Written by `scripts/web_books.py` in the Nicety repository from the app's bundled content. Do not edit these files:
they are written again at each content build, and a correction is made in Nicety's own stores. The plan for the pages:
Nicety's `docs/notes/2026-12-14-website-nicety-page-draft.md`.

## Files

- `shelf.json`: `books`, every Book on the app's shelf in the shelf's order (`id`, `title`, `writer_id`, `writer`,
  `writer_sort` for an A–Z by surname, `year`, `date` to show where present, `translator`, `color`, `passages`, `tags`,
  and `published`: whether its pages are written here); `tags`, the Library's shelves in order (`id`, `title`, and `books`: its
  Books' ids in the order they stand on it; since 23 Dec 2026 a shelf is a form and a Book stands on one, so its own
  `tags` holds one). A Book's `finds` is the kinds of book Find knows it as (*mystery detective story*; may be empty).
  List an unpublished Book on the shelf only if the site wants to show what is coming.
  Each Book has `line`: its one line for the shelf (`code`, the passage it is quoted from, to link to; `text`, whole
  sentences or whole verse lines from that passage, verse with its line breaks, at most about 125 characters, `*word*`
  and `_word_` italic; `band`, 1 to 12 for the strongest, the order to use them in the bands between shelves, else
  null), or null. The lines are chosen by hand in Nicety's `data/web-book-lines.json`; nothing in them is new text,
  and a speaker's name opening a verse line is left out. The order of `books` is the app's shelf: approachable first
  (ease of reading, fame and balance), then rearranged within four places so neighbouring spines differ in colour. It
  is a fair guide to which Books lead a subject, not a strict ranking by fame.
- `books/<id>.json`: a Book, by its address. Wherever a Book is named (`id` on the shelf, a writer's `books` and `published`, a `book` beside a `code`, a cover's name), it is by its address.
- `writers/<id>.json`: a writer of a published Book: `name`, `dates`, `translator` (the translator's name, a string,
  where the app credits the writer's Books in translation; else null),
  `intro` (two paragraphs, separated by a blank line), `portrait`, `books` (all their Books), `published` (those written
  here).
- `covers/<id>.jpg`, `writers/<id>.jpg`: every Book's cover and every shelf writer's portrait, published or not, at
  the masters' full size: a cover is 720 by 900, a portrait 400 by 500. There is nothing larger: a cover is lettered art
  made at that size.
- `today.json` (16 Dec 2026): today's passage, the same in the app and on the site. `lines`: each featured passage, its `book`,
  its `code` (to link to), the `text` to show (verse with its line breaks; no marks for italics) and `mark`, the forms of
  the taught word in it, where it has them. `days`: for each day in order, the place in `lines` of its passage. The day's
  number is whole days since 1 January 1970 counted from 09:00 UTC (`turns_at_utc_hour`), summer and winter, for every
  visitor wherever they are: `n = Math.floor((Date.now() - turns_at_utc_hour * 36e5) / 864e5)`, and its passage is
  `lines[days[(((n - first) % days.length) + days.length) % days.length]]`. Do not go by any time zone. A page already open is not changed under its reader.
- `british/` (17 Dec 2026): the same `books/`, `writers/`, `shelf.json` and `app.json` from the app's British copy, for a switch between
  American and British English. Same Books, passages, addresses and shape, so a page's two versions pair by `code` and by
  position. It has no pictures and no `today.json`: those are the same in both. What differs is the editor's text (spelling), the taught
  words' spelling and `pronunciation`. A quotation is never changed: in the app the switch says “Quotations
  keep their original wording.”
- `app.json`: samples of what the app adds, for the app's page (see *The app's samples*).

## A Book

`id` (the Book's address: from Nicety's `data/web-book-addresses.json`, 18 Dec 2026; the writer's surname, then the title in lower case with hyphens, without a leading The, A or An, a year or a translator, shortened where readers commonly shorten it, as `carroll-alice-in-wonderland`. It is not the app's own id for the Book, which these files never show), `title`, `writer` (`id`, `name`), `year`, `date` (show `date` where present, else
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
- `opening`: the passage's opening (`app/tools/web-book-notes.cjs`): verse as its first whole lines (four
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
- `words`: the taught words, the lead first (`lead: true`): `word`, `pronunciation` (IPA, in the English of the folder; printed on the site, never
  spoken there: the user, 17 Dec 2026), `part_of_speech`,
  `register`, `meaning` (the short meaning line; the lead's is the sense in this passage), `definition` (the card's
  full definition; use for the lead's *The word in full*). None of these is empty.
- `explanation`: the editor's note under the quotation, for the lead word.
- `fine_points`: each distinction the passage belongs to or, where it belongs to none, its words' own comparisons, the
  lead word's first, each once, as the app's *A fine point* (16 Dec 2026). `own`: true where the passage names the
  distinction, false where it came from a word. Each has: `words` in order (`met`: the
  one in this passage), `gloss` (a general line), `parting` (how the words part), `test` (one or two questions that pick
  the word, as written), `test_read` (the test as the app reads it, Nicety's `lib/fine-point.ts`: `rungs`, each a
  `question` and the `answer` that picks a word, then `rest`, the editor's closing remark, always shown, set a little
  smaller and upright; or null, and then set `test` whole as written), `overlap` (where the words meet, or null), `id`.
  `fine_points` is empty for about one passage in ten. A comparison whose distinction no longer has the word is left out.

## The app's samples

`app.json` holds real content from the app, to show on its page what the app adds to the Books. Lessons and quizzes
stay in the app: show these samples, never more of them.

- `lessons_total`: how many lessons the road has (100).
- `lessons`: the road's first three, in order. Each has `number` (its place on the road, from 1), `id`, `title`,
  `intro` (one or two sentences, the lesson's own), `description` (one line, what the lesson tells apart), `volume` (the
  part of the road it opens on, as *Good Company*), `distinctions` and `passages` (how many of each it holds),
  `quizzed` (how many questions its quiz has: three for each item), and `items` in the lesson's order:
  - a distinction: `kind` `"distinction"`, `id`, `gloss` (one line covering its words), `words` (the close words, in
    order, as the lesson shows them);
  - a passage: `kind` `"passage"`, `words` (the words it teaches, the lead first), `writer`, `work`;
  - a word: `kind` `"word"`, `words` (one word). The first lessons hold none at present.
- `question`: one question from the first lesson's quiz, on one of its distinctions, chosen by rule (the shortest
  sentence with a gap). `lesson`, `lesson_number`, `distinction` (as in `items`), `stem` (the sentence as stored, its
  gap written “…”), `gap` (`before` and `after`, the sentence parted at the gap by the app's own code; null for a
  sentence that ends in a question instead), `choices` (always three, the answer first: shuffle them, as the app does
  each time), `answer`, `why` (shown once a choice is made, right or wrong).
  The app draws the gap as a blank of one fixed length, underlined; once answered, the word that fits stands in the
  blank in the accent's italic, the underline kept. The word that fits fills with the accent and a star; a wrong choice
  takes a dry red rim and a cross. Nothing is scored.
- `distinction`: one distinction's card, as the app shows it on a page of its own (`RowCardView` in Nicety's
  `app/src/components/cards.tsx`), chosen to show what nuance means in Nicety (now *irony / sarcasm*). Draw it in this
  order, leaving out what is null:
  1. **The plate.** A rounded panel (radius 20) of the page's lifted surface with a hairline: *A fine point* in the
     accent's letterspaced capitals, then `kind` in italic, softened (*close, but not the same*). Then each of
     `plate.rungs` under a hairline: its `question` in italic (16.5 points, softened), and under it its `word` in the
     display face at 36 points, in the ink (not the accent). Then `plate.rest`, the editor's closing remark, under a
     hairline, upright and a little smaller, in the soft ink: it is part of the test, not a third question. Where
     `plate` is null, the plate holds the `words` alone at 36 points, and `which_word` is set below as text.
  2. `parting`, the body text, just under the plate (14 points below): how the words part.
  3. `overlap` as a run-in, *Where they meet* then the text (none on this card).
  4. `which_word` under the heading *Which word?* (only where the test is not questions).
  5. `in_use` under the heading *In use* (before the parting's place only where `in_use_first`).
  6. *In the books*, a heading in the accent's capitals; under it the words of `in_the_books` as a row to choose
     from, each in the italic at 25 points, the chosen one in the word colour and underlined, the others faint; the
     first is chosen. Beneath, the chosen word's `passages`, each as a quotation on a card: a 4-point rule at its left
     in the page's quotation-rule colour; `work` in letterspaced capitals; `writer` in italic, with `translator` and
     `date`; `context`; then `scene` where present (the sentence that says the passage shows the word without using
     it; `*word*` is italic); the `text` set 8 points in, with no panel, its `mark` forms in the word colour (none
     here, as the passage shows the word without printing it); then the `explanation`, unmarked; then the way into
     the Book, *Open* and the Book's title, linking to `/nicety/<book>/<code>/` (the app opens the Book's page; on the
     site the passage itself serves better).
  7. The printer's flower, then *The words in full*: `words_in_full` as small index cards (a 3-point radius, the
     accent's rule at the head, the word in the reading face). In the app each opens the word's card; on the site
     show `pronunciation` between slashes, `part_of_speech`, and `definition`, or link nowhere.
  `title` is the words parted by “ / ”, as a screen reader hears the plate; `gloss` is the one-line description used
  where the distinction is listed, not shown on its card.
- `opening`: the page's opening question, on the sarcasm passage of `distinction` (`passage`, shaped as there):
  `question`, `choices` (two; keep this order or shuffle), `answer`. After a choice, as the app's quiz does: the word
  that fits heads the answer (*Sarcasm*), then `why` after the right choice, or `why_after_irony` after *irony*, which
  says irony is there too, since the card says one remark may be both. `*word*` is italic. Written for the site from
  the card's test and explanation.
- `distinction_question`: a question on the same distinction from a lesson's quiz (*Irony and Implication*, lesson
  5), shaped as `question`; it asks *irony*, the word the opening question does not.
- `lock_screen`: one passage notification as the app writes it (`formatNotification` in Nicety's
  `app/src/lib/notification-format.ts`). `title` is the passage's word with a capital, the one bold line; `body` is
  the Book's title on its first line, then the quotation whole, both in the body's weight. There is no subtitle, and
  the author is not on the lock screen. The app never cuts a passage: iOS shows the title and about four lines of the
  body, ending in “…”, and the reader expands it to read the rest. `expanded` is the long-press view: the word
  semibold, the Book under it smaller in the soft ink, the quotation at body size, then `attribution` smaller, all in
  the system's type on the reader's paper, with no accent or mark. `book` and `code` link to the passage. Notifications
  are quiet: no sound, no badge, up to four a day, only Book passages.
- `words_by_topic`: every word a Book passage teaches, filed as Browse files the words: `subjects` in the catalogue's
  order (`id`, `name`), each with its `topics` A to Z (`id`, `name`), each with its `words` A to Z (`word`, `meaning`,
  and `book` and `code`, the first passage in shelf order that teaches it). `words` counts the words taught; `filed`
  counts those filed (a word whose topic Browse does not show is left out).
- `totals`: what the app holds, as a reader reaches it: `words` (word cards in the topics Browse shows), `distinctions`,
  `topics` (those Browse shows) in `subjects`, `lessons` (on the road), `books`, `passages` (in the Books) and
  `quiz_questions` (three for each lesson item and each quizzed card). `words_by_topic.words` counts only the words a
  Book passage teaches.
- `road`: the lessons' road, its volumes in order, each `name` and how many `lessons` it has (they sum to
  `lessons_total`).
- `topics`: three topics as Browse lists them, by name only, with no meanings: `id`, `name`, `subject`, its
  `distinctions` in the topic's order (`section`: *Close, but not the same*, *Formal and plain* or *Easily mixed up*;
  `group`, the heading it stands under in its section (*Mockery*, *Cleverness*; null where the section has none);
  `words` in the distinction's order, shown as “irony / sarcasm”) and its `words` A to Z. The counts are the lists'
  lengths. Humor first: the first lesson draws on it.

## May be null or empty

On a passage: `part`, `context`, `turns`, `plain_english`, `plain_english_groups`, `fine_points` (empty), `previous`
(the first) and `next` (the last). On a Book: `translator`. On a writer: `translator`, `portrait`. On a fine point:
`overlap`, `test_read`. Everything else is always present.

## Text conventions

- **A line that opens with spaces is indented on purpose:** the edition indents it (a short line of a sonnet's close,
  a turned line, a song's refrain). Keep the step; do not trim it (577 such lines across the Books).
- `*word*` is italic (a word cited as a word, a title, a foreign phrase). There is no other markup.
- Quotes and apostrophes are curly; the em dash has no spaces. Spelling is the printing's in quotations; in the editor's text
  it is American, or British in `british/`.
- Every text is complete: show it whole, never cut it to a length.

## Order of a passage page (as in the app)

The context; the quotation; *The word* (the lead word, its pronunciation and meaning, then the explanation); the other
taught words; *A fine point* for each distinction; *Next passage* as the main action; then *Previous* and the Book.

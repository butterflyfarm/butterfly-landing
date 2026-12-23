# The shelf prints

One small tinted engraving at the head of each shelf in the Library on nicety.ink, made as the app makes its catalogue
prints (`nicety2/design/source/subject-prints/`) so that the two sit together. Each gathers things from the Books on its
shelf. The shelves were moods until 23 Dec 2026 and are now by form, as the app has them: *short-stories*, *plays* and
*poetry* were made here (19 Dec 2026); the other ten were made by the app's session
(`nicety2/design/source/shelf-prints/`) and copied into `prints/`.

- `subjects.json`: what each print shows, by shelf id (the `tags` of `nicety/data/shelf.json`).
- `gen.py`: makes the pictures with the `higgsfield` CLI from the app's two reference pictures. `python3 gen.py` makes
  those not yet in `full/`; `python3 gen.py <mood id> ...` makes those again. Each was made twice and the better kept.
- `full/`: the pictures as made (PNG). Not kept in the repository.
- `prints/`: a 1024-point JPEG of each, kept.
- `build.mjs`: writes `prints/` and the site's copies in `public/nicety/img/moods/`.

A shelf added needs a subject here and a print. (`full/retired/` keeps the moods' pictures, unused.)

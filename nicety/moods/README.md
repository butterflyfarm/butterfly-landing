# The shelf's mood prints

One small tinted engraving at the head of each mood's shelf in the Library on nicety.ink (19 Dec 2026), made as the
app makes its catalogue prints (`nicety2/design/source/subject-prints/`) so that the two sit together. Each gathers
things from the Books of its mood.

- `subjects.json`: what each print shows, by mood id (the moods of `nicety/data/shelf.json`).
- `gen.py`: makes the pictures with the `higgsfield` CLI from the app's two reference pictures. `python3 gen.py` makes
  those not yet in `full/`; `python3 gen.py <mood id> ...` makes those again. Each was made twice and the better kept.
- `full/`: the pictures as made (PNG). Not kept in the repository.
- `prints/`: a 1024-point JPEG of each, kept.
- `build.mjs`: writes `prints/` and the site's copies in `public/nicety/img/moods/`.

A mood added to the shelf needs a subject here and a print.

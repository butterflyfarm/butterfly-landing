"""The shelf's mood prints (19 Dec 2026): one small tinted engraving to each mood of the Library's shelves on
nicety.ink, made as the app makes its catalogue prints (nicety2/design/source/subject-prints/gen.py: the same two
reference pictures of the lessons' prints, the same words), so that they sit with the app's own. Each gathers things from
the Books of its mood, so that each is its own (user, 19 Dec 2026: "borrow ideas from the books in the mood so that they
are more distinctive"): what it shows is in subjects.json, by mood id; each takes a tint of its own. Run: python3 gen.py [mood-id ...]. Writes full/<id>.png
(not kept); build.mjs keeps a 1024-point JPEG of each in prints/."""
import json, os, subprocess, sys, urllib.request, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
REFS = os.path.expanduser('~/Projects/nicety2/design/source/lesson-prints')
SUBJECTS = json.load(open(os.path.join(HERE, 'subjects.json')))
TINT = {'witty': 'warm honey and ochre', 'reflective': 'soft cornflower blue', 'love': 'dusty rose', 'adventure': 'soft mint and sea green',
        'mystery': 'lavender and lilac', 'society': 'soft coral and peach', 'nature': 'soft sage green', 'imaginative': 'butter yellow and ochre',
        'poetry': 'dusty rose', 'plays': 'soft coral and peach', 'short-stories': 'warm honey and ochre', 'essays': 'soft sage green'}
PROMPT = ("The two reference pictures show the manner to keep exactly: a small vignette in the style of a nineteenth-century book engraving, fine black line work and "
  "cross-hatching, gently hand-tinted with soft watercolour washes, on plain warm cream paper, the subject centred with generous empty cream paper all round it, fading "
  "out at its edges with no border and no frame. Do not copy the subjects of the reference pictures. Draw a new square picture in that manner. One small emblematic "
  "vignette only, centred, filling about two thirds of the picture: {s}. The watercolour washes are mostly {tint}, with a little warm ochre and grey. Charming, gentle, witty "
  "and clear at a small size. No text, no letters, no numbers, no caption, no signature, no border, no frame. The cream paper fills the whole picture to "
  "its very edges: this is the print itself, not a sheet of paper photographed lying on a table, and with no smaller panel or patch of another tone inside it.")
def one(mood):
    out = os.path.join(HERE, 'full', mood + '.png')
    args = ['higgsfield', 'generate', 'create', 'nano_banana_pro', '--aspect_ratio', '1:1', '--resolution', '1k', '--image-references', os.path.join(REFS, 'ref-a.png'),
            '--image-references', os.path.join(REFS, 'ref-b.png'), '--wait', '--json', '--prompt', PROMPT.format(s=SUBJECTS[mood], tint=TINT[mood])]
    err = ''
    for _ in range(3):
        r = subprocess.run(args, capture_output=True, text=True)
        try:
            urllib.request.urlretrieve(json.loads(r.stdout)[0]['result_url'], out); return mood, 'ok'
        except Exception as e: err = (str(e) + ' ' + r.stdout[-200:] + r.stderr[-200:]).replace('\n', ' ')
    return mood, 'failed ' + err
if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'full'), exist_ok=True)
    want = sys.argv[1:] or [s for s in SUBJECTS if not os.path.exists(os.path.join(HERE, 'full', s + '.png'))]
    with cf.ThreadPoolExecutor(6) as ex:
        for res in ex.map(one, want): print(res, flush=True)

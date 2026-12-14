#!/bin/zsh
# Brings Nicety's content and art into this repository. Run by hand after Nicety's session regenerates
# build/web-books (python3 scripts/web_books.py --all, there); the pages themselves are made at each build by
# nicety/build.mjs. What this writes is committed.
#
#   nicety/assets.sh                 data and pictures
#   PYFTSUBSET=/path/to/pyftsubset nicety/assets.sh fonts     also the fonts (needs fonttools and brotli)
set -e
cd "$(dirname "$0")/.."
NICETY=${NICETY:-$HOME/Projects/nicety2}
SRC=$NICETY/build/web-books

# The data, as written (never edited here).
rm -rf nicety/data && mkdir -p nicety/data/books nicety/data/writers
cp $SRC/shelf.json $SRC/app.json $SRC/FORMAT.md nicety/data/
cp $SRC/books/*.json nicety/data/books/
cp $SRC/writers/*.json nicety/data/writers/
# Pictures, at the size they were made (covers 720 by 900, portraits 400 by 500): the JPEG as given, for browsers
# without AVIF, and AVIF at the widths nicety/build.mjs names (SHAPES there).
picture() { # source, destination folder, widths
  local id=${1:t:r}
  [[ $2/$id.jpg -nt $1 ]] && return
  cp $1 $2/$id.jpg
  for w in ${@:3}; do sips -s format avif -s formatOptions 62 --resampleWidth $w $1 --out $2/$id-$w.avif >/dev/null; done
}
mkdir -p public/nicety/img/covers public/nicety/img/writers
for f in $SRC/covers/*.jpg; do picture $f public/nicety/img/covers 360 720; done
for f in $SRC/writers/*.jpg; do picture $f public/nicety/img/writers 400; done

# The app's own typefaces (SIL Open Font License), cut down to Latin and written as WOFF2.
if [[ $1 == fonts ]]; then
  mkdir -p public/nicety/fonts
  for f in Newsreader-N16-400 Newsreader-N16-400i Newsreader-N16-560 Newsreader-N24-400i Newsreader-N48-400 \
           Newsreader-N72-380 NicetySans-400 NicetySans-600; do
    ${PYFTSUBSET:-pyftsubset} $NICETY/app/assets/fonts/$f.ttf --flavor=woff2 --layout-features='*' \
      --unicodes='U+0020-007E,U+00A0-017F,U+02BC,U+02C6-02DC,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+2766,U+2767,U+2726' \
      --output-file=public/nicety/fonts/$f.woff2
  done
  cp $NICETY/app/assets/fonts/OFL.txt public/nicety/fonts/OFL-Newsreader.txt
  cp $NICETY/app/assets/fonts/OFL-SourceSans3.txt public/nicety/fonts/OFL-NicetySans.txt
fi
echo "Nicety: data and pictures are in place."

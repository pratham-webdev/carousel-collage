# Film colour tables

The four `.bin` files here are **not MIT**. They are licensed
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The licence, with its author's note,
is in [LICENSE.txt](LICENSE.txt), unchanged.

Derived from [spektrafilm](https://github.com/andreavolpato/spektrafilm) by Andrea Volpato,
CC BY-SA 4.0, at commit `3bb2c2d2801ff68b92019cf1dbcbb133d60832bc`.

The source tables were rendered from its film profiles by the
[M-Film project](https://github.com/HNGSeries/mfilm-canon-film-simulation) (folder
`ml-dev/films/spektra`, at commit `8a71d092dbb0ecba7755bc51fe66232c833c1729`): 33 points a side over
Cineon code, sRGB out, a negative printed and scanned, a slide scanned as it is. Its `CHANGELOG.txt`
there gives the exposure used for each. Only those tables were used; none of that project's code.

| Table | Source file | Profile | SHA-256 of the source file |
|--|--|--|--|
| `reel.bin` | `vision250d.tab` | `kodak_vision3_250d` | `d7655d5c4864b8592327e7ef7abb32c631e1c0d01221a9dae9497a41c7e666f0` |
| `flash.bin` | `ultramax400.tab` | `kodak_ultramax_400` | `e4d6f5c8fd29b5432b8f4fda50989d5ffa5a7132fc8c0390f0d90d917e51599a` |
| `sunburn.bin` | `gold200.tab` | `kodak_gold_200` | `857297ff7827eb30a31f469785c746a42ea65e844f986dbc4e250dce0a8726bc` |
| `movie.bin` | `kodachrome64.tab` | `kodak_kodachrome_64` | `58a92bb3d2871bd4197a3cf3a5e2c40b44cf34fa85ebf8fe2778bd06d67a1870` |

## Changes made here (`scripts/bake-film-tables.mjs`)

1. One level stretch per table, the same for all three channels: the source's darkest grey is taken to
   0 (or 5 where it starts above 6) and its brightest to 252.
2. The input is no longer scene light but an ordinary photo. A curve that keeps greys as bright as they
   went in, with a soft toe below 40 and shoulder above 200, undoes the tone curve a phone has applied.
3. Resampled from 33 to 17 points a side.
4. `sunburn.bin` only: red × 1.03, blue × 0.92, then black lifted by 8 levels. This warmth is our style,
   not the film's.

Each file is 17 × 17 × 17 points of red, green, blue bytes, red changing fastest.

The tables come with no warranties (section 5 of the licence).

Pictures made with these tables are yours; no credit is needed on them.

# SnowHelp spot words

Three everyday words for a place, like `pumice.disdain.passover`, that are easy to read out over a bad phone line or write on paper. They work completely offline: the word list and the formula are inside the app.

This is SnowHelp's own encoding. It is **not** what3words, and the words are not compatible with it.

## What it covers and how precise it is

| | |
|---|---|
| Area | latitude 6°N to 38°N, longitude 66°E to 98°E: all of India including J&K, Ladakh and Sikkim, plus Nepal, Bhutan and neighbouring areas |
| Grid | 685,000 × 685,000 cells |
| Cell size | about **5.2 m** north–south, and **4.4 m** (at 32°N, Himachal) to 5.2 m (in the south) east–west |
| Decoding error | the centre of the cell: at most about **3.6 m** from the original point (tested on 20,000 random points: always under 3.7 m) |
| Outside the area | no spot words; the app shows coordinates only |

In practice the phone's GPS error (often 5 to 50 m, shown as ± in the app) is bigger than the cell, so spot words never make a position more precise than the GPS fix it came from.

## How it works

1. Find the cell: row = ⌊(lat − 6) / c⌋, column = ⌊(lon − 66) / c⌋, with c = 32 / 685,000 degrees. Cell number x = row × 685,000 + column.
2. Shuffle: y = (x × 2,654,435,761 + 123,456,789,012) mod 7776³. The multiplier is odd and not divisible by 3, so it has an inverse modulo 7776³ = 2¹⁵·3¹⁵ and the shuffle is reversible. Neighbouring cells get unrelated words.
3. Write y in base 7,776 with the EFF Large Wordlist (7,776 words, CC BY 3.0 US): three digits = three words.
4. Decoding runs the same steps backwards and returns the cell centre.

Code: `frontend/src/lib/spotWords.ts`. Tests: `frontend/src/lib/spotWords.test.ts` (`npm test` in `frontend/`).

## Honest limits

- **No error detection.** 99.8% of all three-word combinations decode to some place inside the area, so one wrong word gives a wrong location far away, without any warning. That is why every SnowHelp message also contains the coordinates and a map link: spot words are a backup, not a replacement.
- A misspelt word that is not in the list is caught ("Not in the SnowHelp word list").
- The word list is English only.

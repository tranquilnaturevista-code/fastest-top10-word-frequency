[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/tranquilnaturevista-code/fastest-top10-word-frequency/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/tranquilnaturevista-code/fastest-top10-word-frequency/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

# Fastest Top-10 Word Frequency Sprint in Node

Entry for the make.fun bounty
["Fastest Top-10 Word Frequency Sprint in Node"](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
($2, closes 2026-12-18 02:00 UTC).

`main.ts` (Node.js 22, standard library only) reads the single input
file `/input/<id>.in` — lowercase ASCII words separated by whitespace —
and writes the ten most frequent words to `/output/<id>.out`, one per
line as `<word> <count>`, ordered by count descending and then word
ascending. With fewer than ten distinct words it writes all of them.
Least total CPU time wins among entries that pass every hidden test.

## Approach

The whole input is read once as a raw `Buffer` and scanned byte by
byte — no split, no regular expression, and no string allocated per
word occurrence:

- **Short words (1–3 letters)** are counted directly in a base-27
  indexed `Int32Array`. The first three letters are unrolled, so short
  words never pay for hashing.
- **Longer words** are hashed (djb2-style, mixed with the length)
  while scanning and counted in a custom open-addressing hash table
  over the raw bytes, storing only `(start, length, count)` per
  distinct word in typed arrays. A probe hit always compares the full
  word bytes, so hash collisions can never merge two different words —
  however long they are (the hidden tests hold 3,000-letter words
  sharing a 2,999-letter prefix) and whatever hash they collide under.
  Counts are 32-bit, far past the largest hidden count of 131,074, and
  words like `constructor` need no special casing.
- **Selection** is a bounded top-10 insertion over the distinct words
  only — never a full sort. Ties compare the raw word bytes, with a
  word that begins another coming first, so ties at the 10th place
  keep the lexicographically smallest words wherever they occurred.
- Only the ten answer words are materialised as strings, at the end.

Whitespace of any kind (spaces, tabs, LF, CR, CRLF, runs, leading or
trailing, or none at either end) is handled by the byte scan itself:
a word is exactly a maximal run of bytes `a`–`z`.

## Testing

Verified against all four public examples in the competition kit
(including the 1.37 MB practice test), against a simple reference
implementation on randomised inputs (prose-like frequencies, tens of
thousands of distinct words, all-tied counts, few distinct words with
counts past 65,535, long shared-prefix words, mixed whitespace, empty
and single-word inputs), and benchmarked on inputs shaped like the
hidden tests (0.7–4 MB).

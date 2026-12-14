// Fastest Top-10 Word Frequency Sprint in Node.
//
// Reads the single input file in /input (<id>.in; MAKEFUN_INPUT_DIR
// stands in outside a container), counts the lowercase ASCII words
// (runs of a-z separated by whitespace), and writes the ten most
// frequent to /output/<id>.out as "<word> <count>" lines, ordered by
// count descending then word ascending. Fewer than ten distinct words
// writes all of them. Node standard library only; least CPU wins.
//
// The input is read once as a raw buffer and scanned byte by byte:
// no split, no regex, no per-occurrence string allocation.

const fs = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Counting kernel. Words of up to three letters are counted directly in
// a base-27 indexed array (no hashing, no allocation); longer words go
// into an open-addressing hash table over the raw bytes, storing only
// (start, length, count) per distinct word. A probe hit always compares
// the full word bytes, so hash collisions can never merge two words,
// however long they are or however much prefix they share. No string is
// allocated per occurrence; only the ten answer words are materialised.
let cap = 1 << 14;
while (cap < n >> 4) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap); // start + 1; 0 marks an empty slot
let lens = new Int32Array(cap);
let cnts = new Int32Array(cap);
let usedSlots = new Int32Array(cap);
let usedCount = 0;
let limit = cap * 0.7 | 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldCnts = cnts;
  cap <<= 1;
  mask = cap - 1;
  limit = cap * 0.7 | 0;
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  cnts = new Int32Array(cap);
  usedSlots = new Int32Array(cap);
  usedCount = 0;
  for (let k = 0; k < oldStarts.length; k++) {
    const start1 = oldStarts[k];
    if (!start1) continue;
    const start = start1 - 1, len = oldLens[k];
    let h = 5381;
    for (let j = 0; j < len; j++) h = ((h << 5) + h + buf[start + j]) | 0;
    h ^= len * 2654435761 | 0;
    let idx = h & mask;
    while (starts[idx]) idx = (idx + 1) & mask;
    starts[idx] = start1;
    lens[idx] = len;
    cnts[idx] = oldCnts[k];
    usedSlots[usedCount++] = idx;
  }
}

const directCnt = new Int32Array(19683); // 27^3
const directStart = new Int32Array(19683);
const directLen = new Uint8Array(19683);
const directTouched = [];

let i = 0;
while (i < n) {
  const c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  // Unroll the first three letters: short words never pay for hashing.
  if (i + 1 >= n || buf[i + 1] < 97 || buf[i + 1] > 122) {
    const code = (c - 96) * 729;
    if (directCnt[code] === 0) {
      directTouched.push(code);
      directStart[code] = start;
      directLen[code] = 1;
    }
    directCnt[code]++;
    i += 2; // the word and one separator; the loop skips any more
    continue;
  }
  if (i + 2 >= n || buf[i + 2] < 97 || buf[i + 2] > 122) {
    const code = (c - 96) * 729 + (buf[start + 1] - 96) * 27;
    if (directCnt[code] === 0) {
      directTouched.push(code);
      directStart[code] = start;
      directLen[code] = 2;
    }
    directCnt[code]++;
    i += 3;
    continue;
  }
  if (i + 3 >= n || buf[i + 3] < 97 || buf[i + 3] > 122) {
    const code = (c - 96) * 729 + (buf[start + 1] - 96) * 27 + (buf[start + 2] - 96);
    if (directCnt[code] === 0) {
      directTouched.push(code);
      directStart[code] = start;
      directLen[code] = 3;
    }
    directCnt[code]++;
    i += 4;
    continue;
  }
  // Four letters or more: hash while scanning to the word's end.
  let h = 5381;
  h = ((h << 5) + h + buf[start]) | 0;
  h = ((h << 5) + h + buf[start + 1]) | 0;
  h = ((h << 5) + h + buf[start + 2]) | 0;
  i += 3;
  while (i < n) {
    const b = buf[i];
    if (b < 97 || b > 122) break;
    h = ((h << 5) + h + b) | 0;
    i++;
  }
  const len = i - start;
  h ^= len * 2654435761 | 0;
  let idx = h & mask;
  for (;;) {
    const start1 = starts[idx];
    if (!start1) {
      starts[idx] = start + 1;
      lens[idx] = len;
      cnts[idx] = 1;
      usedSlots[usedCount++] = idx;
      if (usedCount > limit) grow();
      break;
    }
    if (lens[idx] === len) {
      const other = start1 - 1;
      let equal = true;
      for (let k = 0; k < len; k++) {
        if (buf[other + k] !== buf[start + k]) { equal = false; break; }
      }
      if (equal) { cnts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
  i++; // one separator; the loop skips any more
}

// Bounded top-10 selection: count descending, then word bytes ascending
// (a word that begins another comes first). Ties at the 10th count keep
// the lexicographically smallest words, wherever they occurred.
function compareWords(aStart, aLen, bStart, bLen) {
  const m = aLen < bLen ? aLen : bLen;
  for (let k = 0; k < m; k++) {
    const d = buf[aStart + k] - buf[bStart + k];
    if (d) return d;
  }
  return aLen - bLen;
}

const top = []; // [start, length, count], best first
function consider(start, len, count) {
  let j = top.length;
  if (j === 10) {
    const last = top[9];
    if (count < last[2]) return;
    if (count === last[2] && compareWords(start, len, last[0], last[1]) > 0) return;
    j = 9;
  }
  while (j > 0) {
    const prev = top[j - 1];
    if (prev[2] > count) break;
    if (prev[2] === count && compareWords(prev[0], prev[1], start, len) < 0) break;
    top[j] = prev;
    j--;
  }
  top[j] = [start, len, count];
}

for (let k = 0; k < directTouched.length; k++) {
  const code = directTouched[k];
  consider(directStart[code], directLen[code], directCnt[code]);
}
for (let k = 0; k < usedCount; k++) {
  const idx = usedSlots[k];
  consider(starts[idx] - 1, lens[idx], cnts[idx]);
}

let out = '';
for (const [start, len, count] of top) {
  out += buf.toString('latin1', start, start + len) + ' ' + count + '\n';
}
fs.writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);

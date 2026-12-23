/**
 * Fetch authentic KanjiVG SVG stroke paths for all 200 JLPT N4 kanji.
 * Source: https://github.com/KanjiVG/kanjivg (CC BY-SA 3.0)
 * Outputs:
 *   - server/data/kanjiStrokes.json
 *   - client/src/data/kanjiStrokes.json
 */
const fs = require('fs');
const path = require('path');

const lessons1 = require('../data/n4_kanji_lessons_1_10');
const lessons2 = require('../data/n4_kanji_lessons_11_20');
const allKanji = [...lessons1, ...lessons2].flatMap((l) => l.items.map((i) => i.character));
const uniqueKanji = Array.from(new Set(allKanji));

const CONCURRENCY = 10;
const BASE_URL = 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji';

function charToHex(ch) {
  return ch.codePointAt(0).toString(16).padStart(5, '0');
}

function parseKanjiVG(svgText, expectedChar) {
  // Extract only the StrokePaths group (exclude StrokeNumbers)
  const pathsSectionMatch = svgText.match(/<g id="kvg:StrokePaths_[^"]*"[\s\S]*?<\/g>\s*<g id="kvg:StrokeNumbers_/);
  const pathsSection = pathsSectionMatch ? pathsSectionMatch[0] : svgText;

  const strokes = [];
  const pathRegex = /<path[^>]*\bd="([^"]+)"[^>]*\/?>/g;
  let match;
  while ((match = pathRegex.exec(pathsSection)) !== null) {
    strokes.push(match[1].replace(/\s+/g, ' ').trim());
  }

  // Extract stroke number label positions from StrokeNumbers group
  const numbersSectionMatch = svgText.match(/<g id="kvg:StrokeNumbers_[^"]*"[\s\S]*?<\/g>/);
  const numberPositions = [];
  if (numbersSectionMatch) {
    const textRegex = /transform="matrix\([^)]*\s([\d.-]+)\s([\d.-]+)\)"[^>]*>(\d+)<\/text>/g;
    let nm;
    while ((nm = textRegex.exec(numbersSectionMatch[0])) !== null) {
      numberPositions.push({
        n: Number(nm[3]),
        x: Number(Number(nm[1]).toFixed(1)),
        y: Number(Number(nm[2]).toFixed(1)),
      });
    }
  }

  if (strokes.length === 0) {
    throw new Error(`No stroke paths found for ${expectedChar}`);
  }

  return { strokes, numbers: numberPositions };
}

async function fetchOne(ch, retries = 3) {
  const hex = charToHex(ch);
  const url = `${BASE_URL}/${hex}.svg`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const svg = await res.text();
      return parseKanjiVG(svg, ch);
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

async function main() {
  console.log(`Fetching KanjiVG stroke data for ${uniqueKanji.length} kanji...`);
  const result = {};
  const failed = [];
  let completed = 0;

  let index = 0;
  async function worker() {
    while (index < uniqueKanji.length) {
      const i = index++;
      const ch = uniqueKanji[i];
      try {
        result[ch] = await fetchOne(ch);
      } catch (err) {
        failed.push({ ch, error: err.message });
      }
      completed++;
      if (completed % 25 === 0 || completed === uniqueKanji.length) {
        console.log(`Progress: ${completed}/${uniqueKanji.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  if (failed.length > 0) {
    console.error('Failed kanji:', failed);
    process.exitCode = 1;
    return;
  }

  // Preserve deterministic order
  const ordered = {};
  let totalStrokes = 0;
  for (const ch of uniqueKanji) {
    ordered[ch] = result[ch];
    totalStrokes += result[ch].strokes.length;
  }

  const serverOut = path.join(__dirname, '..', 'data', 'kanjiStrokes.json');
  const clientDir = path.join(__dirname, '..', '..', 'client', 'src', 'data');
  fs.mkdirSync(clientDir, { recursive: true });
  const clientOut = path.join(clientDir, 'kanjiStrokes.json');

  const json = JSON.stringify(ordered);
  fs.writeFileSync(serverOut, json, 'utf8');
  fs.writeFileSync(clientOut, json, 'utf8');

  console.log(
    `Saved ${Object.keys(ordered).length} kanji (${totalStrokes} total strokes, ${(json.length / 1024).toFixed(1)} KB) to:\n  - ${serverOut}\n  - ${clientOut}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

// One Formula, Same Face: A Reusable AI Image Recipe
// Gate: /output/entry.txt is UTF-8 text of 1..1000 characters. The
// judge wants one reusable formula that locks a face, a style and a
// light across a set of images: an example character in three scenes,
// a prompt template with named slots, and a quality checklist. This
// program assembles the formula from its locked parts and validates
// every required element, in order, before writing anything out.

import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { dirname } from "node:path";

const MAX_CHARS = 1000;
const MIN_CHARS = 700;

// --- The three locks -------------------------------------------------
// Face lock: concrete, checkable features, not adjectives. Each one
// can be verified in a render at a glance, which is what stops the
// character drifting into a lookalike between scenes.
const FACE_LOCK =
  "LOCK Mara Venn: oval face, eyes one eye-width apart, straight dark brows, small bump on nose bridge, left-higher asymmetric smile, mole below right eye, centre-parted black bob to jaw. Never change bone structure, eye spacing, mole side or hairline.";

// Style + light lock: medium, palette, texture, key and rim light,
// colour temperature and contrast, pinned so a second person (or a
// second run) repeats them exactly.
const STYLE_LIGHT_LOCK =
  "STYLE+LIGHT: matte gouache, dry-brush grain, palette teal/ochre/bone; soft key camera-left 45°, warm 3200K rim from right, low-contrast shadows, no gloss, no beautify, no age change.";

// Template: named slots with defaults. Scene, pose, wardrobe and
// camera may change; the locks are pasted verbatim every time.
const TEMPLATE =
  "TEMPLATE: [FACE LOCK] + [STYLE+LIGHT], scene=[...], pose=[three-quarter, chin level], wardrobe=[...], camera=[50mm eye-level], same face, same light.";

// The same character in three scenes: only scene, wardrobe and action
// move; face and light are stated identical so the lock visibly holds.
const THREE_SCENES =
  "MARA x3: 1) rainy tram stop, yellow coat, holding timetable. 2) bakery counter at dawn, flour on sleeve, laughing. 3) rooftop garden, watering tomatoes, wind in bob. Face and light identical; only scene/pose/wardrobe change.";

// Checklist: yes/no checks a reader runs over a render to catch
// likeness drift, light mismatch and palette creep.
const CHECKLIST =
  "CHECK: mole below right eye? eye spacing held? nose bump there? hairline same? key from left? rim warm? palette teal/ochre/bone? grain visible? Any no = regenerate; never retouch the face.";

const SECTIONS: Array<{ name: string; text: string }> = [
  { name: "face lock", text: FACE_LOCK },
  { name: "style+light lock", text: STYLE_LIGHT_LOCK },
  { name: "template", text: TEMPLATE },
  { name: "three scenes", text: THREE_SCENES },
  { name: "checklist", text: CHECKLIST },
];

const ENTRY = SECTIONS.map((s) => s.text).join("\n");

// Markers that must appear in this order for the formula to read as
// lock -> template -> proof in three scenes -> checklist.
const REQUIRED_IN_ORDER = [
  "LOCK Mara Venn",
  "eye-width apart",
  "mole below right eye",
  "STYLE+LIGHT",
  "matte gouache",
  "3200K",
  "TEMPLATE",
  "scene=[",
  "pose=[",
  "wardrobe=[",
  "camera=[",
  "MARA x3",
  "tram stop",
  "bakery counter",
  "rooftop garden",
  "CHECK:",
  "regenerate",
];

// Vague words that sound like a lock but pin nothing checkable.
const BANNED_VAGUE = [
  "beautiful face",
  "pretty",
  "stunning",
  "high quality",
  "8k",
  "masterpiece",
  "photorealistic",
  "nice lighting",
  "good lighting",
];

interface GateResult {
  ok: boolean;
  problems: string[];
  charCount: number;
  lineCount: number;
}

function countCodePoints(text: string): number {
  let n = 0;
  for (const _ch of text) n += 1;
  return n;
}

function checkLength(text: string, problems: string[]): number {
  const chars = countCodePoints(text);
  if (chars < 1) problems.push("formula is empty; gate needs 1..1000 characters");
  if (chars > MAX_CHARS) {
    problems.push(`formula is ${chars} characters; gate cap is ${MAX_CHARS}`);
  }
  if (chars > 0 && chars < MIN_CHARS) {
    problems.push(`formula is only ${chars} characters; too thin to lock anything`);
  }
  if (!/\S/.test(text)) problems.push("formula is only white space");
  return chars;
}

function checkRequiredOrder(text: string, problems: string[]): void {
  let cursor = -1;
  for (const marker of REQUIRED_IN_ORDER) {
    const at = text.indexOf(marker, cursor + 1);
    if (at === -1) {
      problems.push(`marker "${marker}" missing or out of order`);
      return;
    }
    cursor = at;
  }
}

function checkSections(problems: string[]): number {
  let lines = 0;
  for (const section of SECTIONS) {
    if (section.text.trim().length < 60) {
      problems.push(`section "${section.name}" is too short to pin anything`);
    }
    if (/[\r\n]/.test(section.text)) {
      problems.push(`section "${section.name}" must stay on one line`);
    }
    lines += 1;
  }
  if (lines !== 5) problems.push("formula must have exactly five sections");
  return lines;
}

function checkTemplateSlots(problems: string[]): void {
  // Every slot needs a default or an explicit fill-in marker, so the
  // template is reusable by someone who never saw the example.
  for (const slot of ["scene", "pose", "wardrobe", "camera"]) {
    const pattern = new RegExp(`${slot}=\\[[^\\]]+\\]`);
    if (!pattern.test(TEMPLATE)) {
      problems.push(`template slot "${slot}" has no bracketed default`);
    }
  }
  if (!TEMPLATE.includes("[FACE LOCK]") || !TEMPLATE.includes("[STYLE+LIGHT]")) {
    problems.push("template must paste both locks verbatim");
  }
}

function checkScenesAndChecklist(problems: string[]): void {
  const sceneNumbers = THREE_SCENES.match(/[123]\)/g) ?? [];
  if (sceneNumbers.length !== 3) {
    problems.push("example character must appear in exactly three scenes");
  }
  if (!THREE_SCENES.includes("identical")) {
    problems.push("scenes must state face and light stay identical");
  }
  const questions = CHECKLIST.match(/\?/g) ?? [];
  if (questions.length < 6) {
    problems.push("checklist needs at least six yes/no checks");
  }
  for (const topic of ["mole", "eye spacing", "key from left", "palette"]) {
    if (!CHECKLIST.includes(topic)) {
      problems.push(`checklist does not check "${topic}"`);
    }
  }
}

function checkVagueWords(text: string, problems: string[]): void {
  const lower = text.toLowerCase();
  for (const vague of BANNED_VAGUE) {
    if (lower.includes(vague)) {
      problems.push(`formula uses uncheckable filler "${vague}"`);
    }
  }
}

function checkLockCoverage(problems: string[]): void {
  // Face lock must pin geometry (shape, spacing, nose, hairline) and
  // one asymmetric tell (the mole / smile); style lock must pin both
  // medium and light direction, or drift has nowhere to be caught.
  const faceNeeds = ["oval face", "eye-width", "nose", "hairline", "mole", "smile"];
  for (const need of faceNeeds) {
    if (!FACE_LOCK.includes(need)) problems.push(`face lock does not pin "${need}"`);
  }
  const lightNeeds = ["gouache", "palette", "key", "rim", "3200K", "contrast"];
  for (const need of lightNeeds) {
    if (!STYLE_LIGHT_LOCK.includes(need)) {
      problems.push(`style+light lock does not pin "${need}"`);
    }
  }
  if (!FACE_LOCK.includes("Never change")) {
    problems.push("face lock must state what never changes");
  }
}

function runGate(text: string): GateResult {
  const problems: string[] = [];
  const charCount = checkLength(text, problems);
  checkRequiredOrder(text, problems);
  const lineCount = checkSections(problems);
  checkTemplateSlots(problems);
  checkScenesAndChecklist(problems);
  checkLockCoverage(problems);
  checkVagueWords(text, problems);
  return { ok: problems.length === 0, problems, charCount, lineCount };
}

function writeEntry(text: string): string {
  const out = process.env.ENTRY_OUT ?? "/output/entry.txt";
  mkdirSync(dirname(out), { recursive: true, mode: 0o755 });
  writeFileSync(out, text + "\n", { encoding: "utf8", mode: 0o644 });
  chmodSync(out, 0o644);
  return out;
}

function main(): void {
  const gate = runGate(ENTRY);
  if (!gate.ok) {
    for (const problem of gate.problems) console.error(`gate: ${problem}`);
    process.exit(1);
  }
  const out = writeEntry(ENTRY);
  console.log(
    `wrote ${out}: ${gate.charCount}/${MAX_CHARS} chars, ${gate.lineCount} sections`,
  );
  console.log(ENTRY);
}

main();

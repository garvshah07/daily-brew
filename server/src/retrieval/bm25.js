import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_KB_DIR = path.resolve(__dirname, "../../../kb");

const K1 = 1.5;
const B = 0.75;

const STOPWORDS = new Set([
  "a", "an", "and", "are", "at", "be", "but", "by", "can", "did", "do",
  "does", "for", "from", "had", "has", "have", "i", "if", "in", "is", "it",
  "me", "my", "of", "on", "or", "our", "so", "that", "the", "there", "this",
  "to", "was", "were", "what", "when", "which", "who", "will", "with", "you",
  "your",
]);

// Lightweight coffee & Hinglish keyword expansions applied to queries.
const KEYWORD_EXPANSIONS = {
  arrived: ["delivery", "ship", "status", "orders"],
  arrive: ["delivery", "ship", "status", "orders"],
  where: ["status", "delivery", "ship", "orders"],
  delayed: ["delivery", "ship", "status", "orders"],
  kitne: ["how", "many", "days", "price", "cost", "much"],
  kitna: ["how", "much", "price", "cost", "caffeine", "days"],
  kitni: ["how", "much", "many", "days", "caffeine"],
  din: ["days", "shelf", "life", "storage", "weeks"],
  chalega: ["shelf", "life", "storage", "days", "fresh", "refrigerated", "finish"],
  chalegi: ["shelf", "life", "storage", "days", "fresh", "refrigerated", "finish"],
  rakhe: ["store", "storage", "refrigerated", "fridge", "airtight"],
  rakhna: ["store", "storage", "refrigerated", "fridge", "airtight"],
  fridge: ["refrigerated", "storage"],
  kaise: ["how", "brew", "brewing", "ratio", "water"],
  banaye: ["brew", "brewing", "ratio", "water", "steep"],
  banate: ["brew", "brewing", "ratio", "water", "steep"],
  banta: ["brew", "brewing", "ratio", "steep"],
  daam: ["price", "cost", "mrp"],
  kimat: ["price", "cost", "mrp"],
  rate: ["price", "cost", "mrp"],
  rupay: ["cost", "price", "mrp"],
  rs: ["cost", "price", "mrp"],
  kahan: ["order", "status", "delivery", "ship"],
  pahunchega: ["delivery", "ship", "days", "order"],
  aayega: ["delivery", "ship", "days", "order"],
  wapas: ["return", "returns", "replace", "replaced"],
  toota: ["damaged", "broken", "replaced"],
  kharab: ["damaged", "leaking", "replaced", "storage"],
  dawai: ["medication", "doctor", "health"],
  pregnant: ["pregnancy", "doctor"],
  goli: ["medication", "doctor"],
  sasta: ["discount", "promo", "code", "brew15", "save"],
  chhoot: ["discount", "promo", "code", "off"],
  muft: ["free", "shipping"],
  band: ["cancel", "cancelled"],
  rokna: ["cancel", "cancelled"],
  decaf: ["decaf", "caffeine"],
  caffine: ["caffeine"],
  hazlenut: ["hazelnut"],
  v60: ["v60", "pour", "over"],
  pourover: ["pour", "over", "v60"],
};

/**
 * Lowercase, strip punctuation, and optionally expand Hinglish/coffee query tokens.
 */
export function tokenize(text, expand = false) {
  const rawTokens = (
    String(text || "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) || []
  ).filter((tok) => !STOPWORDS.has(tok));

  if (!expand) {
    return rawTokens;
  }

  const expanded = [];
  for (const token of rawTokens) {
    expanded.push(token);
    const synonyms = KEYWORD_EXPANSIONS[token];
    if (synonyms) {
      expanded.push(...synonyms);
    }
  }
  return expanded;
}

/**
 * Parse id, topic, and text fields from a KB markdown file.
 */
function parseKBFile(filename, raw) {
  let id = filename.replace(/\.md$/i, "");
  let topic = "";
  let text = raw;

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("id:")) {
      id = line.slice(3).trim();
    } else if (line.startsWith("topic:")) {
      topic = line.slice(6).trim();
    } else if (line.startsWith("text:")) {
      text = line.slice(5).trim();
    }
  }

  return { id, topic, text, raw };
}

/**
 * Load all *.md files from kb/ sorted by filename.
 */
export function loadKBEntries(kbDir = DEFAULT_KB_DIR) {
  if (!fs.existsSync(kbDir)) {
    throw new Error(`Knowledge base directory not found: ${kbDir}`);
  }

  const files = fs
    .readdirSync(kbDir)
    .filter((name) => name.endsWith(".md"))
    .sort();

  const entries = [];
  for (const file of files) {
    const fullPath = path.join(kbDir, file);
    const raw = fs.readFileSync(fullPath, "utf-8").trim();
    if (raw) {
      entries.push(parseKBFile(file, raw));
    }
  }
  return entries;
}

class BM25Index {
  constructor(entries) {
    this.entries = entries;
    this.docCount = entries.length;
    this.docTermFreqs = [];
    this.docLengths = [];
    this.df = new Map();

    let totalLength = 0;

    for (const entry of entries) {
      const tokens = tokenize(`${entry.topic} ${entry.text}`, false);
      const tf = new Map();
      for (const token of tokens) {
        tf.set(token, (tf.get(token) || 0) + 1);
      }

      for (const term of tf.keys()) {
        this.df.set(term, (this.df.get(term) || 0) + 1);
      }

      this.docTermFreqs.push(tf);
      this.docLengths.push(tokens.length);
      totalLength += tokens.length;
    }

    this.avgDocLength = this.docCount > 0 ? totalLength / this.docCount : 0;
    this.idf = new Map();

    for (const [term, freq] of this.df.entries()) {
      // Non-negative Okapi BM25 IDF variant suited for small KB corpora
      const value = Math.log(1 + (this.docCount - freq + 0.5) / (freq + 0.5));
      this.idf.set(term, value);
    }
  }

  scoreDocument(docIdx, queryTokens) {
    const tfMap = this.docTermFreqs[docIdx];
    const docLen = this.docLengths[docIdx];
    if (!docLen || this.avgDocLength === 0) {
      return 0;
    }

    let score = 0;
    const normFactor = 1 - B + B * (docLen / this.avgDocLength);

    for (const term of queryTokens) {
      const tf = tfMap.get(term) || 0;
      if (tf === 0) continue;

      const idf = this.idf.get(term) || 0;
      const numerator = tf * (K1 + 1);
      const denominator = tf + K1 * normFactor;
      score += idf * (numerator / denominator);
    }

    return score;
  }

  search(query, topK = 3) {
    const queryTokens = tokenize(query, true);
    if (queryTokens.length === 0 || this.docCount === 0) {
      return [];
    }

    const scored = this.entries.map((entry, idx) => ({
      ...entry,
      score: Number(this.scoreDocument(idx, queryTokens).toFixed(4)),
    }));

    scored.sort((a, b) => b.score - a.score);

    return scored.filter((doc) => doc.score > 0).slice(0, topK);
  }
}

let cachedIndex = null;

export function getBM25Index(kbDir = DEFAULT_KB_DIR) {
  if (!cachedIndex) {
    const entries = loadKBEntries(kbDir);
    cachedIndex = new BM25Index(entries);
    console.log(`[kb] Loaded and indexed ${entries.length} KB entries for BM25 retrieval`);
  }
  return cachedIndex;
}

/**
 * Search the Daily Brew KB and return topK matching documents with BM25 scores.
 */
export function searchKB(query, topK = 3) {
  return getBM25Index().search(query, topK);
}

// Preload and index KB entries at startup when imported by the server.
getBM25Index();

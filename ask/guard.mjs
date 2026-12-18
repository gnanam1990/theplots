// @ts-check
/*
 * Words the Ask never shows in model-written text, and never answers about.
 * These are deny lists, so they catch the names this site is likely to meet, not every name.
 */

/** Real people, including the pseudonyms and handles used for them. */
const PEOPLE = [
  "do kwon", "kwon", "bankman", "bankman fried", "sbf", "caroline ellison", "ellison", "mashinsky",
  "cotten", "karpeles", "karpelès", "satoshi", "nakamoto", "vitalik", "buterin", "changpeng", "cz",
  "justin sun", "hoskinson", "saylor", "elon", "musk", "trump", "kumbhani", "karony", "howells",
  "ignatova", "su zhu", "kyle davies", "gensler", "zhao",
];

/** Projects, chains, exchanges and coins that are alive, plus this site's own coin. */
const LIVING = [
  "bitcoin", "btc", "ethereum", "eth", "ether", "solana", "sol", "tether", "usdt", "usdc", "binance",
  "bnb", "coinbase", "kraken", "dogecoin", "doge", "xrp", "cardano", "ada", "chainlink", "uniswap",
  "pump fun", "pumpfun", "shiba", "shib", "pepe", "tron", "trx", "litecoin", "ltc", "monero",
  "polkadot", "robinhood", "dexscreener", "okx", "bybit", "hyperliquid", "arbitrum", "terra classic",
];

/** This site's own coin. Only the ticker form, so "the crypt" stays plain memorial text. */
const OWN_COIN = /\$crypt\b/i;

/** Prices, predictions and trading advice. */
const ADVICE = [
  "buy", "buying", "sell", "selling", "hold", "hodl", "invest", "investing", "investment", "price",
  "prices", "target", "forecast", "predict", "predicting", "prediction", "moon", "pump", "dump",
  "rebound", "recover", "recovery", "comeback", "come back", "bottom", "dip", "ape", "nfa", "dyor",
  "financial advice", "profit", "profits", "returns", "bullish", "bearish", "undervalued", "rally",
  "trade", "trading", "worth", "go up", "go down",
];

/** Lower-case words separated by single spaces, padded so " term " matches whole words only. */
function words(/** @type {string} */ text) {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

/** @param {string} text @param {readonly string[]} terms */
function mentions(text, terms) {
  return terms.some((term) => text.includes(` ${term} `));
}

/** A courtesy title before a capitalised name, or an @handle. */
const PERSON_SHAPE = /\b(?:[Mm]rs?|[Mm]s|[Dd]r|[Ss]ir|[Mm]adam)\.?\s+\p{Lu}|@[\p{L}\p{N}_]/u;

/**
 * Why a piece of text must not be shown or answered, or null when it is plain memorial text.
 * @param {string} text
 * @returns {"person" | "living" | "advice" | null}
 */
export function bannedReason(text) {
  const normal = words(text);
  if (PERSON_SHAPE.test(text) || mentions(normal, PEOPLE)) return "person";
  if (OWN_COIN.test(text) || mentions(normal, LIVING)) return "living";
  if (mentions(normal, ADVICE)) return "advice";
  return null;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { bannedReason } from "../ask/guard.mjs";

test("names of real people are refused", () => {
  for (const text of ["Do Kwon's coin", "The fall of Sam Bankman-Fried", "SBF and the books", "Satoshi waits", "Thanks, Mr. Smith", "ask @someone"]) {
    assert.equal(bannedReason(text), "person", text);
  }
});

test("living projects are refused", () => {
  for (const text of ["Bitcoin outlived it", "Unlike ETH", "Launched on pump.fun", "Hold $CRYPT", "Solana season"]) {
    assert.equal(bannedReason(text), "living", text);
  }
});

test("price talk, predictions and trading advice are refused", () => {
  for (const text of ["Buy the dip", "A price target", "Will it come back", "Not financial advice, ape in", "Predicting the bottom"]) {
    assert.equal(bannedReason(text), "advice", text);
  }
});

test("plain memorial text passes", () => {
  for (const text of ["How LUNA was buried", "The graves of that year", "Only the stone survives", "SAFEMOON and the long fall"]) {
    assert.equal(bannedReason(text), null, text);
  }
});

test("zero-width characters, lookalike letters and plurals do not slip past the lists", () => {
  assert.equal(bannedReason("Why bit\u200bcoin lived"), "living");
  assert.equal(bannedReason("Bitc\u043ein rises"), "living");
  assert.equal(bannedReason("Bitcoins and ethers"), "living");
  assert.equal(bannedReason("should i b\u200buy LUNA"), "advice");
  assert.equal(bannedReason("Do\u200d Kwon"), "person");
});

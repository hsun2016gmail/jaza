import assert from "node:assert/strict";
import { test } from "node:test";
import { CARD_COLOR, isColor, PALETTES, textOn } from "../../lib/card-colors.ts";
import { cardText, hasReward, isOn, nextReward, pointsText } from "../../lib/loyalty.ts";

test("بطاقة الولاء: الرصيد والمكافأة، والموقوف ما له مكافأة", () => {
  const card = { phone: "966501234567", name: "", stamps: 4, every: 5, value: 2000 };
  assert.equal(cardText(card), "بطاقة الولاء: 4 من 5، والمكافأة خصم حتى 20 ر.س");
  assert.match(cardText({ ...card, stamps: 5 }), /مبروك! لك خصم حتى 20 ر.س/);
  assert.equal(hasReward({ ...card, every: 0 }), false);
});

test("النقاط: المكافآت الجاهزة والجاية، والنص للعميل", () => {
  const card = { phone: "1", name: "", stamps: 9, every: 0, value: 0, points: 40, per: 1000, rewards: [{ id: "a", name: "قهوة", points: 50, value: 1500 }, { id: "b", name: "كيك", points: 90, value: 2500 }] };
  assert.deepEqual([1, 2, 3, 10, 11, 1200].map(pointsText), ["نقطة واحدة", "نقطتان", "3 نقاط", "10 نقاط", "11 نقطة", "1,200 نقطة"]);
  assert.deepEqual([hasReward(card), hasReward({ ...card, points: 50 }), isOn(card), isOn({ every: 0 })], [false, true, true, false]);
  assert.equal(nextReward({ ...card, points: 50 }).name, "كيك");
  assert.equal(cardText(card), "رصيد نقاطك: 40 نقطة، وباقي 10 نقاط على قهوة");
  assert.equal(cardText({ ...card, points: 95 }), "رصيد نقاطك: 95 نقطة. عندك مكافأة جاهزة في زيارتك الجاية");
  assert.equal(cardText({ ...card, rewards: [] }), "رصيد نقاطك: 40 نقطة");
});

test("ألوان البطاقة: الكتابة واضحة على أي لون", () => {
  assert.deepEqual([textOn(CARD_COLOR), textOn("#f3d3d8"), textOn("#ffffff"), textOn("#000000")], ["#ffffff", "#000000", "#000000", "#ffffff"]);
  assert.ok(PALETTES.every(([, a, b]) => isColor(a) && isColor(b)));
  assert.ok(!isColor("red") && !isColor("#FFF"));
});

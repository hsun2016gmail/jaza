import assert from "node:assert/strict";
import { test } from "node:test";
import { cardText, hasReward } from "../../lib/loyalty.ts";

test("بطاقة الولاء: الرصيد والمكافأة، والموقوف ما له مكافأة", () => {
  const card = { phone: "966501234567", name: "", stamps: 4, every: 5, value: 2000 };
  assert.equal(cardText(card), "بطاقة الولاء: 4 من 5، والمكافأة خصم حتى 20 ر.س");
  assert.match(cardText({ ...card, stamps: 5 }), /مبروك! لك خصم حتى 20 ر.س/);
  assert.equal(hasReward({ ...card, every: 0 }), false);
});

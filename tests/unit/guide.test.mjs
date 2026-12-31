import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ACTIVITIES } from "../../lib/activity.ts";
import { guideFor, searchGuide } from "../../lib/guide.ts";

const root = join(import.meta.dirname, "../..");
const sources = ["app", "lib"].flatMap((d) => readdirSync(join(root, d), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && f !== "guide.ts" && !f.includes("support/guide")).map((f) => readFileSync(join(root, d, f), "utf8"))).join("\n");

test("كل اسم زر أو شاشة في الدليل موجود في النظام، وكل رابط له صفحة", () => {
  for (const [activity, words] of Object.entries(ACTIVITIES)) {
    const list = guideFor(words);
    assert.equal(new Set(list.map((a) => a.id)).size, list.length);
    for (const a of list) {
      for (const [, name] of [a.title, ...a.steps, a.note ?? ""].join(" ").matchAll(/«([^»]+)»/g)) {
        // «مكونات المنتجات» اسمها في الشاشة مركّب من كلمة النشاط
        const known = sources.includes(name) || (name.startsWith("مكونات ") && sources.includes(name.slice(7)));
        assert.ok(known, `${activity}/${a.id}: «${name}» مو موجود في النظام`);
      }
      if (a.link) assert.ok(existsSync(join(root, "app/(app)", a.link.href, "page.tsx")), a.link.href);
    }
  }
});

test("البحث يفهم أسئلة الناس بلهجتهم", () => {
  const cafe = guideFor(ACTIVITIES.cafe);
  const cases = {
    "كيف ألغي عملية؟": "void", "ابغى احذف فاتورة غلط": "void", "العميل يبغى يرجع فلوسه": "void", "كيف اضيف منتج جديد": "items", "ابي اغير السعر": "items",
    "حجم كبير وصغير": "sizes", "اضافة حليب بسعر": "sizes", "سعر الفرع الثاني مختلف": "branch-price", "باركود المنيو": "menu", "اضافة كاشير جديد": "cashier",
    "الموظف نسى الباسورد": "password", "كلمة السر": "password", "صلاحيات الموظفين": "permissions", "ما ابي الكاشير يشوف المبيعات": "permissions", "موظف استقال": "stop-user",
    "افتح فرع جديد": "branches", "كم بعت امس": "report", "تقرير اليوم": "report", "كم ربحي هذا الشهر": "profit", "وين اسجل المصاريف": "expense", "ايجار المحل": "rent",
    "راتب ونسبة العامل": "wages", "عطيت العامل سلفه": "advance", "وصلت بضاعة": "stock-move", "ليش المخزون ما ينقص": "recipes", "شاشة الباريستا": "prep",
    "نظام ولاء": "loyalty", "العميل يبغى يستبدل نقاطه": "loyalty-use", "لون البطاقة": "card", "احط شعار المحل": "shop", "فاتورة ضريبية زاتكا": "vat",
    "الطابعة ما تطبع": "receipt", "ارسل الايصال واتساب": "receipt", "النت مقطوع": "offline", "البيع متوقف": "stopped", "انتهى الاشتراك": "stopped",
    "اعطي خصم": "discount", "أقصى خصم للكاشير": "discount-limit", "تطبيق في الآيفون": "install", "اغير اسم المحل": "activity", "كاميرات المراقبة": "camera",
    "كيف ابيع": "sell", "ابغى جوال العميل يرن لما يجهز الطلب": "pager", "بيجر": "pager", "نظام البصمة": "attendance", "تأخير الموظفين": "attendance", "بطلع مشوار وارجع": "attend", "جرد المخزون": "stock-move",
    "ارسل مهمة للموظف": "tasks", "ذكرني ادفع الايجار": "reminders", "العميل عليه دين": "debts", "العميل بيدفع بعدين": "debts",
  };
  const wrong = Object.entries(cases).map(([q, id]) => [q, id, searchGuide(cafe, q).map((a) => a.id)]).filter(([, id, got]) => !got.slice(0, 2).includes(id));
  assert.deepEqual(wrong, []);
  const first = Object.entries(cases).filter(([q, id]) => searchGuide(cafe, q)[0].id === id).length;
  assert.ok(first / Object.keys(cases).length >= 0.85, `الأول الصحيح ${first} من ${Object.keys(cases).length}`);
  for (const none of ["", "؟؟", "كيف", "طيارة", "zzzz"]) assert.deepEqual(searchGuide(cafe, none), [], none);
});

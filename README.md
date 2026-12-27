# كاشير جازة

كاشير لصالونات الحلاقة بأكثر من فرع. Next.js وTypeScript وTailwind وSupabase.

## التشغيل

يحتاج Node.js 22 أو أحدث.

```bash
npm install
npm run dev
```

ثم افتح http://localhost:3000

## الفحص

```bash
npm run lint
npm run typecheck
npm run build
npm run test:e2e   # بعد البناء. أول مرة: npx playwright install chromium
```

## مراحل العمل

- [x] 1. الأساس: مشروع عربي RTL للجوال
- [ ] 2. قاعدة البيانات وصلاحيات RLS
- [ ] 3. الدخول بدور المالك والكاشير
- [ ] 4. إدارة الفروع والخدمات والأسعار والحلاقين والكاشيرات
- [ ] 5. شاشة البيع والإيصال
- [ ] 6. إلغاء العملية بسبب
- [ ] 7. التقرير اليومي
- [ ] 8. تطبيق PWA واختبار كامل

## ملاحظة

`login.html` ومجلد `src` من النسخة القديمة، ولا يستخدمهما هذا التطبيق.

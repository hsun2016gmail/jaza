# كاشير جازة

كاشير لصالونات الحلاقة بأكثر من فرع. Next.js وTypeScript وTailwind وSupabase.

## التشغيل

يحتاج Node.js 22 أو أحدث.

```bash
npm install
cp .env.example .env.local   # ثم عبّي القيم من مشروع Supabase
npm run dev
```

ثم افتح http://localhost:3000

## الفحص

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:db    # قاعدة البيانات والصلاحيات، بدون أي تجهيز
npm run build
npm run test:e2e   # بعد البناء، ويحتاج Supabase المحلي: tests/stack/README.md
```

## مراحل العمل

- [x] 1. الأساس: مشروع عربي RTL للجوال
- [x] 2. قاعدة البيانات وصلاحيات RLS
- [x] 3. الدخول بدور المالك والكاشير
- [x] 4. إدارة الفروع والخدمات والأسعار والحلاقين والكاشيرات
- [x] 5. شاشة البيع والإيصال
- [x] 6. إلغاء العملية بسبب
- [x] 7. التقرير اليومي
- [x] 8. تطبيق PWA واختبار كامل

## ملاحظة

`login.html` ومجلد `src` من النسخة القديمة، ولا يستخدمهما هذا التطبيق.

## قاعدة البيانات

كل الجداول والصلاحيات في `supabase/migrations`. لتجهيز مشروع Supabase **جديد وفارغ**:

1. افتح SQL Editor، والصق محتوى ملف `supabase/migrations/20261228000000_init.sql` وشغّله مرة واحدة.
2. من Authentication ثم Users أنشئ حساب المالك بالبريد وكلمة مرور.
3. ارجع إلى SQL Editor وشغّل، بعد تغيير القيم:

```sql
select private.setup_organization(
  'البريد', 'اسم الصالون', 'اسم المالك', array['الفرع الأول', 'الفرع الثاني']
);
```

4. من Authentication ثم Sign In / Providers أوقف **Allow new users to sign up**، فما ينشئ أحد حساباً بنفسه.
5. شغّل `supabase/migrations/20261228100000_subscribers.sql`. مالك الصالون الوحيد الموجود وقتها يصير مدير النظام، وتظهر له شاشة «المشتركون» لإضافة صالونات ثانية بفترة تجربة.
6. شغّل `supabase/migrations/20261228200000_signup.sql` لتفعيل التسجيل الذاتي من صفحة `/signup`. رقم واتساب خدمة العملاء في `lib/contact.ts`.
7. شغّل `supabase/migrations/20261228300000_accounts.sql` لتفعيل «الحسابات»: المصاريف والإيجار ورواتب العمال ونسبهم وصافي الشهر.
8. شغّل `supabase/migrations/20261228400000_review.sql` لتفعيل علامة «راجعتها» واسم كاميرا كل فرع في قائمة المراجعة.
9. شغّل `supabase/migrations/20261229000000_services.sql` لتفعيل نشاط المنشأة والخصم والبيع بدون تحديد الموظف. الكلمات لكل نشاط في `lib/activity.ts`.
10. شغّل `supabase/migrations/20261229100000_options.sql` لتفعيل التصنيفات والأنواع والإضافات ورقم الطلب اليومي.
11. شغّل `supabase/migrations/20261229200000_loyalty.sql` لتفعيل نظام الولاء. إذا أعدت تشغيل الملفين 9 أو 10 بعده، أعد تشغيله بعدهما.
12. شغّل `supabase/migrations/20261230000000_permissions.sql` للأدوار والصلاحيات. وإذا أعدت تشغيل ملف أقدم، أعد هذا بعده.
13. شغّل `supabase/migrations/20261230100000_shop.sql` للشعار وبيانات المحل ونسخة الإيصال الرقمية.
14. شغّل `supabase/migrations/20261231000000_stock.sql` للمخزون والصور.
15. شغّل `supabase/migrations/20261231100000_menu.sql` للمنيو الرقمي.
16. شغّل `supabase/migrations/20270101000000_prep.sql` لشاشة التحضير.
17. شغّل `supabase/migrations/20270101100000_hq.sql` لإدارة الشركة JAZA HQ ومشاكل المشتركين.
18. شغّل `supabase/migrations/20270102000000_marketers.sql` للتسويق بالعمولة.
19. شغّل `supabase/migrations/20270103000000_points.sql` للولاء بالنقاط والمكافآت.
20. شغّل `supabase/migrations/20270104000000_tickets.sql` لتذاكر الدعم. إذا أعدت تشغيل ملف JAZA HQ، أعد هذا بعده.
21. شغّل `supabase/migrations/20270105000000_push.sql` لإشعارات الجوال لإدارة جازة. التفعيل من صفحة JAZA HQ، وفي الآيفون بعد إضافة جازة للشاشة الرئيسية.
22. شغّل `supabase/migrations/20270106000000_errors.sql` لسجل الأخطاء اللي يظهر جنب تذكرة المشترك.
23. شغّل `supabase/migrations/20270107000000_pager.sql` لبيجر العملاء. التفعيل من شاشة التحضير.
24. شغّل `supabase/migrations/20270108000000_attendance.sql` للحضور والانصراف. موقع كل فرع من شاشة تعديل الفرع.
25. شغّل `supabase/migrations/20270109000000_attendance_place.sql` عشان يظهر للمالك مكان كل تسجيل والمحاولات من خارج الفرع. إذا أعدت تشغيل الملف 24، أعد هذا والملف 26 بعده.
26. شغّل `supabase/migrations/20270110000000_attendance_breaks.sql` لزر «طالع مؤقتاً».
27. شغّل `supabase/migrations/20270111000000_plans.sql` لباقات الاشتراك. الأسعار في `lib/plans.ts`. إذا أعدت تشغيل ملف المخزون `20261231000000`، أعد هذا بعده.
28. شغّل `supabase/migrations/20270112000000_sheets.sql` لورقة اليومية. تشتغل لمنشأة مالك النظام فقط. قراءة الصورة تحتاج `ANTHROPIC_API_KEY`، وبدونه تنكتب المبالغ باليد.
29. شغّل `supabase/migrations/20270113000000_sheet_whatsapp.sql` لاستقبال الورقة من واتساب. يحتاج `WHATSAPP_TOKEN` و`WHATSAPP_APP_SECRET` و`WHATSAPP_VERIFY_TOKEN`، ورابط الاستقبال في تطبيق Meta هو `/whatsapp` مع الاشتراك في `messages`.
30. شغّل `supabase/migrations/20270114000000_forgot_password.sql` لـ«نسيت كلمة المرور». الطلب يوصل لمالك النظام في JAZA HQ، ومع `RESEND_API_KEY` و`EMAIL_FROM` ينرسل الرابط بالبريد لحاله.
31. شغّل `supabase/migrations/20270115000000_tasks_debts.sql` للمهام والتذكيرات وديون العملاء وسجل العمليات. التذكير بالوقت يحتاج `pg_cron` و`pg_net` والملف يفعّلهما في Supabase، وعنوان الموقع ينحفظ لحاله مع أول تذكير. إذا أعدت تشغيل ملف الإشعارات 21، أعد هذا بعده.

دليل الاستخدام في `lib/guide.ts`. إذا غيّرت اسم زر أو شاشة، غيّره هناك، والاختبار ينبهك إذا نسيت.

## النشر للتجربة على Netlify

الإعدادات في `netlify.toml`. الفرع `cashier-mvp`، والمتغيرات الثلاثة من `.env.example` تنضاف في إعدادات الموقع هناك، ولا تنكتب في المستودع.

# Supabase محلي للاختبار

يشغّل خدمة الدخول وواجهة البيانات الرسميتين من Supabase على PostgreSQL محلي، بدون Docker وبدون لمس أي مشروع حقيقي. لينكس x86-64 فقط.

يحتاج PostgreSQL 16 أو أحدث، ومجلداً فيه محتوى هذين الملفين:

- `auth-v2.200.0-x86.tar.gz` من https://github.com/supabase/auth/releases
- `postgrest-v16.8-linux-static-x86-64.tar.xz` من https://github.com/PostgREST/postgrest/releases

```bash
STACK_BIN=/path/to/bin npm run stack   # يبقى شغالاً، وCtrl+C يوقفه
npm run build && npm run test:e2e      # في نافذة ثانية
```

كل تشغيل يبدأ بقاعدة جديدة وحسابات تجريبية، كلمة مرورها كلها `jaza-test-1`.

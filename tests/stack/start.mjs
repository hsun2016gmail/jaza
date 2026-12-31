// انظر README.md في نفس المجلد.
import { execFileSync, spawn } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { chownSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BIN = process.env.STACK_BIN;
if (!BIN) throw new Error("STACK_BIN ناقص. انظر tests/stack/README.md");
const PG = process.env.PG_BIN ?? execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim();
const [GATEWAY, DB, AUTH, REST] = [54321, 54322, 54323, 54324];
const KEY = "sb_publishable_local";
const SECRET = "sb_secret_local"; // محلي فقط، ما يفتح أي مشروع حقيقي
const PASSWORD = "jaza-test-1";
const DELAY = Number(process.env.STACK_DELAY ?? 0); // تأخير كل طلب بالملي ثانية، لقياس السرعة

const dir = mkdtempSync(join(tmpdir(), "jaza-stack-"));
const root = process.getuid() === 0; // PostgreSQL يرفض التشغيل بحساب root
const user = root ? { uid: +execFileSync("id", ["-u", "postgres"]), gid: +execFileSync("id", ["-g", "postgres"]) } : {};
if (root) chownSync(dir, user.uid, user.gid);

const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children.reverse()) c.kill("SIGINT");
  setTimeout(() => {
    rmSync(dir, { recursive: true, force: true });
    process.exit(code);
  }, 1000);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
function run(name, cmd, args, options = {}) {
  const c = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
  let log = "";
  for (const s of [c.stdout, c.stderr]) s.on("data", (d) => (log = (log + d).slice(-3000)));
  c.on("exit", (code) => {
    if (!stopping) {
      console.error(`${name} توقف (${code})\n${log}`);
      stop(1);
    }
  });
  children.push(c);
}
async function until(name, check) {
  for (let i = 0; i < 100; i++) {
    if (await Promise.resolve().then(check).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${name} ما اشتغل`);
}
const sql = (...args) =>
  execFileSync(join(PG, "psql"), ["-h", "127.0.0.1", "-p", DB, "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** بديل محلي لخدمة البريد: يحفظ الرسائل، ويفشل مع nomail عشان نختبر البديل. */
const mails = [];
function email(req, res) {
  if (req.method === "GET") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(mails));
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    const mail = JSON.parse(body);
    const ok = req.headers.authorization === "Bearer local" && !mail.to[0].includes("nomail");
    if (ok) mails.push(mail);
    res.writeHead(ok ? 200 : 422).end("{}");
  });
}

/** بديل محلي لخادم واتساب: صورة ثابتة، ويحفظ الردود عشان الاختبار يقرأها من /graph/sent. */
const sent = [];
function whatsapp(req, res) {
  const json = (o) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));
  if (req.url === "/graph/sent") return json(sent);
  if (req.headers.authorization !== "Bearer local") return res.writeHead(401).end();
  if (req.url === "/graph/file") return res.writeHead(200, { "content-type": "image/jpeg" }).end(Buffer.from("/9j/4AAQSkZJRg==", "base64"));
  if (req.method === "GET") return json({ url: `http://localhost:${GATEWAY}/graph/file`, mime_type: "image/jpeg", file_size: 10 });
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => (sent.push(JSON.parse(body)), json({ messages: [{ id: "wamid.reply" }] })));
}

/** رد ثابت بدل Claude لاختبار ورقة اليومية: ورقة حقيقية فيها 9 شبكة وواحد كاش. */
function sheetReply({ messages }) {
  const { source } = messages[0].content.find((c) => c.type === "image");
  const jpeg = source.media_type === "image/jpeg" && source.data.startsWith("/9j/");
  const read = {
    amounts: [10, 15, 15, 55, 25, 15, 40, 25, 30].map((amount) => ({ amount, payment: "card", sure: amount !== 55 })).concat({ amount: 15, payment: "cash", sure: true }),
    written_total: 245,
    terminal: { total: 230, count: 9 },
  };
  return { id: "msg_local", type: "message", role: "assistant", model: "local", stop_reason: jpeg ? "end_turn" : "refusal", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify(read) }] };
}

try {
  execFileSync(join(PG, "initdb"), ["-D", join(dir, "db"), "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C"], { ...user, stdio: "ignore" });
  run("postgres", join(PG, "postgres"), ["-D", join(dir, "db"), "-p", String(DB), "-k", dir, "-h", "127.0.0.1"], user);
  await until("postgres", () => sql("-c", "select 1") === "1");
  sql("-c", `
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
    create role supabase_auth_admin login createrole; alter role supabase_auth_admin set search_path = auth;
    create schema auth authorization supabase_auth_admin; grant create on database postgres to supabase_auth_admin;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);

  // مفتاح توقيع غير متماثل، مثل مشاريع Supabase الجديدة
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const meta = { kid: "local", alg: "ES256", use: "sig" };
  writeFileSync(join(dir, "jwks.json"), JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), ...meta }] }));

  run("auth", join(BIN, "auth"), [], {
    cwd: BIN,
    env: {
      PATH: process.env.PATH,
      PORT: String(AUTH),
      GOTRUE_API_HOST: "127.0.0.1",
      GOTRUE_DB_DRIVER: "postgres",
      GOTRUE_DB_MIGRATIONS_PATH: join(BIN, "migrations"),
      DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${DB}/postgres?sslmode=disable`,
      API_EXTERNAL_URL: `http://localhost:${GATEWAY}/auth/v1`,
      GOTRUE_SITE_URL: "http://localhost:3100",
      GOTRUE_JWT_SECRET: "local-only-secret-local-only-secret",
      GOTRUE_JWT_KEYS: JSON.stringify([{ ...privateKey.export({ format: "jwk" }), ...meta, use: undefined, key_ops: ["sign", "verify"] }]),
      GOTRUE_JWT_AUD: "authenticated",
      GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
      GOTRUE_JWT_EXP: process.env.JWT_EXP ?? "3600",
      // نفس الوضع الافتراضي في Supabase: طلبان متزامنان ما يقطعون الجلسة
      GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED: "true",
      GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL: "10",
      GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
      GOTRUE_MAILER_AUTOCONFIRM: "true",
    },
  });
  await until("auth", async () => (await fetch(`http://127.0.0.1:${AUTH}/health`)).ok);

  const migrations = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));
  for (const f of readdirSync(migrations).sort()) sql("-f", join(migrations, f));

  run("postgrest", join(BIN, "postgrest"), [], {
    env: {
      PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${DB}/postgres`,
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_DB_MAX_ROWS: "1000", // نفس الوضع الافتراضي في Supabase
      PGRST_JWT_SECRET: readFileSync(join(dir, "jwks.json"), "utf8"),
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(REST),
    },
  });
  await until("postgrest", async () => (await fetch(`http://127.0.0.1:${REST}/`)).status < 500);

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const claims = `${b64({ alg: "ES256", kid: "local", typ: "JWT" })}.${b64({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 86400 })}`;
  const service = `${claims}.${sign("sha256", Buffer.from(claims), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;

  // بوابة بنفس روابط Supabase: ترفض أي طلب بدون مفتاح، وتعطي المفتاح السري دور service_role
  http
    .createServer((req, res) => {
      if (req.url.startsWith("/emails")) return email(req, res);
      if (req.url.startsWith("/graph/")) return whatsapp(req, res);
      if (req.url.startsWith("/v1/messages")) {
        let body = "";
        req.on("data", (d) => (body += d));
        return req.on("end", () => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(sheetReply(JSON.parse(body)))));
      }
      const m = req.url.match(/^\/(auth|rest)\/v1(\/.*)$/);
      const open = m && m[2].startsWith("/.well-known/");
      if (!m || (!open && req.method !== "OPTIONS" && ![KEY, SECRET].includes(req.headers.apikey))) return res.writeHead(401).end();
      const headers = { ...req.headers };
      if (headers.authorization === `Bearer ${KEY}`) delete headers.authorization;
      if (headers.apikey === SECRET) headers.authorization = `Bearer ${service}`;
      const up = http.request({ host: "127.0.0.1", port: m[1] === "auth" ? AUTH : REST, path: m[2], method: req.method, headers }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      up.on("error", () => res.writeHead(502).end());
      setTimeout(() => req.pipe(up), DELAY);
    })
    .listen(GATEWAY, "127.0.0.1");

  for (const name of ["owner", "cashier1", "cashier2", "stopped", "stranger", "other"]) {
    const r = await fetch(`http://127.0.0.1:${AUTH}/signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: `${name}@example.com`, password: PASSWORD }),
    });
    if (!r.ok) throw new Error(`إنشاء ${name}: ${r.status} ${await r.text()}`);
  }
  sql("-c", `
    select private.setup_organization('owner@example.com', 'صالون التجربة', 'أبو فهد', array['فرع العليا', 'فرع النرجس']);
    select private.setup_organization('other@example.com', 'صالون آخر', 'مالك آخر', array['فرعهم']);
    insert into private.platform_admins select id from auth.users where email = 'owner@example.com';
    insert into public.profiles (user_id, org_id, role, branch_id, name, active)
    select u.id, b.org_id, 'cashier', b.id, v.name, v.active
    from (values ('cashier1', 'فرع العليا', 'سالم', true), ('cashier2', 'فرع النرجس', 'ماجد', true), ('stopped', 'فرع العليا', 'موقوف', false)) v (login, branch, name, active)
    join auth.users u on u.email = v.login || '@example.com'
    join public.branches b on b.name = v.branch;
    insert into public.services (org_id, name, price)
    select o.id, v.name, v.price from public.organizations o, (values ('قص شعر', 4000), ('ذقن', 2500), ('صبغة', 8000)) v (name, price)
    where o.name = 'صالون التجربة';
    insert into public.branch_service_prices (branch_id, service_id, org_id, price)
    select b.id, s.id, s.org_id, 5000 from public.services s join public.branches b using (org_id)
    where s.name = 'قص شعر' and b.name = 'فرع النرجس';
    insert into public.barbers (org_id, branch_id, name)
    select b.org_id, b.id, v.name from (values ('فرع العليا', 'خالد'), ('فرع العليا', 'ياسر'), ('فرع النرجس', 'رامي')) v (branch, name)
    join public.branches b on b.name = v.branch;
    -- عملية قديمة: يومها انتهى، فما يقدر الكاشير يلغيها
    insert into public.sales (id, org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, request_id, created_at)
    select '00000000-0000-4000-8000-000000000001', b.org_id, b.id, b.name, 1, m.id, m.name, p.user_id, p.name, 'cash', 4000,
      private.business_day(b.org_id, now() - interval '2 days'), gen_random_uuid(), now() - interval '2 days'
    from public.branches b join public.barbers m on m.branch_id = b.id and m.name = 'خالد'
    join public.profiles p on p.branch_id = b.id and p.name = 'سالم';
    insert into public.sale_items select '00000000-0000-4000-8000-000000000001', id, name, 4000, 1 from public.services
    where name = 'قص شعر';
    update public.branches set next_receipt_no = 2 where name = 'فرع العليا';

    -- 15 يناير 2026: يوم ثابت لاختبار أرقام التقرير
    insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total,
      business_day, request_id, created_at, voided_at, voided_by, voided_by_name, void_reason)
    select b.org_id, b.id, b.name, 900000 + v.no, m.id, m.name, p.user_id, p.name, v.payment::public.payment_method, v.total,
      private.business_day(b.org_id, v.at::timestamptz), gen_random_uuid(), v.at::timestamptz,
      case when v.reason is not null then v.at::timestamptz end, case when v.reason is not null then p.user_id end,
      case when v.reason is not null then p.name end, v.reason
    from (values
      (1, 'خالد', 'cash', 4000, '2026-01-15 17:00+03', null),
      (2, 'خالد', 'card', 6500, '2026-01-15 18:00+03', null),
      (3, 'ياسر', 'transfer', 2550, '2026-01-16 01:30+03', null), -- بعد منتصف الليل، من نفس يوم العمل
      (4, 'ياسر', 'cash', 70000, '2026-01-15 19:00+03', 'خطأ في المبلغ'),
      (5, 'رامي', 'cash', 5000, '2026-01-15 20:00+03', null),
      (6, 'خالد', 'cash', 11100, '2026-01-16 05:30+03', null) -- يوم العمل التالي
    ) v (no, barber, payment, total, at, reason)
    join public.barbers m on m.name = v.barber join public.branches b on b.id = m.branch_id
    join public.profiles p on p.branch_id = b.id and p.active;

    -- 20 يناير 2026: يوم فيه أكثر من حد الأسطر لكل طلب
    insert into public.barbers (org_id, branch_id, name) select org_id, id, 'حلاقهم' from public.branches where name = 'فرعهم';
    insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, request_id, created_at)
    select b.org_id, b.id, b.name, n, m.id, m.name, p.user_id, p.name, 'cash', 1000, '2026-01-20', gen_random_uuid(), '2026-01-20 18:00+03'
    from generate_series(1, 1234) n, public.branches b join public.barbers m on m.branch_id = b.id
    join public.profiles p on p.org_id = b.org_id and p.role = 'owner' where b.name = 'فرعهم';
    update public.branches set next_receipt_no = 1235 where name = 'فرعهم';`);

  console.log(`Supabase المحلي جاهز
SUPABASE_URL=http://localhost:${GATEWAY}
SUPABASE_PUBLISHABLE_KEY=${KEY}
SUPABASE_SECRET_KEY=${SECRET}`);
} catch (e) {
  console.error(e.stderr?.toString() || e);
  stop(1);
}

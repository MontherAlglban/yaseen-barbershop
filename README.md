# YASEEN BARBERSHOP — Final

مشروع حلاق ياسين: موقع عربي/عبري + حجز حقيقي + لوحة إدارة كاملة + Supabase + Express + Vercel.

## أهم الميزات

- تصميم أسود/ذهبي قريب جدًا من التصميم المرجعي.
- شعار وصور محلية مأخوذة من الصورة المرجعية التي قدمها صاحب المشروع.
- عربي / עברית.
- الخدمات والأسعار ديناميكية من قاعدة البيانات.
- حجز مواعيد متاح فقط في أيام وساعات العمل.
- الأوقات المحجوزة تختفي تلقائيًا.
- منع Double Booking بواسطة unique index في PostgreSQL.
- التوقيت يعتمد على Asia/Jerusalem.
- WhatsApp يفتح بعد نجاح الحجز.
- Google Maps يعمل باستخدام maps_query بدون API key.
- `/admin` لوحة إدارة مستقلة.
- الإدارة: حجوزات، خدمات، أسعار، أيام وساعات العمل، معرض الصور، بيانات الموقع.
- رفع صور جديد من لوحة الإدارة إلى Supabase Storage.

## 1) إعداد Supabase

1. أنشئ Project جديدًا في Supabase.
2. افتح SQL Editor.
3. افتح `supabase/schema.sql` من هذا المشروع وانسخ الملف كاملًا إلى SQL Editor ثم Run.
4. من Project Settings / API Keys احصل على:
   - Project URL
   - Secret key (`sb_secret_...`)
5. لا تضع المفتاح السري في أي ملف داخل `public`.

## 2) إعداد كلمة مرور الإدارة

بعد `npm install` شغّل:

```bash
npm run hash-admin -- "ضع-كلمة-مرور-قوية-هنا"
```

انسخ الـ hash الناتج.

## 3) Environment Variables

أنشئ `.env` محليًا (أو أضفها في Vercel):

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=sb_secret_xxx
ADMIN_EMAIL=admin@yaseen.local
ADMIN_PASSWORD_HASH=$2b$12$...
ADMIN_SESSION_SECRET=ضع-نص-عشوائي-طويل-جداً-أكثر-من-32-حرف
NODE_ENV=development
```

## 4) التشغيل محليًا

```bash
npm install
npm start
```

الموقع:
`http://localhost:3000`

الإدارة:
`http://localhost:3000/admin`

اختبار السيرفر:
`http://localhost:3000/api/health`

## 5) النشر على Vercel

### عبر GitHub

1. أنشئ Repository جديدًا في GitHub.
2. ارفع **محتويات هذا المجلد نفسه** بحيث يكون `package.json` و `server.js` في جذر Repository.
3. في Vercel اختر **Add New → Project → Import Git Repository**.
4. اختر Repository.
5. Vercel يكتشف Express تلقائيًا.
6. في `Project → Settings → Environment Variables` أضف:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `ADMIN_EMAIL`
   - `ADMIN_PASSWORD_HASH`
   - `ADMIN_SESSION_SECRET`
   - `NODE_ENV=production`
7. اضغط Deploy أو Redeploy.

### ملاحظات مهمة

- لا ترفع `.env` إلى GitHub.
- `SUPABASE_SECRET_KEY` يجب أن يبقى في Backend فقط.
- الصور الموجودة داخل `public/assets` تعمل مباشرة على Vercel CDN.
- `public/admin/index.html` تفتح على `/admin`.
- Express موجود في `server.js` ويُصدَّر بـ `module.exports = app`، وهو الشكل المدعوم في Vercel.
- لا يوجد تخزين حجوزات في JSON، لذلك لا توجد مشكلة فقد البيانات على Vercel.

## حساب الإدارة

أنت تحدد البريد من `ADMIN_EMAIL` وكلمة المرور من hash الذي تنشئه بنفسك؛ لا توجد كلمة مرور افتراضية داخل الكود.

## إدارة الموقع

من `/admin` تستطيع:
- رؤية الإحصائيات.
- رؤية/فلترة الحجوزات.
- إلغاء/إكمال/حذف الحجز.
- إضافة موعد يدوي.
- إضافة خدمة جديدة وتعديل السعر.
- تعطيل أو حذف خدمة.
- فتح/إغلاق أي يوم.
- تحديد ساعات العمل ومدة الـ slot.
- رفع صورة للمعرض أو إضافة رابط صورة.
- إخفاء/حذف الصور.
- تعديل WhatsApp والعنوان وGoogle Maps وInstagram والنصوص.


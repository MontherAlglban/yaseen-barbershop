# YASEEN BARBERSHOP

موقع احترافي لإدارة محل حلاقة رجالية باسم **YASEEN BARBERSHOP**، مبني باستخدام JavaScript وNode.js وExpress، مع قاعدة بيانات Supabase ولوحة إدارة كاملة، ومجهز للنشر على Vercel.

المشروع يدعم اللغة العربية والعبرية، ويحتوي على نظام حجز مواعيد فعلي، إدارة الخدمات والأسعار، معرض صور، أيام وساعات العمل، WhatsApp، Google Maps، ولوحة تحكم منفصلة للمدير.

---

## ✨ Features

### الموقع الرئيسي

* تصميم Dark / Gold احترافي.
* Responsive على الكمبيوتر والتابلت والهاتف.
* دعم:

  * العربية
  * العبرية
* تغيير اللغة مباشرة من الموقع.
* عرض الخدمات والأسعار من قاعدة البيانات.
* معرض صور للحلاقة الرجالية والأطفال والمحل.
* فلترة الصور حسب النوع.
* دعم Google Maps.
* زر WhatsApp مباشر.
* نظام حجز مواعيد حقيقي.

---

## 📅 Booking System

نظام الحجز يعمل من خلال Backend وقاعدة بيانات Supabase.

المستخدم يستطيع اختيار:

* الاسم
* رقم الهاتف
* الخدمة
* التاريخ
* الوقت

المواعيد تعتمد على أيام وساعات العمل التي يحددها المدير.

مثال:

```text
10:00
10:30
11:00
11:30
12:00
...
16:30
```

عند حجز موعد:

1. يتم التحقق من الخدمة.
2. يتم التحقق من اليوم.
3. يتم التحقق من ساعات العمل.
4. يتم التأكد أن الموعد غير محجوز.
5. يتم حفظ الحجز في Supabase.
6. الموعد المحجوز يختفي من قائمة المواعيد المتاحة.
7. يتم فتح WhatsApp مع تفاصيل الحجز.

يوجد أيضًا حماية على مستوى PostgreSQL لمنع **Double Booking** لنفس التاريخ والوقت.

---

## 🧑‍💼 Admin Dashboard

لوحة الإدارة موجودة على:

```text
/admin
```

مثال بعد النشر:

```text
https://your-project.vercel.app/admin
```

المدير يستطيع إدارة المشروع بالكامل.

### إدارة الحجوزات

* مشاهدة جميع الحجوزات.
* فلترة حسب التاريخ.
* فلترة حسب الحالة.
* إضافة موعد يدوي.
* إلغاء موعد.
* تحديد الموعد كمكتمل.
* تحديد العميل كـ No Show.
* حذف حجز.

### إدارة الخدمات

المدير يستطيع:

* إضافة خدمة جديدة.
* تعديل اسم الخدمة.
* تعديل الاسم بالعربية.
* تعديل الاسم بالعبرية.
* تغيير السعر.
* تغيير مدة الخدمة.
* تفعيل الخدمة.
* تعطيل الخدمة.
* حذف الخدمة إذا لم تكن مرتبطة بحجوزات.

### إدارة أيام العمل

المدير يستطيع:

* فتح أو إغلاق أي يوم.
* تحديد وقت بداية العمل.
* تحديد وقت نهاية العمل.
* تغيير مدة كل موعد.

مثال:

```text
الأحد      10:00 - 17:00
الاثنين    10:00 - 17:00
الثلاثاء   10:00 - 17:00
الأربعاء   10:00 - 17:00
الخميس     10:00 - 17:00
الجمعة     مغلق
السبت      مغلق
```

### إدارة معرض الصور

* رفع صورة من الجهاز.
* إضافة صورة من رابط.
* تصنيف الصور:

  * Adult
  * Kids
  * Shop
* إخفاء صورة.
* إظهار صورة.
* حذف صورة.
* تخزين الصور المرفوعة في Supabase Storage.

### إدارة بيانات الموقع

يمكن تعديل:

* اسم المحل.
* النص الرئيسي.
* WhatsApp.
* رقم الهاتف.
* الموقع.
* Google Maps.
* Instagram.
* النصوص العربية.
* النصوص العبرية.

---

## 🛠 Technologies

### Frontend

* HTML5
* CSS3
* Vanilla JavaScript

### Backend

* Node.js
* Express.js

### Database

* PostgreSQL
* Supabase

### Authentication

* bcrypt
* JWT
* HttpOnly Cookies

### Security

* Helmet
* Supabase Row Level Security
* Environment Variables
* Server-side validation
* PostgreSQL Unique Index لمنع Double Booking

### Deployment

* GitHub
* Vercel
* Supabase

---

## 📂 Project Structure

```text
yaseen-barbershop/
│
├── public/
│   │
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   │
│   ├── assets/
│   │   ├── yaseen-logo.jpg
│   │   ├── hero-barbershop.jpg
│   │   └── gallery/
│   │
│   └── admin/
│       ├── index.html
│       ├── admin.css
│       └── admin.js
│
├── scripts/
│   └── hash-admin.js
│
├── supabase/
│   └── schema.sql
│
├── server.js
├── package.json
├── vercel.json
├── .env.example
├── .gitignore
└── README.md
```

---

## 🚀 Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/yaseen-barbershop.git
```

Enter the project:

```bash
cd yaseen-barbershop
```

Install dependencies:

```bash
npm install
```

---

## 🗄 Supabase Setup

Create a new Supabase project.

Then open:

```text
SQL Editor
```

Open the file:

```text
supabase/schema.sql
```

Copy all the SQL code and run it inside Supabase SQL Editor.

The script creates:

```text
services
working_days
site_settings
gallery
bookings
```

It also creates the Gallery Storage bucket and the database protection required to prevent duplicate appointments.

---

## 🔐 Environment Variables

Create a `.env` file locally.

Do **not** upload `.env` to GitHub.

Example:

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co

SUPABASE_SECRET_KEY=YOUR_SUPABASE_SECRET_KEY

ADMIN_EMAIL=admin@yaseen.local

ADMIN_PASSWORD_HASH=YOUR_BCRYPT_HASH

ADMIN_SESSION_SECRET=YOUR_RANDOM_SECRET

NODE_ENV=development
```

---

## 🔑 Create Admin Password

Install dependencies first:

```bash
npm install
```

Then generate a secure password hash:

```bash
npm run hash-admin -- "YOUR_STRONG_PASSWORD"
```

You will receive something similar to:

```text
$2b$12$.....................................................
```

Put the generated hash inside:

```env
ADMIN_PASSWORD_HASH=
```

The original password is used to log into the Admin Dashboard.

---

## ▶️ Run Locally

Run:

```bash
npm start
```

The website will be available at:

```text
http://localhost:3000
```

Admin Dashboard:

```text
http://localhost:3000/admin
```

API Health Check:

```text
http://localhost:3000/api/health
```

If the server and database connection are working correctly:

```json
{
  "ok": true,
  "service": "Yaseen Barbershop API"
}
```

---

## ☁️ Deploy to Vercel

Push the project to GitHub.

Then:

1. Login to Vercel.
2. Choose **Add New Project**.
3. Import the GitHub repository.
4. Add the Environment Variables.

Required variables:

```text
SUPABASE_URL
SUPABASE_SECRET_KEY
ADMIN_EMAIL
ADMIN_PASSWORD_HASH
ADMIN_SESSION_SECRET
NODE_ENV
```

Use:

```text
NODE_ENV=production
```

Then deploy the project.

---

## 🔒 Security Notes

Never upload these values publicly:

```text
SUPABASE_SECRET_KEY
ADMIN_PASSWORD_HASH
ADMIN_SESSION_SECRET
.env
```

The Supabase Secret Key must only be used by the Backend.

Do not place it inside:

```text
public/app.js
public/admin/admin.js
```

or any frontend file.

If a real secret is accidentally uploaded to GitHub, rotate it immediately.

---

## 📍 Business Information

**YASEEN BARBERSHOP**

Location:

```text
عرعرة النقب
بجانب مشاوي أبو معروف
```

Default working hours:

```text
10:00 - 17:00
```

Default services:

| Service         | Price |
| --------------- | ----: |
| Haircut         |  30 ₪ |
| Haircut + Beard |  50 ₪ |
| Kids Haircut    |  25 ₪ |

WhatsApp integration is available directly from the website.

---

## 🌐 Languages

The website currently supports:

```text
العربية 🇵🇸
עברית 🇮🇱
```

Both website content and service information can be managed in both languages.

---

## 📱 Responsive Design

The website is optimized for:

* Desktop
* Laptop
* Tablet
* Mobile

The Admin Dashboard is also responsive so the barber can manage appointments directly from a phone.

---

## 📌 Future Improvements

Possible future upgrades:

* Customer accounts.
* Email/SMS appointment confirmation.
* WhatsApp Business API.
* Automated appointment reminders.
* Cloudflare Turnstile CAPTCHA.
* Advanced rate limiting.
* Analytics dashboard.
* Customer reviews.
* Multiple barbers.
* Employee schedules.
* Online payments.

---

## 👨‍💻 Developer

Developed as a full-stack barbershop management and appointment booking project.

Technologies:

```text
JavaScript
Node.js
Express
Supabase
PostgreSQL
HTML
CSS
Vercel
```

---

## 📄 License

This project is intended for YASEEN BARBERSHOP.

© 2026 YASEEN BARBERSHOP. All rights reserved.

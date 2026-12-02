# مستندات API سیستم عارضه‌یابی فروش — آکادمی کسب و کار شهمیر حبیبی

این مستندات برای اتصال سیستم‌های بیرونی (CRM، اپلیکیشن موبایل، پنل اختصاصی، ربات و...) به داده‌های سیستم عارضه‌یابی گلوگاه‌های فروش آماده شده است.

---

## ۱. اطلاعات پایه و احراز هویت

- **آدرس پایه (Base URL):**
  ```
  http://YOUR_SERVER_IP
  ```
- **فرمت پاسخ‌ها:** `application/json` (UTF-8)
- **پشتیبانی از CORS:** فعال است (`Access-Control-Allow-Origin: *`)
- **احراز هویت:** در تمام درخواست‌ها باید کلید API را از یکی از روش‌های زیر ارسال کنید (روش اول پیشنهادی است):
  1. هدر `X-API-Key: YOUR_API_KEY`
  2. هدر `Authorization: Bearer YOUR_API_KEY`
  3. پارامتر کوئری `?api_key=YOUR_API_KEY`

> کلید API را می‌توانید از داخل **پنل مدیریت ← تنظیمات (⚙️) ← کلید API** دریافت یا بازتولید کنید.

---

## ۲. دریافت لیست کاربران و گزارش‌ها (Pull)

### `GET /api/v1/leads`

لیست همه‌ی کاربرانی که عارضه‌یابی را شروع یا تکمیل کرده‌اند یا در همایش ثبت‌نام کرده‌اند (مرتب‌شده از جدیدترین به قدیمی‌ترین).

**پارامترهای فیلتر (اختیاری):**
| پارامتر | مقادیر مجاز | توضیح |
|---|---|---|
| `status` | `registered` / `completed` / `partial` | `registered`: فقط ثبت‌نام‌کنندگان همایش • `completed`: عارضه‌یابی کامل • `partial`: ناتمام |
| `phone` | مثلاً `09123456789` | جستجوی دقیق بر اساس شماره تماس |
| `limit` | عدد (مثلاً `50`) | محدود کردن تعداد نتایج بازگشتی |

**نمونه درخواست (`curl`):**
```bash
curl -H "X-API-Key: YOUR_API_KEY" "http://YOUR_SERVER_IP/api/v1/leads?status=registered&limit=20"
```

**نمونه پاسخ موفق (`200 OK`):**
```json
{
  "ok": true,
  "count": 1,
  "items": [
    {
      "id": "a1b2c3d4-...",
      "name": "علی رضایی",
      "phone": "09123456789",
      "bizName": "فروشگاه آوا",
      "bizType": "فروشگاه پوشاک",
      "channels": ["اینستاگرام", "تلگرام", "سایت"],
      "score": 58,
      "bottleneck": "🌱 پرورش سرنخ",
      "progressPct": 100,
      "stageTitle": "تکمیل عارضه‌یابی",
      "completed": true,
      "consultRequested": true,
      "crmStatus": "جدید",
      "adminNote": "",
      "read": false,
      "stageScores": [
        { "id": "acq", "title": "جذب مشتری", "pct": 75 }
      ],
      "events": [
        { "text": "شروع عارضه‌یابی — مرحله ۱: جذب مشتری", "time": "2026-12-01T10:00:00.000Z" },
        { "text": "تکمیل عارضه‌یابی و مشاهده گزارش", "time": "2026-12-01T10:04:12.000Z" },
        { "text": "ثبت‌نام در همایش تفکر در حرکت", "time": "2026-12-01T10:05:30.000Z" }
      ],
      "date": "2026-12-01T10:00:00.000Z",
      "lastActive": "2026-12-01T10:05:30.000Z"
    }
  ]
}
```

---

## ۳. دریافت جزئیات یک کاربر خاص

### `GET /api/v1/leads/:id`

دریافت اطلاعات کامل یک شخص به همراه امتیاز همه‌ی ۸ مرحله و تاریخچه‌ی کامل فعالیت‌ها.

**نمونه درخواست:**
```bash
curl -H "X-API-Key: YOUR_API_KEY" "http://YOUR_SERVER_IP/api/v1/leads/USER_ID"
```

---

## ۴. دریافت آمار کلی و فراوانی گلوگاه‌ها

### `GET /api/v1/stats`

دریافت خلاصه‌ی آماری کل سیستم (تعداد کل کاربران، تعداد ثبت‌نام‌کنندگان همایش، تکمیل‌شدگان، میانگین امتیاز سلامت و آمار گلوگاه‌های پرتکرار).

**نمونه درخواست:**
```bash
curl -H "X-API-Key: YOUR_API_KEY" "http://YOUR_SERVER_IP/api/v1/stats"
```

**نمونه پاسخ (`200 OK`):**
```json
{
  "ok": true,
  "stats": {
    "total": 124,
    "registered": 48,
    "completed": 96,
    "avgScore": 54,
    "bottlenecks": {
      "🌱 پرورش سرنخ": 34,
      "🎯 جذب مشتری": 22,
      "💰 سودآوری": 19
    }
  }
}
```

---

## ۵. به‌روزرسانی وضعیت پیگیری از سیستم کارفرما (اختیاری)

### `PATCH /api/v1/leads/:id`

اگر سیستم کارفرما بخواهد وضعیت پیگیری (`crmStatus`)، یادداشت (`adminNote`) یا وضعیت خوانده‌شدن (`read`) یک کاربر را به‌روزرسانی کند:

```bash
curl -X PATCH \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"crmStatus":"تماس گرفته شد","adminNote":"هماهنگی برای همایش انجام شد","read":true}' \
  "http://YOUR_SERVER_IP/api/v1/leads/USER_ID"
```

---

## ۶. نمونه کد آماده برای برنامه‌نویس (JavaScript / Node.js)

```javascript
const BASE_URL = "http://YOUR_SERVER_IP";
const API_KEY = "YOUR_API_KEY";

async function getRegisteredLeads() {
  const res = await fetch(`${BASE_URL}/api/v1/leads?status=registered`, {
    headers: { "X-API-Key": API_KEY }
  });
  const data = await res.json();
  if (data.ok) {
    console.log("تعداد ثبت‌نام‌ها:", data.count);
    console.log(data.items);
  }
}

getRegisteredLeads();
```

---

## ۷. کدهای خطای رایج

| کد وضعیت | معنی |
|---|---|
| `200` / `201` | درخواست با موفقیت انجام شد |
| `400` | یکی از فیلدهای ورودی نامعتبر یا ناقص است |
| `401` | کلید API ارسال نشده یا اشتباه است |
| `404` | مسیر یا شناسه‌ی کاربر یافت نشد |

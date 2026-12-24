# CloseCall (GitHub Pages Flat Edition)

> **Your calls stay closed until you open them** — مكالماتك مغلقة حتى تأذن لها.

حزمة مسطّحة بالكامل (بدون مجلدات فرعية) جاهزة للرفع المباشر إلى جذر مستودع **GitHub Pages** أو مجلد واحد في **Acode**.

## الملفات (جميعها في نفس المستوى)
- `index.html` — الواجهة الرئيسية (مرتبطة بـ `styles.css` و`app.js` مباشرة).
- `styles.css` — تنسيق الهوية الداكنة المتجاوبة مع الهواتف.
- `app.js` — منطق الواجهة، التبويبات، الخلاصة، وتسجيل الصوت.
- `call-policy.js` — منطق قفل المكالمات (`off` / `allowlist` / `request`) والمؤقّت التلقائي.
- `media.js` — ضغط الصور إلى `WebP` ومسجل الصوت القصير (≤ 30 ثانية).
- `storage.js` — التخزين المحلي المؤقت.
- `schema.sql` — جداول Supabase وسياسات RLS للمرحلة القادمة.

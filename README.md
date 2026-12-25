# CloseCall v3 (Supabase Connected)

## محتويات الحزمة
- `index.html`: الواجهة الرئيسية (عربي RTL، متوافقة مع الهاتف وGitHub Pages).
- `styles.css`: التصميم الداكن المتجاوب.
- `supabase-config.js`: إعدادات الاتصال العامة بـ Supabase (`url` و `publishableKey`).
- `supabase-client.js`: وحدة الاتصال بـ Auth وقاعدة البيانات وRealtime وStorage.
- `app.js`: منطق التطبيق الكامل مع دعم العمل المحلي عند عدم تسجيل الدخول.
- `storage-policies.sql`: سكربت سياسات التخزين لحاويتي `post-images` و `voice-comments`.

## خطوات التفعيل
1. افتح **Supabase SQL Editor** في مشروع `closecall-backend` ونفّذ محتوى `storage-policies.sql`.
2. ارفع جميع الملفات (ما عدا `storage-policies.sql` إن أردت) إلى جذر مستودع `closecall` في GitHub Pages.
3. افتح التطبيق في المتصفح مع `?v=3` وجرّب إنشاء حساب وتسجيل الدخول من تبويب **الحساب**.

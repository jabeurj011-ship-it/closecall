# CloseCall v3.1 (Supabase + Google Sign-In)

## الجديد في هذا التحديث
- إضافة زر **المتابعة بحساب Google** (`signInWithGoogle`) في تبويب **الحساب**.
- إنشاء `profiles` و `user_call_policies` تلقائياً عند أول دخول عبر Google.
- الحفاظ على خيار البريد الإلكتروني وكلمة المرور كبديل احتياطي.

## تفعيل Google OAuth في Supabase (مرة واحدة)
1. من **Supabase** اذهب إلى **Authentication → Providers → Google**.
2. فعّل الخيار (**Enable Sign in with Google**).
3. أضف **Client ID** و **Client Secret** من **Google Cloud Console**.
4. داخل **Google Cloud Console** أضف هذا الرابط في **Authorized redirect URIs**:
   `https://kdpmzahqtqppigxveghz.supabase.co/auth/v1/callback`

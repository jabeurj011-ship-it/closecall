// CloseCall v3.1 - Main Client Application (with Google OAuth)
import { SUPABASE_CONFIG } from './supabase-config.js';
import {
  supabase,
  getSession,
  ensureUserProfile,
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  signOut,
  fetchCallPolicy,
  saveCallPolicy,
  uploadFile,
  fetchCallRequests,
  subscribeCallRequests
} from './supabase-client.js';

const MODE_LABELS = {
  closed: 'إغلاق (افتراضي)',
  allowlist: 'قائمة السماح فقط',
  request_first: 'طلب مسبق'
};

let currentUser = null;
let currentMode = localStorage.getItem('cc_mode') || 'request_first';
let tempOpenUntil = localStorage.getItem('cc_timer') || null;
let selectedImageBlob = null;
let callChannel = null;

// UI References
const topBadge = document.getElementById('topStatusBadge');
const cardBadge = document.getElementById('cardStatusBadge');
const timerDisplay = document.getElementById('timerDisplay');
const authStatus = document.getElementById('authStatus');
const authForms = document.getElementById('authForms');
const signedInPanel = document.getElementById('signedInPanel');
const userEmailText = document.getElementById('userEmailText');
const callRequestsList = document.getElementById('callRequestsList');
const feedList = document.getElementById('feedList');
const imageInfo = document.getElementById('imageInfo');

// Navigation Tabs
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.getElementById(`tab-${target}`).classList.add('active');
  });
});

function renderPolicyUI() {
  const now = Date.now();
  const timerActive = tempOpenUntil && new Date(tempOpenUntil).getTime() > now;

  const badgeText = timerActive ? 'مفتوح مؤقتاً' : (MODE_LABELS[currentMode] || 'طلب مسبق');
  topBadge.textContent = `المكالمات: ${badgeText}`;
  cardBadge.textContent = badgeText;

  topBadge.className = 'badge';
  cardBadge.className = 'badge';
  if (timerActive) {
    topBadge.classList.add('open');
    cardBadge.classList.add('open');
    const mins = Math.max(1, Math.ceil((new Date(tempOpenUntil).getTime() - now) / 60000));
    timerDisplay.textContent = `الانتهاء التلقائي: بعد ${mins} دقيقة`;
  } else {
    tempOpenUntil = null;
    localStorage.removeItem('cc_timer');
    if (currentMode === 'closed') {
      topBadge.classList.add('closed');
      cardBadge.classList.add('closed');
    }
    timerDisplay.textContent = 'الانتهاء التلقائي: بدون مؤقّت';
  }

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === currentMode);
  });
}

async function applyPolicy(mode, timerIso = tempOpenUntil) {
  currentMode = mode;
  tempOpenUntil = timerIso;
  localStorage.setItem('cc_mode', currentMode);
  if (tempOpenUntil) localStorage.setItem('cc_timer', tempOpenUntil);
  else localStorage.removeItem('cc_timer');
  renderPolicyUI();

  if (currentUser) {
    try {
      await saveCallPolicy(currentUser.id, currentMode, tempOpenUntil);
    } catch (err) {
      console.warn('Policy sync warning:', err.message);
    }
  }
}

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => applyPolicy(btn.dataset.mode, null));
});

document.getElementById('open15Btn').addEventListener('click', () => {
  applyPolicy(currentMode, new Date(Date.now() + 15 * 60000).toISOString());
});

document.getElementById('open60Btn').addEventListener('click', () => {
  applyPolicy(currentMode, new Date(Date.now() + 60 * 60000).toISOString());
});

document.getElementById('cancelTimerBtn').addEventListener('click', () => {
  applyPolicy(currentMode, null);
});

document.getElementById('syncPolicyBtn').addEventListener('click', async () => {
  if (!currentUser) {
    alert('سجّل الدخول من تبويب الحساب لمزامنة حالتك مع Supabase.');
    return;
  }
  const policy = await fetchCallPolicy(currentUser.id);
  if (policy) {
    currentMode = policy.mode;
    tempOpenUntil = policy.temp_open_until;
    renderPolicyUI();
  }
});

// Image compression to WebP
async function compressToWebP(file, maxWidth = 1080, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Compression failed'))),
        'image/webp',
        quality
      );
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

document.getElementById('postImageInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    selectedImageBlob = await compressToWebP(file);
    const kb = Math.round(selectedImageBlob.size / 1024);
    imageInfo.textContent = `تم ضغط الصورة بنجاح (WebP): ${kb} KB`;
  } catch (err) {
    selectedImageBlob = null;
    imageInfo.textContent = 'تعذر ضغط الصورة.';
  }
});

// Feed
async function loadFeed() {
  if (!currentUser) {
    const localPosts = JSON.parse(localStorage.getItem('cc_posts') || '[]');
    renderFeed(localPosts);
    return;
  }
  const { data, error } = await supabase
    .from('posts')
    .select('id, body, image_url, created_at')
    .order('created_at', { ascending: false })
    .limit(25);
  if (!error && data) renderFeed(data);
}

function renderFeed(posts) {
  if (!posts.length) {
    feedList.innerHTML = '<p class="muted">لا توجد منشورات بعد.</p>';
    return;
  }
  feedList.innerHTML = posts
    .map(
      (p) => `
      <div class="post-item">
        <p>${escapeHtml(p.body || '')}</p>
        ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="صورة منشور" loading="lazy" />` : ''}
        <p class="muted" style="font-size:0.74rem;margin-top:6px;">
          ${new Date(p.created_at).toLocaleString('ar-TN')}
        </p>
      </div>`
    )
    .join('');
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

document.getElementById('publishPostBtn').addEventListener('click', async () => {
  const body = document.getElementById('postText').value.trim();
  if (!body && !selectedImageBlob) return;

  if (!currentUser) {
    const localPosts = JSON.parse(localStorage.getItem('cc_posts') || '[]');
    localPosts.unshift({
      body,
      image_url: selectedImageBlob ? URL.createObjectURL(selectedImageBlob) : null,
      created_at: new Date().toISOString()
    });
    localStorage.setItem('cc_posts', JSON.stringify(localPosts));
    document.getElementById('postText').value = '';
    selectedImageBlob = null;
    imageInfo.textContent = '';
    renderFeed(localPosts);
    return;
  }

  try {
    let imageUrl = null;
    if (selectedImageBlob) {
      const path = `${currentUser.id}/${Date.now()}.webp`;
      imageUrl = await uploadFile(
        SUPABASE_CONFIG.buckets.postImages,
        path,
        selectedImageBlob,
        'image/webp'
      );
    }
    const { error } = await supabase.from('posts').insert({
      author_id: currentUser.id,
      body,
      image_url: imageUrl
    });
    if (error) throw error;
    document.getElementById('postText').value = '';
    selectedImageBlob = null;
    imageInfo.textContent = 'تم النشر في Supabase بنجاح.';
    await loadFeed();
  } catch (err) {
    alert(`خطأ في النشر: ${err.message}`);
  }
});

document.getElementById('refreshFeedBtn').addEventListener('click', loadFeed);

// Call requests realtime
async function loadCallRequests() {
  if (!currentUser) {
    callRequestsList.innerHTML = '<p class="muted">سجّل الدخول لعرض طلبات المكالمة الصامتة.</p>';
    return;
  }
  const items = await fetchCallRequests(currentUser.id);
  if (!items.length) {
    callRequestsList.innerHTML = '<p class="muted">لا توجد طلبات مكالمة حالياً.</p>';
    return;
  }
  callRequestsList.innerHTML = items
    .map(
      (r) => `
      <div class="post-item">
        <p><strong>الحالة:</strong> ${escapeHtml(r.status || 'pending')}</p>
        <p class="muted" style="font-size:0.78rem;">${new Date(r.created_at).toLocaleString('ar-TN')}</p>
      </div>`
    )
    .join('');
}

// Auth UI
async function updateAuthUI(session) {
  currentUser = session?.user ?? null;
  if (currentUser) {
    authStatus.textContent = 'متصل سحابياً بـ Supabase (closecall-backend)';
    authForms.classList.add('hidden');
    signedInPanel.classList.remove('hidden');
    userEmailText.textContent = `الحساب: ${currentUser.email}`;
    try {
      await ensureUserProfile(currentUser);
      const p = await fetchCallPolicy(currentUser.id);
      if (p) {
        currentMode = p.mode;
        tempOpenUntil = p.temp_open_until;
        renderPolicyUI();
      }
    } catch (err) {
      console.warn('Profile sync warning:', err.message);
    }
    loadFeed();
    loadCallRequests();
    if (callChannel) supabase.removeChannel(callChannel);
    callChannel = subscribeCallRequests(currentUser.id, () => loadCallRequests());
  } else {
    authStatus.textContent = 'وضع محلي (سجّل الدخول للمزامنة السحابية)';
    authForms.classList.remove('hidden');
    signedInPanel.classList.add('hidden');
    if (callChannel) {
      supabase.removeChannel(callChannel);
      callChannel = null;
    }
    loadFeed();
    loadCallRequests();
  }
}

document.getElementById('googleSignInBtn').addEventListener('click', async () => {
  try {
    await signInWithGoogle();
  } catch (err) {
    alert(`تعذر فتح تسجيل الدخول عبر Google: ${err.message}`);
  }
});

document.getElementById('signInBtn').addEventListener('click', async () => {
  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value;
  try {
    const data = await signInWithEmail(email, password);
    updateAuthUI(data.session);
  } catch (err) {
    alert(`فشل تسجيل الدخول: ${err.message}`);
  }
});

document.getElementById('signUpBtn').addEventListener('click', async () => {
  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value;
  const displayName = document.getElementById('displayNameInput').value.trim();
  const handle = document.getElementById('handleInput').value.trim();
  try {
    const data = await signUpWithEmail(email, password, displayName, handle);
    alert('تم إنشاء الحساب! إذا كان تأكيد البريد مفعلاً، افتح رسالة التأكيد.');
    if (data.session) updateAuthUI(data.session);
  } catch (err) {
    alert(`فشل إنشاء الحساب: ${err.message}`);
  }
});

document.getElementById('signOutBtn').addEventListener('click', async () => {
  await signOut();
  updateAuthUI(null);
});

// Init
renderPolicyUI();
setInterval(renderPolicyUI, 30000);
getSession().then(updateAuthUI);
supabase.auth.onAuthStateChange((_event, session) => updateAuthUI(session));

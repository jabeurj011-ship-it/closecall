import { CALL_POLICIES, buildPolicyUpdate, getEffectiveCallPolicy, labelForPolicy } from './call-policy.js';
import { compressImageToWebP, ShortVoiceRecorder } from './media.js';
import { loadHandle, saveHandle, loadCallPolicy, saveCallPolicy, loadPosts, savePosts } from './storage.js';

let currentHandle = loadHandle();
let callPolicyRow = loadCallPolicy();
let posts = loadPosts();
let activeRecorder = null;
let recordingPostId = null;

// عناصر الواجهة
const topBadge = document.getElementById('topCallBadge');
const callPanel = document.getElementById('callPolicyPanel');
const feedList = document.getElementById('feedList');
const postForm = document.getElementById('postForm');
const handleInput = document.getElementById('handleInput');
const saveHandleBtn = document.getElementById('saveHandleBtn');

// التنقل بين التبويبات
document.querySelectorAll('.bottom-nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.bottom-nav button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.getElementById(target).classList.add('active');
  });
});

// تحديث شارة حالة المكالمات العلوية ولوحة التحكم
function renderCallPolicy() {
  const { policy } = getEffectiveCallPolicy(callPolicyRow);
  const label = labelForPolicy(policy);
  topBadge.className = `badge badge--${policy}`;
  topBadge.textContent = `المكالمات: ${label}`;

  const expiresLabel = callPolicyRow.call_expires_at
    ? new Date(callPolicyRow.call_expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'بدون مؤقّت';

  callPanel.innerHTML = `
    <div class="card-header">
      <strong>قفل المكالمات في CloseCall</strong>
      <span class="badge badge--${policy}">${label}</span>
    </div>
    <p class="muted">الانتهاء التلقائي: ${expiresLabel}</p>
    <div class="btn-row">
      <button type="button" data-policy="${CALL_POLICIES.OFF}">إغلاق (افتراضي)</button>
      <button type="button" data-policy="${CALL_POLICIES.ALLOWLIST}">قائمة السماح فقط</button>
      <button type="button" data-policy="${CALL_POLICIES.REQUEST}">طلب إذن مسبق</button>
    </div>
    <div class="btn-row">
      <button type="button" data-mins="15">فتح 15 دقيقة</button>
      <button type="button" data-mins="60">فتح ساعة</button>
      <button type="button" data-mins="0">إلغاء المؤقّت</button>
    </div>
  `;

  callPanel.querySelectorAll('[data-policy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.policy;
      const mins = next === CALL_POLICIES.OFF ? null : 15;
      callPolicyRow = buildPolicyUpdate(next, mins);
      saveCallPolicy(callPolicyRow);
      renderCallPolicy();
    });
  });

  callPanel.querySelectorAll('[data-mins]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.mins);
      const active = policy === CALL_POLICIES.OFF ? CALL_POLICIES.REQUEST : policy;
      callPolicyRow = buildPolicyUpdate(active, mins || null);
      saveCallPolicy(callPolicyRow);
      renderCallPolicy();
    });
  });
}

// عرض الخلاصة (Fil d'actualité)
function renderFeed() {
  feedList.innerHTML = '';
  posts.forEach((post) => {
    const card = document.createElement('article');
    card.className = 'card';
    const dateLabel = new Date(post.createdAt).toLocaleString([], {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit'
    });

    card.innerHTML = `
      <div class="card-header">
        <strong>${escapeHtml(post.author)}</strong>
        <span class="muted">${dateLabel}</span>
      </div>
      <p>${escapeHtml(post.body)}</p>
      ${post.imageUrl ? `<img class="post-image" loading="lazy" src="${post.imageUrl}" alt="صورة المنشور" />` : ''}
      ${post.externalLink ? `
        <div class="external-card">
          رابط خارجي (لا يُحمَّل تلقائياً لحماية الخصوصية):
          <button type="button" class="open-ext" data-url="${escapeAttr(post.externalLink)}">فتح الرابط</button>
        </div>` : ''}
      <div class="btn-row">
        <button type="button" class="primary rec-btn" data-id="${post.id}">
          ${recordingPostId === post.id ? 'إيقاف التسجيل...' : '🎙 تعليق صوتي (≤30ث)'}
        </button>
      </div>
      <div class="voice-list">
        ${post.voiceComments.map((vc) => `
          <div class="voice-item">
            <div class="card-header" style="margin-bottom:4px">
              <strong>${escapeHtml(vc.author)}</strong>
              <span class="muted">${vc.durationSeconds}ث • ${vc.sizeKB}KB</span>
            </div>
            <audio controls preload="none" src="${vc.audioUrl}"></audio>
          </div>
        `).join('')}
      </div>
    `;

    const extBtn = card.querySelector('.open-ext');
    if (extBtn) {
      extBtn.addEventListener('click', () => {
        window.open(extBtn.dataset.url, '_blank', 'noopener,noreferrer');
      });
    }

    const recBtn = card.querySelector('.rec-btn');
    recBtn.addEventListener('click', async () => {
      if (activeRecorder && recordingPostId === post.id) {
        activeRecorder.stop();
        return;
      }
      if (activeRecorder) {
        activeRecorder.stop();
      }
      try {
        recordingPostId = post.id;
        activeRecorder = new ShortVoiceRecorder({
          maxSeconds: 30,
          onTick: (sec) => {
            recBtn.textContent = `⏹ إيقاف (${sec}/30ث)`;
          },
          onStop: ({ url, durationSeconds, sizeKB }) => {
            post.voiceComments.unshift({
              id: crypto.randomUUID(),
              author: currentHandle,
              audioUrl: url,
              durationSeconds,
              sizeKB
            });
            savePosts(posts);
            activeRecorder = null;
            recordingPostId = null;
            renderFeed();
          }
        });
        await activeRecorder.start();
      } catch (err) {
        activeRecorder = null;
        recordingPostId = null;
        alert(err.message || 'تعذّر بدء تسجيل الصوت');
        renderFeed();
      }
    });

    feedList.appendChild(card);
  });
}

// نشر منشور جديد مع ضغط الصورة إلى WebP
postForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = document.getElementById('postBody').value.trim();
  const externalLink = document.getElementById('postLink').value.trim();
  const imageInput = document.getElementById('postImage');

  if (!body) return;

  let imageUrl = null;
  if (imageInput.files && imageInput.files[0]) {
    const compressed = await compressImageToWebP(imageInput.files[0], { maxWidth: 1080, quality: 0.72 });
    imageUrl = compressed.dataUrl;
  }

  posts.unshift({
    id: crypto.randomUUID(),
    author: currentHandle,
    body,
    imageUrl,
    externalLink: externalLink || null,
    createdAt: new Date().toISOString(),
    voiceComments: []
  });
  savePosts(posts);
  postForm.reset();
  renderFeed();
});

// حفظ اسم المستخدم (@handle)
handleInput.value = currentHandle;
saveHandleBtn.addEventListener('click', () => {
  const val = handleInput.value.trim();
  if (!val) return;
  currentHandle = val.startsWith('@') ? val : `@${val}`;
  handleInput.value = currentHandle;
  saveHandle(currentHandle);
  alert('تم تحديث اسم المستخدم في CloseCall');
});

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function escapeAttr(str) {
  return String(str).replace(/"/g, '&quot;');
}

// تشغيل أولي
renderCallPolicy();
renderFeed();

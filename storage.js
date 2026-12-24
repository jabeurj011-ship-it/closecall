const KEYS = {
  POLICY: 'closecall_call_policy_v2',
  POSTS: 'closecall_posts_v2',
  HANDLE: 'closecall_user_handle_v2'
};

export function loadHandle() {
  return localStorage.getItem(KEYS.HANDLE) || '@closecall_user';
}

export function saveHandle(handle) {
  localStorage.setItem(KEYS.HANDLE, handle.trim() || '@closecall_user');
}

export function loadCallPolicy() {
  try {
    const raw = localStorage.getItem(KEYS.POLICY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { call_policy: 'off', call_expires_at: null, updated_at: new Date().toISOString() };
}

export function saveCallPolicy(policyRow) {
  localStorage.setItem(KEYS.POLICY, JSON.stringify(policyRow));
}

export function loadPosts() {
  try {
    const raw = localStorage.getItem(KEYS.POSTS);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [
    {
      id: 'closecall-welcome-1',
      author: '@CloseCall',
      body: 'مرحباً بك في CloseCall — مكالماتك مغلقة حتى تأذن لها. شارك منشورات خفيفة بصور مضغوطة (WebP) وتعليقات صوتية قصيرة حتى 30 ثانية.',
      imageUrl: null,
      externalLink: null,
      createdAt: new Date().toISOString(),
      voiceComments: []
    }
  ];
}

export function savePosts(posts) {
  // سقف محلي لتفادي تضخم التخزين على الهاتف (أحدث 40 منشوراً)
  const trimmed = posts.slice(0, 40);
  localStorage.setItem(KEYS.POSTS, JSON.stringify(trimmed));
}

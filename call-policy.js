export const CALL_POLICIES = Object.freeze({
  OFF: 'off',
  ALLOWLIST: 'allowlist',
  REQUEST: 'request'
});

export function isPolicyExpired(expiresAt, nowMs = Date.now()) {
  if (!expiresAt) return false;
  const exp = new Date(expiresAt).getTime();
  return Number.isFinite(exp) && exp <= nowMs;
}

export function getEffectiveCallPolicy(policyRow, nowMs = Date.now()) {
  const rawPolicy = policyRow?.call_policy || CALL_POLICIES.OFF;
  if (rawPolicy === CALL_POLICIES.OFF) {
    return { policy: CALL_POLICIES.OFF, expired: false };
  }
  if (isPolicyExpired(policyRow?.call_expires_at, nowMs)) {
    return { policy: CALL_POLICIES.OFF, expired: true };
  }
  return { policy: rawPolicy, expired: false };
}

export function evaluateIncomingCall({
  callerId,
  calleeId,
  policyRow,
  allowlistSet,
  nowMs = Date.now()
}) {
  if (!callerId || !calleeId || callerId === calleeId) {
    return { decision: 'deny', reason: 'invalid_participants' };
  }

  const { policy, expired } = getEffectiveCallPolicy(policyRow, nowMs);

  if (policy === CALL_POLICIES.OFF) {
    return {
      decision: 'deny',
      reason: expired ? 'policy_expired' : 'calls_disabled'
    };
  }

  if (policy === CALL_POLICIES.ALLOWLIST) {
    const allowed = allowlistSet?.has(callerId) ?? false;
    return allowed
      ? { decision: 'allow_ring', reason: 'in_allowlist' }
      : { decision: 'deny', reason: 'not_in_allowlist' };
  }

  if (policy === CALL_POLICIES.REQUEST) {
    return { decision: 'knock_only', reason: 'requires_approval' };
  }

  return { decision: 'deny', reason: 'unknown_policy' };
}

export function buildPolicyUpdate(policy, durationMinutes = null, nowMs = Date.now()) {
  if (!Object.values(CALL_POLICIES).includes(policy)) {
    throw new Error('سياسة مكالمات غير صالحة');
  }

  if (policy === CALL_POLICIES.OFF || !durationMinutes) {
    return {
      call_policy: policy,
      call_expires_at: null,
      updated_at: new Date(nowMs).toISOString()
    };
  }

  const expiresAt = new Date(nowMs + Number(durationMinutes) * 60_000).toISOString();
  return {
    call_policy: policy,
    call_expires_at: expiresAt,
    updated_at: new Date(nowMs).toISOString()
  };
}

export function labelForPolicy(policy) {
  if (policy === CALL_POLICIES.ALLOWLIST) return 'قائمة السماح';
  if (policy === CALL_POLICIES.REQUEST) return 'طلب مسبق';
  return 'مغلقة';
}

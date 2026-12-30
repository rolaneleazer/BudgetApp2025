import {
  FUND_REQUEST_STATUSES,
  appendTrailEvent,
  applyApprovedFundRequest,
  applyCancelledFundRequest,
  applyRejectedFundRequest,
  createFundRequestRecord,
  validateFundRequestInput,
} from './fundRequestsEngine';

function buildHeaders(session) {
  const token = session?.access_token || '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Fetch fund requests from /api/fund-requests (cloud) or from local budgetData (demo/offline).
 */
export async function fetchFundRequests({ session, isAdmin, localBudgetData }) {
  const token = session?.access_token || '';
  if (!token) {
    const localList = Array.isArray(localBudgetData?.fundRequests)
      ? localBudgetData.fundRequests
      : [];
    const sorted = [...localList].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    return {
      mode: 'local',
      requests: sorted,
      pendingCount: sorted.filter((r) => r.status === FUND_REQUEST_STATUSES.PENDING).length,
    };
  }

  const scope = isAdmin ? 'all' : 'self';
  const res = await fetch(`/api/fund-requests?scope=${scope}`, {
    headers: buildHeaders(session),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 503 && json.code === 'SUPABASE_UNCONFIGURED') {
      const localList = Array.isArray(localBudgetData?.fundRequests)
        ? localBudgetData.fundRequests
        : [];
      return {
        mode: 'local',
        requests: localList,
        pendingCount: localList.filter((r) => r.status === FUND_REQUEST_STATUSES.PENDING).length,
      };
    }
    throw new Error(json.error || 'Could not load approval requests.');
  }

  return {
    mode: 'cloud',
    requests: Array.isArray(json.requests) ? json.requests : [],
    pendingCount: Number(json.pendingCount) || 0,
  };
}

/**
 * Submit a new Withdrawal or Transfer request (always enters 'pending' state).
 */
export async function submitFundRequest({
  session,
  targetUserId,
  payload,
  accounts,
  budgetData,
  setBudgetData,
  onSyncFundRequests,
}) {
  const token = session?.access_token || '';
  if (token) {
    const res = await fetch('/api/fund-requests', {
      method: 'POST',
      headers: buildHeaders(session),
      body: JSON.stringify({
        ...payload,
        ...(targetUserId ? { targetUserId } : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.request) {
      if (json.updatedBudgetData && typeof setBudgetData === 'function') {
        const viewingMatchesOwner =
          !targetUserId || targetUserId === json.request.ownerUserId;
        if (viewingMatchesOwner) {
          setBudgetData((prev) => ({
            ...(prev || {}),
            fundRequests: json.updatedBudgetData.fundRequests,
          }));
        }
      }
      if (typeof onSyncFundRequests === 'function') onSyncFundRequests();
      return {
        mode: 'cloud',
        request: json.request,
        emailAlert: json.emailAlert || json.request.emailNotifications?.adminAlert,
      };
    }
    if (res.status !== 503 || json.code !== 'SUPABASE_UNCONFIGURED') {
      throw new Error(json.error || 'Failed to submit request.');
    }
  }

  // Local / Demo fallback (never mutates balances on submit — strictly pending)
  const validation = validateFundRequestInput({ ...payload, accounts });
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const requesterEmail = session?.user?.email || 'demo@local';
  const requesterName =
    session?.user?.user_metadata?.full_name ||
    session?.user?.email?.split('@')[0] ||
    'Demo Account';

  let record = createFundRequestRecord({
    type: validation.type,
    fromAccount: validation.fromAccount,
    toAccount: validation.toAccount,
    amount: validation.amount,
    note: validation.note,
    destinationLabel: validation.destinationLabel,
    ownerUserId: session?.user?.id || 'local',
    requesterEmail,
    requesterName,
  });

  record = {
    ...record,
    emailNotifications: {
      ...record.emailNotifications,
      adminAlert: {
        status: 'skipped',
        recipients: [],
        error: 'Local preview mode — connect cloud + SMTP to send live emails.',
        sentAt: new Date().toISOString(),
      },
    },
    trail: appendTrailEvent(record, {
      action: 'admin_notified',
      actorEmail: 'system',
      actorRole: 'system',
      summary: 'In-app admin approval alert created',
      detail: 'Email alerts activate automatically when connected to cloud & SMTP.',
    }),
  };

  if (typeof setBudgetData === 'function') {
    setBudgetData((prev) => ({
      ...(prev || {}),
      fundRequests: [record, ...(Array.isArray(prev?.fundRequests) ? prev.fundRequests : [])],
    }));
  }
  if (typeof onSyncFundRequests === 'function') onSyncFundRequests();

  return {
    mode: 'local',
    request: record,
    emailAlert: record.emailNotifications.adminAlert,
  };
}

/**
 * Admin Approve / Reject or Requester Cancel a pending fund request.
 */
export async function reviewFundRequest({
  session,
  request,
  action, // 'approve' | 'reject' | 'cancel'
  reviewNote = '',
  activeViewingUserId,
  accounts,
  setAccounts,
  budgetData,
  setBudgetData,
  onSyncFundRequests,
}) {
  const token = session?.access_token || '';
  if (token) {
    const res = await fetch('/api/fund-requests', {
      method: 'PATCH',
      headers: buildHeaders(session),
      body: JSON.stringify({
        requestId: request.id,
        ownerUserId: request.ownerUserId,
        action,
        reviewNote,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.request) {
      const currentOwnerId = activeViewingUserId || session?.user?.id;
      const affectsCurrentView = !currentOwnerId || currentOwnerId === json.ownerUserId;

      if (affectsCurrentView) {
        if (action === 'approve' && Array.isArray(json.updatedAccounts) && typeof setAccounts === 'function') {
          setAccounts(json.updatedAccounts);
        }
        if (json.updatedBudgetData && typeof setBudgetData === 'function') {
          setBudgetData((prev) => ({
            ...(prev || {}),
            fundRequests: json.updatedBudgetData.fundRequests,
            ...(action === 'approve' && Array.isArray(json.updatedBudgetData.debitHistory)
              ? { debitHistory: json.updatedBudgetData.debitHistory }
              : {}),
          }));
        }
      }
      if (typeof onSyncFundRequests === 'function') onSyncFundRequests();
      return {
        mode: 'cloud',
        request: json.request,
        requesterEmailStatus: json.requesterEmailStatus,
      };
    }
    if (res.status !== 503 || json.code !== 'SUPABASE_UNCONFIGURED') {
      throw new Error(json.error || `Failed to ${action} request.`);
    }
  }

  // Local / Demo fallback
  const actorEmail = session?.user?.email || 'admin@local';
  const actorName = session?.user?.user_metadata?.full_name || 'Admin';

  let result;
  if (action === 'approve') {
    result = applyApprovedFundRequest({
      request,
      accounts,
      budgetData,
      approverEmail: actorEmail,
      approverName: actorName,
      reviewNote,
    });
  } else if (action === 'reject') {
    result = applyRejectedFundRequest({
      request,
      budgetData,
      approverEmail: actorEmail,
      approverName: actorName,
      reviewNote,
    });
  } else {
    result = applyCancelledFundRequest({
      request,
      budgetData,
      actorEmail,
    });
  }

  if (!result.ok) {
    throw new Error(result.error);
  }

  if (action === 'approve' && Array.isArray(result.updatedAccounts) && typeof setAccounts === 'function') {
    setAccounts(result.updatedAccounts);
  }
  if (typeof setBudgetData === 'function') {
    setBudgetData(result.updatedBudgetData);
  }
  if (typeof onSyncFundRequests === 'function') onSyncFundRequests();

  return {
    mode: 'local',
    request: result.updatedRequest,
    requesterEmailStatus: { status: 'skipped' },
  };
}

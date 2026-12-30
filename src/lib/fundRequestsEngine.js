export const FUND_REQUEST_TYPES = {
  WITHDRAW: 'withdraw',
  TRANSFER: 'transfer',
};

export const FUND_REQUEST_STATUSES = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export const MAX_REQUEST_AMOUNT = 1_000_000_000;

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPesoPlain(amount) {
  const num = Number(amount) || 0;
  return `₱${num.toLocaleString('en-PH', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateRequestReference(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `REQ-${y}${m}${day}-${rand}`;
}

export function validateFundRequestInput({
  type,
  fromAccountId,
  toAccountId,
  amount,
  accounts = [],
  note = '',
  destinationLabel = '',
}) {
  const safeType =
    type === FUND_REQUEST_TYPES.TRANSFER ? FUND_REQUEST_TYPES.TRANSFER : FUND_REQUEST_TYPES.WITHDRAW;
  const numAmount = Math.round((Number(amount) || 0) * 100) / 100;

  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return { valid: false, error: 'Please enter a valid amount greater than ₱0.' };
  }
  if (numAmount > MAX_REQUEST_AMOUNT) {
    return { valid: false, error: 'Amount exceeds the maximum allowed single request limit.' };
  }

  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const fromAccount = safeAccounts.find((a) => String(a.id) === String(fromAccountId));
  if (!fromAccount) {
    return { valid: false, error: 'Please choose a valid source account.' };
  }

  const fromBalance = Number(fromAccount.balance) || 0;
  if (numAmount > fromBalance) {
    return {
      valid: false,
      error: `Insufficient funds in ${fromAccount.name}. Available balance is ${formatPesoPlain(fromBalance)}.`,
    };
  }

  let toAccount = null;
  if (safeType === FUND_REQUEST_TYPES.TRANSFER) {
    toAccount = safeAccounts.find((a) => String(a.id) === String(toAccountId));
    if (!toAccount) {
      return { valid: false, error: 'Please choose a destination account for this transfer.' };
    }
    if (String(toAccount.id) === String(fromAccount.id)) {
      return { valid: false, error: 'Source and destination accounts must be different.' };
    }
  }

  const cleanNote = String(note || '').trim().slice(0, 280);
  const cleanDestination =
    safeType === FUND_REQUEST_TYPES.TRANSFER
      ? toAccount.name
      : String(destinationLabel || '').trim().slice(0, 120) || 'Cash / External Withdrawal';

  return {
    valid: true,
    type: safeType,
    amount: numAmount,
    fromAccount,
    toAccount,
    note: cleanNote,
    destinationLabel: cleanDestination,
  };
}

export function appendTrailEvent(request, event) {
  const existing = Array.isArray(request?.trail) ? request.trail : [];
  const entry = {
    id: `trl-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    action: event.action || 'updated',
    actorEmail: String(event.actorEmail || '').trim(),
    actorRole: event.actorRole || 'user',
    timestamp: event.timestamp || new Date().toISOString(),
    summary: String(event.summary || '').trim(),
    detail: String(event.detail || '').trim(),
  };
  return [...existing, entry];
}

export function createFundRequestRecord({
  type,
  fromAccount,
  toAccount = null,
  amount,
  note = '',
  destinationLabel = '',
  ownerUserId = 'local',
  requesterEmail = 'account@local',
  requesterName = 'Account User',
  nowIso = new Date().toISOString(),
}) {
  const id = `fr-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const referenceCode = generateRequestReference(new Date(nowIso));
  const fromBefore = Number(fromAccount?.balance) || 0;
  const toBefore = toAccount ? Number(toAccount.balance) || 0 : null;
  const projectedFromAfter = Math.round((fromBefore - amount) * 100) / 100;
  const projectedToAfter = toAccount ? Math.round((toBefore + amount) * 100) / 100 : null;

  const isTransfer = type === FUND_REQUEST_TYPES.TRANSFER;
  const destLabel = isTransfer
    ? toAccount?.name || 'Destination Account'
    : destinationLabel || 'Cash / External Withdrawal';

  const summaryText = isTransfer
    ? `Requested transfer of ${formatPesoPlain(amount)} from ${fromAccount.name} to ${destLabel}`
    : `Requested withdrawal of ${formatPesoPlain(amount)} from ${fromAccount.name} (${destLabel})`;

  return {
    id,
    referenceCode,
    type,
    status: FUND_REQUEST_STATUSES.PENDING,
    ownerUserId: String(ownerUserId || 'local'),
    requesterEmail: String(requesterEmail || ''),
    requesterName: String(requesterName || requesterEmail || 'User'),
    fromAccountId: String(fromAccount.id),
    fromAccountName: fromAccount.name,
    toAccountId: isTransfer && toAccount ? String(toAccount.id) : null,
    toAccountName: isTransfer && toAccount ? toAccount.name : null,
    destinationLabel: destLabel,
    amount,
    note,
    beforeBalances: {
      from: fromBefore,
      to: toBefore,
    },
    projectedBalances: {
      from: projectedFromAfter,
      to: projectedToAfter,
    },
    afterBalances: null,
    createdAt: nowIso,
    reviewedAt: null,
    reviewedByEmail: null,
    reviewedByName: null,
    reviewNote: '',
    linkedTxIds: [],
    emailNotifications: {
      adminAlert: { status: 'pending', recipients: [], error: null, sentAt: null },
      requesterDecision: { status: 'not_sent', recipient: null, error: null, sentAt: null },
    },
    trail: [
      {
        id: `trl-submit-${Date.now()}`,
        action: 'submitted',
        actorEmail: String(requesterEmail || ''),
        actorRole: 'requester',
        timestamp: nowIso,
        summary: summaryText,
        detail: note ? `Note: ${note}` : 'Waiting for administrator approval before balances update.',
      },
    ],
  };
}

/**
 * Atomically approves a pending fund request:
 * - Guards against non-pending status (idempotency)
 * - Re-checks live account existence & sufficient funds
 * - Updates source (and destination for transfer) balances
 * - Logs linked passbook entries in budgetData.debitHistory
 * - Appends Approved & Executed audit trail event
 */
export function applyApprovedFundRequest({
  request,
  accounts = [],
  budgetData = {},
  approverEmail = 'admin@local',
  approverName = 'Admin',
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  if (!request || typeof request !== 'object') {
    return { ok: false, error: 'Request not found.' };
  }
  if (request.status !== FUND_REQUEST_STATUSES.PENDING) {
    return {
      ok: false,
      error: `Request ${request.referenceCode} is already ${request.status} and cannot be approved again.`,
    };
  }

  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const fromAcc = safeAccounts.find((a) => String(a.id) === String(request.fromAccountId));
  if (!fromAcc) {
    return { ok: false, error: `Source account "${request.fromAccountName}" no longer exists.` };
  }

  const amount = Math.round((Number(request.amount) || 0) * 100) / 100;
  const liveFromBefore = Number(fromAcc.balance) || 0;
  if (amount <= 0 || amount > liveFromBefore) {
    return {
      ok: false,
      error: `Insufficient live balance in ${fromAcc.name}. Available: ${formatPesoPlain(liveFromBefore)}, Requested: ${formatPesoPlain(amount)}.`,
    };
  }

  const isTransfer = request.type === FUND_REQUEST_TYPES.TRANSFER;
  let toAcc = null;
  if (isTransfer) {
    toAcc = safeAccounts.find((a) => String(a.id) === String(request.toAccountId));
    if (!toAcc) {
      return { ok: false, error: `Destination account "${request.toAccountName}" no longer exists.` };
    }
    if (String(toAcc.id) === String(fromAcc.id)) {
      return { ok: false, error: 'Source and destination accounts cannot be identical.' };
    }
  }

  const liveToBefore = toAcc ? Number(toAcc.balance) || 0 : null;
  const liveFromAfter = Math.round((liveFromBefore - amount) * 100) / 100;
  const liveToAfter = toAcc ? Math.round((liveToBefore + amount) * 100) / 100 : null;

  const updatedAccounts = safeAccounts.map((acc) => {
    if (String(acc.id) === String(fromAcc.id)) {
      return { ...acc, balance: liveFromAfter };
    }
    if (toAcc && String(acc.id) === String(toAcc.id)) {
      return { ...acc, balance: liveToAfter };
    }
    return acc;
  });

  const dateStr = nowIso.slice(0, 10);
  const period = Number(dateStr.slice(8, 10)) <= 15 ? '5th' : '20th';
  const baseId = Date.now();
  const debitTxId = `frtx-out-${baseId}`;
  const creditTxId = isTransfer ? `frtx-in-${baseId + 1}` : null;
  const noteSuffix = request.note ? ` — ${request.note}` : '';

  const newDebitEntries = [
    {
      id: debitTxId,
      date: dateStr,
      accountId: fromAcc.id,
      accountName: fromAcc.name,
      amount,
      isCredit: false,
      excludeFromBudget: true,
      period,
      requestId: request.id,
      requestRef: request.referenceCode,
      description: isTransfer
        ? `Transfer to ${toAcc.name} [${request.referenceCode}]${noteSuffix}`
        : `Withdrawal (${request.destinationLabel}) [${request.referenceCode}]${noteSuffix}`,
    },
  ];

  if (isTransfer && toAcc && creditTxId) {
    newDebitEntries.unshift({
      id: creditTxId,
      date: dateStr,
      accountId: toAcc.id,
      accountName: toAcc.name,
      amount,
      isCredit: true,
      excludeFromBudget: true,
      period,
      requestId: request.id,
      requestRef: request.referenceCode,
      description: `Transfer from ${fromAcc.name} [${request.referenceCode}]${noteSuffix}`,
    });
  }

  const cleanReviewNote = String(reviewNote || '').trim().slice(0, 280);
  const balanceDetail = isTransfer
    ? `${fromAcc.name}: ${formatPesoPlain(liveFromBefore)} → ${formatPesoPlain(liveFromAfter)} | ${toAcc.name}: ${formatPesoPlain(liveToBefore)} → ${formatPesoPlain(liveToAfter)}`
    : `${fromAcc.name}: ${formatPesoPlain(liveFromBefore)} → ${formatPesoPlain(liveFromAfter)}`;

  const updatedRequest = {
    ...request,
    status: FUND_REQUEST_STATUSES.APPROVED,
    beforeBalances: { from: liveFromBefore, to: liveToBefore },
    afterBalances: { from: liveFromAfter, to: liveToAfter },
    reviewedAt: nowIso,
    reviewedByEmail: String(approverEmail || ''),
    reviewedByName: String(approverName || approverEmail || 'Admin'),
    reviewNote: cleanReviewNote,
    linkedTxIds: creditTxId ? [debitTxId, creditTxId] : [debitTxId],
    trail: appendTrailEvent(request, {
      action: 'approved',
      actorEmail: approverEmail,
      actorRole: 'admin',
      timestamp: nowIso,
      summary: `Approved & executed by ${approverName || approverEmail}`,
      detail: cleanReviewNote ? `${balanceDetail} · Admin note: ${cleanReviewNote}` : balanceDetail,
    }),
  };

  const existingRequests = Array.isArray(budgetData?.fundRequests) ? budgetData.fundRequests : [];
  const nextFundRequests = existingRequests.some((r) => r.id === request.id)
    ? existingRequests.map((r) => (r.id === request.id ? updatedRequest : r))
    : [updatedRequest, ...existingRequests];

  const existingDebitHistory = Array.isArray(budgetData?.debitHistory) ? budgetData.debitHistory : [];
  const updatedBudgetData = {
    ...(budgetData || {}),
    debitHistory: [...newDebitEntries, ...existingDebitHistory],
    fundRequests: nextFundRequests,
  };

  return {
    ok: true,
    updatedRequest,
    updatedAccounts,
    updatedBudgetData,
  };
}

export function applyRejectedFundRequest({
  request,
  budgetData = {},
  approverEmail = 'admin@local',
  approverName = 'Admin',
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  if (!request || typeof request !== 'object') {
    return { ok: false, error: 'Request not found.' };
  }
  if (request.status !== FUND_REQUEST_STATUSES.PENDING) {
    return {
      ok: false,
      error: `Request ${request.referenceCode} is already ${request.status}.`,
    };
  }

  const cleanReviewNote = String(reviewNote || '').trim().slice(0, 280);
  const updatedRequest = {
    ...request,
    status: FUND_REQUEST_STATUSES.REJECTED,
    reviewedAt: nowIso,
    reviewedByEmail: String(approverEmail || ''),
    reviewedByName: String(approverName || approverEmail || 'Admin'),
    reviewNote: cleanReviewNote,
    trail: appendTrailEvent(request, {
      action: 'rejected',
      actorEmail: approverEmail,
      actorRole: 'admin',
      timestamp: nowIso,
      summary: `Rejected by ${approverName || approverEmail}`,
      detail: cleanReviewNote
        ? `Reason: ${cleanReviewNote} · Account balances unchanged.`
        : 'No balances were modified.',
    }),
  };

  const existingRequests = Array.isArray(budgetData?.fundRequests) ? budgetData.fundRequests : [];
  const nextFundRequests = existingRequests.some((r) => r.id === request.id)
    ? existingRequests.map((r) => (r.id === request.id ? updatedRequest : r))
    : [updatedRequest, ...existingRequests];

  return {
    ok: true,
    updatedRequest,
    updatedBudgetData: {
      ...(budgetData || {}),
      fundRequests: nextFundRequests,
    },
  };
}

export function applyCancelledFundRequest({
  request,
  budgetData = {},
  actorEmail = 'user@local',
  nowIso = new Date().toISOString(),
}) {
  if (!request || typeof request !== 'object') {
    return { ok: false, error: 'Request not found.' };
  }
  if (request.status !== FUND_REQUEST_STATUSES.PENDING) {
    return {
      ok: false,
      error: `Only pending requests can be cancelled (current status: ${request.status}).`,
    };
  }

  const updatedRequest = {
    ...request,
    status: FUND_REQUEST_STATUSES.CANCELLED,
    reviewedAt: nowIso,
    trail: appendTrailEvent(request, {
      action: 'cancelled',
      actorEmail,
      actorRole: 'requester',
      timestamp: nowIso,
      summary: 'Cancelled by requester before review',
      detail: 'No account balances were modified.',
    }),
  };

  const existingRequests = Array.isArray(budgetData?.fundRequests) ? budgetData.fundRequests : [];
  const nextFundRequests = existingRequests.map((r) => (r.id === request.id ? updatedRequest : r));

  return {
    ok: true,
    updatedRequest,
    updatedBudgetData: {
      ...(budgetData || {}),
      fundRequests: nextFundRequests,
    },
  };
}

export function renderAdminRequestAlertEmail(request) {
  const isTransfer = request.type === FUND_REQUEST_TYPES.TRANSFER;
  const actionLabel = isTransfer ? 'Account Transfer' : 'Cash Withdrawal';
  const amountStr = formatPesoPlain(request.amount);
  const subject = `[Approval Needed] ${actionLabel} of ${amountStr} (${request.referenceCode})`;

  const routeText = isTransfer
    ? `${escapeHtml(request.fromAccountName)} → ${escapeHtml(request.toAccountName)}`
    : `${escapeHtml(request.fromAccountName)} → ${escapeHtml(request.destinationLabel)}`;

  const fromBefore = formatPesoPlain(request.beforeBalances?.from);
  const fromProj = formatPesoPlain(request.projectedBalances?.from);
  const toLine = isTransfer
    ? `<tr><td style="padding:8px 0;color:#98989f;font-size:13px;">Destination After Approval</td><td align="right" style="padding:8px 0;font-family:monospace;font-size:13px;color:#10b981;font-weight:700;">${escapeHtml(formatPesoPlain(request.beforeBalances?.to))} → ${escapeHtml(formatPesoPlain(request.projectedBalances?.to))}</td></tr>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px 12px;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#f4f4f5;">
  <div style="max-width:560px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
    <div style="padding:22px 24px;border-bottom:1px solid #27272a;">
      <div style="font-size:11px;font-weight:700;color:#f59e0b;letter-spacing:0.04em;">ADMIN APPROVAL REQUIRED · ${escapeHtml(request.referenceCode)}</div>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:700;color:#ffffff;">${escapeHtml(actionLabel)}: ${escapeHtml(amountStr)}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#a1a1aa;">Submitted by ${escapeHtml(request.requesterName)} (${escapeHtml(request.requesterEmail)})</p>
    </div>
    <div style="padding:20px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;color:#98989f;font-size:13px;">Route</td>
          <td align="right" style="padding:8px 0;font-size:13px;color:#ffffff;font-weight:600;">${routeText}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#98989f;font-size:13px;">Source After Approval</td>
          <td align="right" style="padding:8px 0;font-family:monospace;font-size:13px;color:#f4f4f5;font-weight:700;">${escapeHtml(fromBefore)} → ${escapeHtml(fromProj)}</td>
        </tr>
        ${toLine}
        <tr>
          <td style="padding:8px 0;color:#98989f;font-size:13px;">Purpose / Note</td>
          <td align="right" style="padding:8px 0;font-size:13px;color:#e4e4e7;">${escapeHtml(request.note || 'No note provided')}</td>
        </tr>
      </table>
      <div style="margin-top:18px;padding:12px 14px;border-radius:12px;background:#27272a;font-size:12px;color:#d4d4d8;line-height:1.5;">
        No account balances have changed yet. Open <strong>Budget App → Approvals</strong> or <strong>Account Dashboard</strong> to approve or reject this request.
      </div>
    </div>
  </div>
</body>
</html>`;

  return { subject, html };
}

export function renderRequesterDecisionEmail(request) {
  const isApproved = request.status === FUND_REQUEST_STATUSES.APPROVED;
  const isTransfer = request.type === FUND_REQUEST_TYPES.TRANSFER;
  const actionLabel = isTransfer ? 'Transfer' : 'Withdrawal';
  const amountStr = formatPesoPlain(request.amount);
  const statusWord = isApproved ? 'Approved & Executed' : 'Rejected';
  const accent = isApproved ? '#10b981' : '#f43f5e';

  const subject = `[${statusWord}] ${actionLabel} of ${amountStr} (${request.referenceCode})`;
  const routeText = isTransfer
    ? `${escapeHtml(request.fromAccountName)} → ${escapeHtml(request.toAccountName)}`
    : `${escapeHtml(request.fromAccountName)} → ${escapeHtml(request.destinationLabel)}`;

  const balanceBlock = isApproved && request.afterBalances
    ? `<tr>
        <td style="padding:8px 0;color:#98989f;font-size:13px;">Updated Source Balance</td>
        <td align="right" style="padding:8px 0;font-family:monospace;font-size:13px;color:#10b981;font-weight:700;">${escapeHtml(formatPesoPlain(request.afterBalances.from))}</td>
      </tr>${
        isTransfer && request.afterBalances.to !== null
          ? `<tr>
              <td style="padding:8px 0;color:#98989f;font-size:13px;">Updated Destination Balance</td>
              <td align="right" style="padding:8px 0;font-family:monospace;font-size:13px;color:#10b981;font-weight:700;">${escapeHtml(formatPesoPlain(request.afterBalances.to))}</td>
            </tr>`
          : ''
      }`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px 12px;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#f4f4f5;">
  <div style="max-width:560px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
    <div style="padding:22px 24px;border-bottom:1px solid #27272a;">
      <div style="font-size:11px;font-weight:700;color:${accent};letter-spacing:0.04em;">${escapeHtml(statusWord.toUpperCase())} · ${escapeHtml(request.referenceCode)}</div>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:700;color:#ffffff;">${escapeHtml(actionLabel)}: ${escapeHtml(amountStr)}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#a1a1aa;">Reviewed by ${escapeHtml(request.reviewedByName || request.reviewedByEmail || 'Administrator')}</p>
    </div>
    <div style="padding:20px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;color:#98989f;font-size:13px;">Route</td>
          <td align="right" style="padding:8px 0;font-size:13px;color:#ffffff;font-weight:600;">${routeText}</td>
        </tr>
        ${balanceBlock}
        <tr>
          <td style="padding:8px 0;color:#98989f;font-size:13px;">Admin Note</td>
          <td align="right" style="padding:8px 0;font-size:13px;color:#e4e4e7;">${escapeHtml(request.reviewNote || 'No additional note')}</td>
        </tr>
      </table>
      <div style="margin-top:18px;padding:12px 14px;border-radius:12px;background:#27272a;font-size:12px;color:#d4d4d8;line-height:1.5;">
        ${
          isApproved
            ? 'Your account balances and passbook logs have been updated automatically.'
            : 'This request was declined. No account balances were changed.'
        }
      </div>
    </div>
  </div>
</body>
</html>`;

  return { subject, html };
}

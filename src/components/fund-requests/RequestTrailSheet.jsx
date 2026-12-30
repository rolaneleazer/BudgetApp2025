import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Clock,
  Mail,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Dialog, SheetContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { cn, formatPeso } from '@/lib/utils';
import { FUND_REQUEST_STATUSES, FUND_REQUEST_TYPES } from '@/lib/fundRequestsEngine';
import { reviewFundRequest } from '@/lib/fundRequestsClient';

export function formatRequestTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStatusMeta(status) {
  switch (status) {
    case FUND_REQUEST_STATUSES.APPROVED:
      return {
        label: 'Approved & Executed',
        shortLabel: 'Approved',
        icon: CheckCircle2,
        textClass: 'text-emerald-600 dark:text-emerald-400',
        bgClass: 'bg-emerald-500/12 border-emerald-500/30',
      };
    case FUND_REQUEST_STATUSES.REJECTED:
      return {
        label: 'Rejected',
        shortLabel: 'Rejected',
        icon: XCircle,
        textClass: 'text-rose-600 dark:text-rose-400',
        bgClass: 'bg-rose-500/12 border-rose-500/30',
      };
    case FUND_REQUEST_STATUSES.CANCELLED:
      return {
        label: 'Cancelled',
        shortLabel: 'Cancelled',
        icon: Ban,
        textClass: 'text-muted-foreground',
        bgClass: 'bg-secondary border-border',
      };
    default:
      return {
        label: 'Pending Approval',
        shortLabel: 'Pending',
        icon: Clock,
        textClass: 'text-amber-600 dark:text-amber-400',
        bgClass: 'bg-amber-500/12 border-amber-500/35',
      };
  }
}

export default function RequestTrailSheet({
  request,
  open,
  onOpenChange,
  isAdmin = false,
  session,
  activeViewingUserId = null,
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  onUpdated,
  onSyncFundRequests,
}) {
  const [reviewNote, setReviewNote] = useState('');
  const [confirmAction, setConfirmAction] = useState(null); // 'approve' | 'reject' | 'cancel' | null
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (open) {
      setReviewNote('');
      setConfirmAction(null);
      setProcessing(false);
    }
  }, [open, request?.id]);

  if (!request) return null;

  const isPending = request.status === FUND_REQUEST_STATUSES.PENDING;
  const isTransfer = request.type === FUND_REQUEST_TYPES.TRANSFER;
  const statusMeta = getStatusMeta(request.status);
  const StatusIcon = statusMeta.icon;
  const fmt = (v) => formatPeso(v, fakeMode);

  const canCancel =
    isPending &&
    (!session?.user?.id ||
      request.ownerUserId === session.user.id ||
      request.ownerUserId === 'local' ||
      isAdmin);

  const handleAction = async (action) => {
    setProcessing(true);
    try {
      const res = await reviewFundRequest({
        session,
        request,
        action,
        reviewNote: reviewNote.trim(),
        activeViewingUserId,
        accounts,
        setAccounts,
        budgetData,
        setBudgetData,
        onSyncFundRequests,
      });

      if (action === 'approve') {
        const emailNote =
          res.requesterEmailStatus?.status === 'sent'
            ? 'Confirmation email sent to requester.'
            : 'Balances and passbook logs updated.';
        toast.success(`Approved ${request.referenceCode}`, { description: emailNote });
      } else if (action === 'reject') {
        toast.success(`Rejected ${request.referenceCode}`, {
          description: 'No balances were changed.',
        });
      } else {
        toast.success(`Cancelled ${request.referenceCode}`);
      }

      if (typeof onUpdated === 'function') onUpdated(res.request);
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || `Could not ${action} request.`);
    } finally {
      setProcessing(false);
      setConfirmAction(null);
    }
  };

  const adminAlert = request.emailNotifications?.adminAlert;
  const requesterEmail = request.emailNotifications?.requesterDecision;
  const trail = Array.isArray(request.trail) ? request.trail : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] md:max-w-[560px] md:mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-3 border-b border-border/75 shrink-0">
          <div className="min-w-0">
            <DialogTitle className="text-[17px] font-bold tracking-tight flex items-center gap-2">
              <span>{isTransfer ? 'Transfer Request' : 'Withdrawal Request'}</span>
            </DialogTitle>
            <DialogDescription className="text-xs font-mono tabular-nums">
              {request.referenceCode} · {formatRequestTimestamp(request.createdAt)}
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close request trail"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Status + Amount Hero */}
          <div className={cn('rounded-2xl border p-4 space-y-2.5', statusMeta.bgClass)}>
            <div className="flex items-center justify-between gap-2">
              <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', statusMeta.textClass)}>
                <StatusIcon className="h-4 w-4" />
                {statusMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                {isTransfer ? <ArrowDownUp className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                {isTransfer ? 'Account Transfer' : 'Cash Withdrawal'}
              </span>
            </div>

            <div className="font-mono tabular-nums text-2xl font-bold text-foreground">
              {fmt(request.amount)}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-foreground/90 font-medium">
              <span>{request.fromAccountName}</span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{isTransfer ? request.toAccountName : request.destinationLabel}</span>
            </div>

            <div className="text-xs text-muted-foreground">
              Requested by <strong className="text-foreground">{request.requesterName || request.requesterEmail}</strong>
              {request.requesterEmail ? ` (${request.requesterEmail})` : ''}
            </div>

            {request.note && (
              <div className="pt-2 border-t border-border/50 text-xs text-foreground/90">
                <span className="text-muted-foreground">Note: </span>
                {request.note}
              </div>
            )}
          </div>

          {/* Balance Impact Card */}
          <div className="rounded-2xl border border-border bg-card p-3.5 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground">
              {request.afterBalances ? 'Executed Balance Change' : 'Projected Balance Change (Upon Approval)'}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground truncate">{request.fromAccountName}</span>
              <span className="font-mono tabular-nums flex items-center gap-1.5 shrink-0">
                <span className="text-muted-foreground">{fmt(request.beforeBalances?.from ?? 0)}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <strong className="text-rose-600 dark:text-rose-400">
                  {fmt(
                    request.afterBalances
                      ? request.afterBalances.from
                      : request.projectedBalances?.from ?? 0
                  )}
                </strong>
              </span>
            </div>

            {isTransfer && (
              <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-border/60">
                <span className="font-medium text-foreground truncate">{request.toAccountName}</span>
                <span className="font-mono tabular-nums flex items-center gap-1.5 shrink-0">
                  <span className="text-muted-foreground">{fmt(request.beforeBalances?.to ?? 0)}</span>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {fmt(
                      request.afterBalances
                        ? request.afterBalances.to
                        : request.projectedBalances?.to ?? 0
                    )}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Email Notification Delivery Status */}
          <div className="rounded-2xl border border-border bg-card p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Mail className="h-3.5 w-3.5 text-primary" />
              Notification Delivery
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Admin Alert Email</span>
                <span
                  className={cn(
                    'font-medium',
                    adminAlert?.status === 'sent'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : adminAlert?.status === 'failed'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-muted-foreground'
                  )}
                >
                  {adminAlert?.status === 'sent'
                    ? 'Sent'
                    : adminAlert?.status === 'failed'
                      ? 'Failed (In-App Active)'
                      : 'In-App Only'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Requester Decision Email</span>
                <span
                  className={cn(
                    'font-medium',
                    requesterEmail?.status === 'sent'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : requesterEmail?.status === 'failed'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-muted-foreground'
                  )}
                >
                  {requesterEmail?.status === 'sent'
                    ? 'Sent'
                    : requesterEmail?.status === 'failed'
                      ? 'Failed'
                      : isPending
                        ? 'Sends after review'
                        : 'Not sent'}
                </span>
              </div>
            </div>
          </div>

          {/* Immutable Chronological Audit Trail */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              Audit Trail ({trail.length} {trail.length === 1 ? 'event' : 'events'})
            </div>
            <div className="space-y-0 border border-border rounded-2xl overflow-hidden bg-card">
              {trail.map((evt, idx) => (
                <div
                  key={evt.id || idx}
                  className={cn(
                    'px-3.5 py-3 flex items-start gap-3',
                    idx !== trail.length - 1 && 'border-b border-border/70'
                  )}
                >
                  <div className="mt-1 h-2.5 w-2.5 rounded-full bg-primary/80 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-semibold text-foreground">{evt.summary}</div>
                    {evt.detail && (
                      <div className="text-xs text-muted-foreground leading-relaxed">{evt.detail}</div>
                    )}
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums pt-0.5">
                      {formatRequestTimestamp(evt.timestamp)}
                      {evt.actorEmail && evt.actorEmail !== 'system' ? ` · ${evt.actorEmail}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Admin Review Box (Strictly when Admin & Pending) */}
          {isAdmin && isPending && (
            <div className="rounded-2xl border border-primary/35 bg-primary/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldCheck className="h-4 w-4" />
                Administrator Decision
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fr-review-note" className="text-xs text-muted-foreground">
                  Review Note (included in requester email &amp; audit trail)
                </Label>
                <Input
                  id="fr-review-note"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  maxLength={240}
                  placeholder="Optional approval note or rejection reason"
                  className="min-h-[44px] text-sm bg-card"
                />
              </div>

              {confirmAction ? (
                <div className="rounded-xl border border-border bg-card p-3 space-y-2.5">
                  <div className="text-xs font-medium text-foreground">
                    {confirmAction === 'approve'
                      ? `Confirm approving ${fmt(request.amount)}? Account balances and passbook logs will update immediately.`
                      : `Confirm rejecting ${request.referenceCode}? No balances will change.`}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="touch"
                      disabled={processing}
                      onClick={() => setConfirmAction(null)}
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      variant={confirmAction === 'approve' ? 'default' : 'destructive'}
                      size="touch"
                      disabled={processing}
                      onClick={() => handleAction(confirmAction)}
                    >
                      {processing
                        ? 'Processing...'
                        : confirmAction === 'approve'
                          ? 'Confirm Approve'
                          : 'Confirm Reject'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="destructive"
                    size="touch"
                    disabled={processing}
                    onClick={() => setConfirmAction('reject')}
                    className="gap-1.5"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    size="touch"
                    disabled={processing}
                    onClick={() => setConfirmAction('approve')}
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Requester Cancel Action (when Pending and not currently confirming Admin action) */}
          {canCancel && !confirmAction && (
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={processing}
                onClick={() => handleAction('cancel')}
                className="w-full text-xs text-muted-foreground"
              >
                Cancel This Pending Request
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Dialog>
  );
}

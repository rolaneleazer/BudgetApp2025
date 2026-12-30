import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Landmark,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Dialog, SheetContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { cn, formatPeso, parseCurrencyInputValue } from '@/lib/utils';
import { FUND_REQUEST_TYPES } from '@/lib/fundRequestsEngine';
import { submitFundRequest } from '@/lib/fundRequestsClient';

const WITHDRAW_PRESETS = [
  'ATM / Cash Out',
  'Bank Payout',
  'Personal Expense',
  'Family Support',
];

const QUICK_AMOUNTS = [1000, 5000, 10000, 20000];

export default function WithdrawTransferSheet({
  open,
  onOpenChange,
  initialMode = FUND_REQUEST_TYPES.WITHDRAW,
  initialAccountId = '',
  accounts = [],
  budgetData = {},
  setBudgetData,
  session,
  targetUserId = null,
  fakeMode = false,
  onSubmitted,
  onSyncFundRequests,
}) {
  const [mode, setMode] = useState(initialMode);
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('ATM / Cash Out');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sync defaults whenever the sheet opens
  useEffect(() => {
    if (!open) return;
    const safeMode =
      initialMode === FUND_REQUEST_TYPES.TRANSFER
        ? FUND_REQUEST_TYPES.TRANSFER
        : FUND_REQUEST_TYPES.WITHDRAW;
    setMode(safeMode);

    const firstId =
      initialAccountId && accounts.some((a) => String(a.id) === String(initialAccountId))
        ? String(initialAccountId)
        : accounts[0]?.id
          ? String(accounts[0].id)
          : '';
    setFromAccountId(firstId);

    const otherAcc = accounts.find((a) => String(a.id) !== firstId);
    setToAccountId(otherAcc ? String(otherAcc.id) : '');
    setAmountInput('');
    setDestinationLabel('ATM / Cash Out');
    setNote('');
  }, [open, initialMode, initialAccountId, accounts]);

  // Keep destination distinct if user picks the same source account
  useEffect(() => {
    if (mode !== FUND_REQUEST_TYPES.TRANSFER) return;
    if (fromAccountId && toAccountId === fromAccountId) {
      const nextDest = accounts.find((a) => String(a.id) !== String(fromAccountId));
      setToAccountId(nextDest ? String(nextDest.id) : '');
    }
  }, [mode, fromAccountId, toAccountId, accounts]);

  const fromAccount = useMemo(
    () => accounts.find((a) => String(a.id) === String(fromAccountId)) || null,
    [accounts, fromAccountId]
  );

  const destinationAccounts = useMemo(
    () => accounts.filter((a) => String(a.id) !== String(fromAccountId)),
    [accounts, fromAccountId]
  );

  const toAccount = useMemo(
    () => destinationAccounts.find((a) => String(a.id) === String(toAccountId)) || null,
    [destinationAccounts, toAccountId]
  );

  const parsedAmount = useMemo(() => {
    const val = parseCurrencyInputValue(amountInput);
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
  }, [amountInput]);

  const fromBalance = Number(fromAccount?.balance) || 0;
  const toBalance = toAccount ? Number(toAccount.balance) || 0 : 0;
  const projectedFromAfter = Math.round((fromBalance - parsedAmount) * 100) / 100;
  const projectedToAfter = Math.round((toBalance + parsedAmount) * 100) / 100;

  const isInsufficient = parsedAmount > fromBalance;
  const isTransfer = mode === FUND_REQUEST_TYPES.TRANSFER;
  const canSubmit =
    !submitting &&
    Boolean(fromAccount) &&
    parsedAmount > 0 &&
    !isInsufficient &&
    (!isTransfer || Boolean(toAccount));

  const fmt = (v) => formatPeso(v, fakeMode);

  const applyQuickAmount = (val) => {
    const clamped = Math.max(0, Math.min(fromBalance, Math.floor(val)));
    setAmountInput(clamped > 0 ? String(clamped) : '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const res = await submitFundRequest({
        session,
        targetUserId,
        payload: {
          type: mode,
          fromAccountId: fromAccount.id,
          toAccountId: isTransfer ? toAccount?.id : null,
          amount: parsedAmount,
          destinationLabel: isTransfer ? toAccount?.name : destinationLabel,
          note: note.trim(),
        },
        accounts,
        budgetData,
        setBudgetData,
        onSyncFundRequests,
      });

      const emailStatus = res.emailAlert?.status;
      const emailHint =
        emailStatus === 'sent'
          ? 'Admin email alert sent.'
          : emailStatus === 'failed'
            ? 'Queued in Approvals (email alert could not send).'
            : 'Queued in Approvals for admin review.';

      toast.success(`Request ${res.request.referenceCode} submitted`, {
        description: `${isTransfer ? 'Transfer' : 'Withdrawal'} of ${formatPeso(parsedAmount, false)} is pending admin approval. ${emailHint}`,
      });

      onOpenChange(false);
      if (typeof onSubmitted === 'function') onSubmitted(res.request);
    } catch (err) {
      toast.error(err?.message || 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] md:max-w-[540px] md:mx-auto">
        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-3 border-b border-border/75 shrink-0">
          <div className="min-w-0">
            <DialogTitle className="text-[18px] font-bold tracking-tight">
              {isTransfer ? 'Transfer Between Accounts' : 'Withdraw Money'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Submitted for admin approval — balances update once approved
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close withdraw and transfer sheet"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {/* Segmented Mode Switcher (44px+ iOS touch targets) */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-secondary/80 p-1">
              <button
                type="button"
                onClick={() => setMode(FUND_REQUEST_TYPES.WITHDRAW)}
                className={cn(
                  'min-h-[44px] rounded-xl flex items-center justify-center gap-2 text-sm font-semibold transition-all cursor-pointer',
                  !isTransfer
                    ? 'bg-card text-rose-600 dark:text-rose-400 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <ArrowUpRight className="h-4 w-4" />
                Withdraw
              </button>
              <button
                type="button"
                onClick={() => setMode(FUND_REQUEST_TYPES.TRANSFER)}
                disabled={accounts.length < 2}
                className={cn(
                  'min-h-[44px] rounded-xl flex items-center justify-center gap-2 text-sm font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                  isTransfer
                    ? 'bg-card text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <ArrowDownUp className="h-4 w-4" />
                Transfer
              </button>
            </div>

            {/* Source Account Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="fr-from-account" className="text-xs font-semibold text-foreground">
                  From Account
                </Label>
                {fromAccount && (
                  <span className="text-xs text-muted-foreground font-mono tabular-nums">
                    Available: <strong className="text-foreground">{fmt(fromBalance)}</strong>
                  </span>
                )}
              </div>
              <NativeSelect
                id="fr-from-account"
                value={fromAccountId}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="min-h-[48px] text-sm font-medium"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} — {formatPeso(acc.balance, fakeMode)} ({acc.type || 'Account'})
                  </option>
                ))}
              </NativeSelect>
            </div>

            {/* Destination: To Account (Transfer) OR Cash Out Label (Withdraw) */}
            {isTransfer ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="fr-to-account" className="text-xs font-semibold text-foreground">
                    To Account
                  </Label>
                  {toAccount && (
                    <span className="text-xs text-muted-foreground font-mono tabular-nums">
                      Current: <strong className="text-foreground">{fmt(toBalance)}</strong>
                    </span>
                  )}
                </div>
                {destinationAccounts.length === 0 ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-700 dark:text-amber-300">
                    Add at least one more account before transferring between accounts.
                  </div>
                ) : (
                  <NativeSelect
                    id="fr-to-account"
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="min-h-[48px] text-sm font-medium"
                  >
                    {destinationAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} — {formatPeso(acc.balance, fakeMode)} ({acc.type || 'Account'})
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="fr-dest-label" className="text-xs font-semibold text-foreground">
                  Withdrawal Destination
                </Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {WITHDRAW_PRESETS.map((preset) => {
                    const active = destinationLabel === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDestinationLabel(preset)}
                        className={cn(
                          'min-h-[40px] rounded-xl border px-3 text-xs font-medium text-left transition-colors cursor-pointer truncate',
                          active
                            ? 'border-primary/45 bg-primary/12 text-primary font-semibold'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <Input
                  id="fr-dest-label"
                  value={destinationLabel}
                  onChange={(e) => setDestinationLabel(e.target.value)}
                  placeholder="Or type custom destination (e.g. GCash, Cash Out)"
                  className="min-h-[44px] text-sm"
                />
              </div>
            )}

            {/* Amount Entry with Live Comma Formatting + Quick Chips */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="fr-amount" className="text-xs font-semibold text-foreground">
                  Amount (PHP)
                </Label>
                {fromBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => applyQuickAmount(fromBalance)}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Use Full Balance
                  </button>
                )}
              </div>
              <CurrencyInput
                id="fr-amount"
                value={amountInput}
                onValueChange={(val) => setAmountInput(val)}
                placeholder="0"
                className="min-h-[54px] text-xl font-bold font-mono tabular-nums"
              />

              {/* Quick Tap Amount Helpers (40px+ thumb buttons) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={amt > fromBalance}
                    onClick={() => applyQuickAmount(amt)}
                    className="min-h-[38px] rounded-xl border border-border bg-secondary/60 hover:bg-secondary px-3 text-xs font-mono font-semibold tabular-nums text-foreground transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    ₱{amt.toLocaleString()}
                  </button>
                ))}
                {fromBalance >= 100 && (
                  <button
                    type="button"
                    onClick={() => applyQuickAmount(fromBalance * 0.5)}
                    className="min-h-[38px] rounded-xl border border-border bg-secondary/60 hover:bg-secondary px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer"
                  >
                    50%
                  </button>
                )}
              </div>

              {isInsufficient && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Exceeds available balance in <strong>{fromAccount?.name}</strong> ({fmt(fromBalance)}).
                  </span>
                </div>
              )}
            </div>

            {/* Live Before -> After Balance Preview */}
            {fromAccount && parsedAmount > 0 && !isInsufficient && (
              <div className="rounded-2xl border border-border bg-secondary/45 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Landmark className="h-3.5 w-3.5 text-primary" />
                    Projected Balance After Approval
                  </span>
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Pending Sign-Off
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground truncate">{fromAccount.name}</span>
                  <span className="font-mono tabular-nums flex items-center gap-1.5 shrink-0">
                    <span className="text-muted-foreground">{fmt(fromBalance)}</span>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <strong className="text-rose-600 dark:text-rose-400">
                      {fmt(projectedFromAfter)}
                    </strong>
                  </span>
                </div>

                {isTransfer && toAccount && (
                  <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-border/60">
                    <span className="font-medium text-foreground truncate">{toAccount.name}</span>
                    <span className="font-mono tabular-nums flex items-center gap-1.5 shrink-0">
                      <span className="text-muted-foreground">{fmt(toBalance)}</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {fmt(projectedToAfter)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Purpose / Reason Note */}
            <div className="space-y-1.5">
              <Label htmlFor="fr-note" className="text-xs font-semibold text-foreground">
                Purpose / Note <span className="font-normal text-muted-foreground">(Optional)</span>
              </Label>
              <Input
                id="fr-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={240}
                placeholder={
                  isTransfer
                    ? 'e.g. Move savings to emergency buffer'
                    : 'e.g. Weekly cash allowance, grocery run'
                }
                className="min-h-[46px] text-sm"
              />
            </div>

            {/* Approval Requirement Explanation */}
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-800 dark:text-amber-300">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Admin approval required:</strong> Submitting notifies the administrator by email and in-app alert. Your account balance will update automatically once approved.
              </div>
            </div>
          </div>

          {/* Sticky Bottom CTA */}
          <div className="border-t border-border/75 bg-card px-5 py-3.5 shrink-0">
            <Button
              type="submit"
              disabled={!canSubmit}
              size="touch"
              className="w-full min-h-[50px] text-sm font-semibold gap-2"
            >
              {submitting ? (
                <>
                  <Clock className="h-4 w-4 animate-spin" />
                  Submitting Request...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {parsedAmount > 0
                    ? `Request ${isTransfer ? 'Transfer' : 'Withdrawal'} · ${formatPeso(parsedAmount, false)}`
                    : `Submit ${isTransfer ? 'Transfer' : 'Withdrawal'} for Approval`}
                </>
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Dialog>
  );
}

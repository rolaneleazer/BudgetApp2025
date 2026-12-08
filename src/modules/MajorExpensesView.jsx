import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Target, Check, RotateCcw, Pencil, Trash2 } from 'lucide-react';
import { KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress, EmptyState } from '@/components/ui/primitives';
import { cn, formatPeso } from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

export default function MajorExpensesView({
  majorExpenses = [],
  setMajorExpenses,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [view, setView] = useState('active');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', budget: '', actual: '', date: '' });

  const active = useMemo(() => majorExpenses.filter((e) => !e.done), [majorExpenses]);
  const completed = useMemo(() => majorExpenses.filter((e) => e.done), [majorExpenses]);

  const totalBudget = active.reduce((s, e) => s + (Number(e.budget) || 0), 0);
  const totalSpent = active.reduce((s, e) => s + (Number(e.actual) || 0), 0);
  const onTrackCount = active.filter((e) => (Number(e.budget) || 0) > 0 && (Number(e.actual) || 0) <= (Number(e.budget) || 0)).length;
  const onTrackPct = active.length > 0 ? Math.round((onTrackCount / active.length) * 100) : 100;

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: '', budget: '', actual: '0', date: '' });
    setDialogOpen(true);
  };

  const openEdit = (goal) => {
    setEditingId(goal.id);
    setForm({
      name: goal.name || '',
      budget: String(goal.budget ?? 0),
      actual: String(goal.actual ?? 0),
      date: goal.date || '',
    });
    setDialogOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = form.name.trim();
    if (!name) {
      toast.error('Please enter a goal or milestone name.');
      return;
    }
    const payload = {
      name,
      budget: Math.max(0, Number(form.budget) || 0),
      actual: Math.max(0, Number(form.actual) || 0),
      date: form.date || '',
    };
    if (editingId) {
      setMajorExpenses((prev) => prev.map((g) => (g.id === editingId ? { ...g, ...payload } : g)));
      toast.success(`Updated ${name}`);
    } else {
      setMajorExpenses((prev) => [...prev, { id: Date.now(), ...payload, done: false, doneDate: null }]);
      toast.success(`Added milestone: ${name}`);
    }
    setDialogOpen(false);
  };

  const markDone = (goal) => {
    if (readOnly || !canUpdate) return;
    setMajorExpenses((prev) =>
      prev.map((g) =>
        g.id === goal.id ? { ...g, done: true, doneDate: new Date().toISOString().slice(0, 10) } : g
      )
    );
    toast.success(`Completed ${goal.name}`);
  };

  const reopen = (goal) => {
    if (readOnly || !canUpdate) return;
    setMajorExpenses((prev) =>
      prev.map((g) => (g.id === goal.id ? { ...g, done: false, doneDate: null } : g))
    );
    toast.success(`Reopened ${goal.name}`);
  };

  const remove = (goal) => {
    if (readOnly || !canUpdate) return;
    setMajorExpenses((prev) => prev.filter((g) => g.id !== goal.id));
    toast.success(`Deleted ${goal.name}`);
  };

  const items = view === 'active' ? active : completed;
  const goalsPagination = usePaginatedList(items, {
    defaultPageSize: 10,
    resetKey: view,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Goals &amp; Major Expenses
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Plan upcoming big-ticket events, travel, and savings milestones
          </p>
        </div>
        {canWrite && !readOnly && (
          <Button onClick={openCreate} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Add Goal
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard label="Active Goals" value={String(active.length)} subtext={`${onTrackPct}% on track`} tone="info" />
        <KpiCard label="Total Target" value={formatPeso(totalBudget, fakeMode)} subtext="Active milestones" />
        <KpiCard
          label="Spent / Funded"
          value={formatPeso(totalSpent, fakeMode)}
          subtext={totalBudget > 0 ? `${Math.round((totalSpent / totalBudget) * 100)}% allocated` : '0%'}
          progress={totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0}
        />
        <KpiCard label="Completed" value={String(completed.length)} subtext="All-time history" tone="positive" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={view} onValueChange={setView}>
          <TabsList>
            <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
            <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          </TabsList>
        </Tabs>
        <PageSizeSelect
          pageSize={goalsPagination.pageSize}
          onPageSizeChange={goalsPagination.setPageSize}
          options={goalsPagination.pageSizeOptions}
        />
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Target}
          title={view === 'active' ? 'No active milestones' : 'No completed milestones yet'}
          description={
            view === 'active'
              ? 'Create a savings target or major upcoming expense to track progress.'
              : 'Completed goals will be archived here with completion dates.'
          }
          action={
            view === 'active' && canWrite && !readOnly && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Goal
              </Button>
            )
          }
        />
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {goalsPagination.visibleItems.map((goal) => {
            const budget = Number(goal.budget) || 0;
            const actual = Number(goal.actual) || 0;
            const pct = budget > 0 ? Math.min(100, Math.round((actual / budget) * 100)) : 0;
            const rem = budget - actual;

            return (
              <Card key={goal.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{goal.name}</CardTitle>
                      <CardDescription>
                        {goal.done
                          ? `Completed ${goal.doneDate || '—'}`
                          : goal.date
                            ? `Target ${goal.date}`
                            : 'No target date'}
                      </CardDescription>
                    </div>
                    {canUpdate && !readOnly && (
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <Button variant="ghost" size="iconSm" onClick={() => openEdit(goal)} aria-label={`Edit ${goal.name}`}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => remove(goal)}
                          aria-label={`Delete ${goal.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-semibold text-foreground tabular-nums">
                      {formatPeso(actual, fakeMode)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      of {formatPeso(budget, fakeMode)}
                    </span>
                  </div>

                  <Progress
                    value={pct}
                    className="h-2"
                    indicatorClassName={
                      rem < 0 ? 'bg-rose-500' : pct >= 85 ? 'bg-amber-500' : 'bg-primary'
                    }
                  />

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">{pct}%</span>
                    <span className={cn('font-mono font-medium tabular-nums', rem < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>
                      {rem >= 0 ? `${formatPeso(rem, fakeMode)} left` : `${formatPeso(Math.abs(rem), fakeMode)} over`}
                    </span>
                  </div>

                  {canUpdate && !readOnly && (
                    goal.done ? (
                      <Button variant="outline" size="sm" className="w-full" onClick={() => reopen(goal)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen Goal
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" className="w-full" onClick={() => markDone(goal)}>
                        <Check className="h-3.5 w-3.5" />
                        Mark Completed
                      </Button>
                    )
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
        <DataPagination pagination={goalsPagination} itemLabel="goals" />
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Goal / Milestone' : 'Add Goal or Major Expense'}</DialogTitle>
            <DialogDescription>Set a target budget, current progress, and optional event date.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="goal-name">Milestone Name</Label>
              <Input
                id="goal-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Japan Trip, Emergency Fund, Christmas Gifts"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="goal-budget">Target Budget (₱)</Label>
                <Input
                  id="goal-budget"
                  type="number"
                  step="any"
                  value={form.budget}
                  onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-actual">Actual Spent / Funded (₱)</Label>
                <Input
                  id="goal-actual"
                  type="number"
                  step="any"
                  value={form.actual}
                  onChange={(e) => setForm((f) => ({ ...f, actual: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-date">Target Date (Optional)</Label>
              <Input
                id="goal-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">{editingId ? 'Save Changes' : 'Create Goal'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Switch = React.forwardRef(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    data-control="switch"
    className={cn(
      'peer inline-flex h-[31px] w-[51px] md:h-5 md:w-9 min-h-0 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent p-0 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-secondary',
      className
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className="pointer-events-none block h-[27px] w-[27px] md:h-4 md:w-4 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.22)] transition-transform duration-200 data-[state=checked]:translate-x-[20px] md:data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0"
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = 'Switch';

export const Checkbox = React.forwardRef(
  ({ className, checked = false, onCheckedChange, touchWrapper = false, disabled = false, ...props }, ref) => {
    const visualBox = (
      <span
        className={cn(
          'inline-flex h-[18px] w-[18px] md:h-[18px] md:w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
          checked
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-input bg-background group-hover:border-primary/60'
        )}
      >
        {checked && <Check className="h-3 w-3 stroke-[3]" />}
      </span>
    );

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={Boolean(checked)}
        data-control="checkbox"
        disabled={disabled}
        onClick={() => !disabled && onCheckedChange?.(!checked)}
        className={cn(
          'group inline-flex items-center justify-center min-h-0 shrink-0 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          touchWrapper ? 'h-11 w-11 md:h-7 md:w-7 -ml-2.5 md:-ml-1 hover:bg-secondary/60' : 'h-6 w-6',
          className
        )}
        {...props}
      >
        {visualBox}
      </button>
    );
  }
);
Checkbox.displayName = 'Checkbox';

export const Progress = React.forwardRef(({ className, value = 0, indicatorClassName, ...props }, ref) => {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <ProgressPrimitive.Root
      ref={ref}
      value={pct}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-secondary', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn('h-full w-full flex-1 bg-primary transition-transform duration-300', indicatorClassName)}
        style={{ transform: `translateX(-${100 - pct}%)` }}
      />
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = 'Progress';

export const Separator = ({ className, orientation = 'horizontal', ...props }) => (
  <div
    role="separator"
    aria-orientation={orientation}
    className={cn(
      'shrink-0 bg-border',
      orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
      className
    )}
    {...props}
  />
);

export const Skeleton = ({ className, ...props }) => (
  <div
    className={cn('animate-pulse rounded-lg bg-secondary/80', className)}
    {...props}
  />
);

export const Table = ({ className, ...props }) => (
  <div className="relative w-full overflow-x-auto">
    <table className={cn('w-full caption-bottom text-sm border-collapse', className)} {...props} />
  </div>
);

export const TableHeader = ({ className, ...props }) => (
  <thead className={cn('border-b border-border bg-secondary/40', className)} {...props} />
);

export const TableBody = ({ className, ...props }) => (
  <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
);

export const TableRow = ({ className, ...props }) => (
  <tr
    className={cn('border-b border-border/70 transition-colors hover:bg-secondary/40', className)}
    {...props}
  />
);

export const TableHead = ({ className, ...props }) => (
  <th
    className={cn(
      'h-9 px-3 text-left align-middle text-[11px] font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap',
      className
    )}
    {...props}
  />
);

export const TableCell = ({ className, ...props }) => (
  <td className={cn('px-3 py-2.5 align-middle text-sm text-foreground', className)} {...props} />
);

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      {description && <p className="mt-1 max-w-sm text-xs md:text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

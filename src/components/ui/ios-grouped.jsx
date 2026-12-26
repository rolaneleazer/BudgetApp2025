import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Apple HIG Inset Grouped Section & Rows
 * Provides clean grouped containers with inset hairline separators,
 * 44pt+ minimum touch targets, tabular values, and trailing disclosure chevrons.
 */
export function GroupedSection({ title, action, footer, className, contentClassName, children }) {
  return (
    <section className={cn('space-y-1.5', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 px-1">
          {title && (
            <h3 className="text-xs font-medium text-muted-foreground tracking-tight">
              {title}
            </h3>
          )}
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div
        className={cn(
          'overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground',
          contentClassName
        )}
      >
        {children}
      </div>
      {footer && (
        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">{footer}</p>
      )}
    </section>
  );
}

export const GroupedRow = React.forwardRef(
  (
    {
      icon: Icon,
      iconNode,
      iconClassName,
      title,
      subtitle,
      value,
      valueSubtext,
      valueClassName,
      trailing,
      showChevron = false,
      onClick,
      isLast = false,
      active = false,
      className,
      ...props
    },
    ref
  ) => {
    const Comp = onClick ? 'button' : 'div';
    return (
      <Comp
        ref={ref}
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className={cn(
          'group relative flex w-full items-center gap-3 px-4 py-3 min-h-[54px] text-left transition-colors duration-150',
          onClick &&
            'cursor-pointer hover:bg-secondary/45 active:bg-secondary/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          active && 'bg-primary/10',
          className
        )}
        {...props}
      >
        {(Icon || iconNode) && (
          <div
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-foreground',
              active && 'bg-primary/15 text-primary',
              iconClassName
            )}
          >
            {iconNode || <Icon className="h-[18px] w-[18px]" />}
          </div>
        )}

        <div
          className={cn(
            'flex flex-1 items-center justify-between gap-3 min-w-0',
            !isLast &&
              'after:pointer-events-none after:absolute after:bottom-0 after:right-0 after:h-px after:bg-border/75',
            !isLast && (Icon || iconNode ? 'after:left-[64px]' : 'after:left-4')
          )}
        >
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                'text-[15px] md:text-sm font-medium leading-snug text-foreground truncate',
                active && 'text-primary font-semibold'
              )}
            >
              {title}
            </div>
            {subtitle && (
              <div className="mt-0.5 text-xs leading-snug text-muted-foreground truncate">
                {subtitle}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(value !== undefined && value !== null) && (
              <div className="text-right">
                <div
                  className={cn(
                    'font-mono text-sm font-semibold tabular-nums text-foreground',
                    valueClassName
                  )}
                >
                  {value}
                </div>
                {valueSubtext && (
                  <div className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {valueSubtext}
                  </div>
                )}
              </div>
            )}
            {trailing}
            {showChevron && (
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
      </Comp>
    );
  }
);
GroupedRow.displayName = 'GroupedRow';

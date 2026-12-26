import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/55 backdrop-blur-xs transition-opacity duration-200',
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = 'DialogOverlay';

export const DialogContent = React.forwardRef(({ className, children, hideClose = false, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 w-full border border-border bg-card text-card-foreground shadow-2xl focus:outline-none',
        // Native iPhone Bottom Sheet (< 768px), crisp centered modal on md+
        'inset-x-0 bottom-0 max-h-[90dvh] overflow-y-auto rounded-t-[28px] border-x-0 border-b-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]',
        'md:inset-auto md:left-1/2 md:top-1/2 md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:p-6',
        className
      )}
      {...props}
    >
      <div
        className="mx-auto mb-3 h-[5px] w-9 shrink-0 rounded-full bg-muted-foreground/35 md:hidden"
        aria-hidden="true"
      />
      {children}
      {!hideClose && (
        <DialogPrimitive.Close
          aria-label="Close"
          data-control="compact"
          className="absolute right-3.5 top-3.5 inline-flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-full bg-secondary/85 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = 'DialogContent';

export const DialogHeader = ({ className, ...props }) => (
  <div className={cn('flex flex-col space-y-1 text-left pr-10 mb-4', className)} {...props} />
);

export const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-[17px] md:text-lg font-semibold leading-tight tracking-tight text-foreground', className)}
    {...props}
  />
));
DialogTitle.displayName = 'DialogTitle';

export const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-[13px] md:text-sm text-muted-foreground leading-snug', className)}
    {...props}
  />
));
DialogDescription.displayName = 'DialogDescription';

export const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn(
      'mt-5 pt-4 border-t border-border/70 flex flex-col-reverse gap-2.5 md:flex-row md:items-center md:justify-end',
      className
    )}
    {...props}
  />
);

export const SheetContent = React.forwardRef(({ className, children, side = 'bottom', ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 border border-border bg-card text-card-foreground shadow-2xl focus:outline-none flex flex-col',
        side === 'bottom' &&
          'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[28px] border-x-0 border-b-0 pb-[env(safe-area-inset-bottom,0px)]',
        side === 'left' &&
          'inset-y-0 left-0 w-[85vw] max-w-xs border-y-0 border-l-0 pt-safe pb-safe',
        className
      )}
      {...props}
    >
      {side === 'bottom' && (
        <div
          className="mx-auto mt-2.5 mb-1 h-[5px] w-9 shrink-0 rounded-full bg-muted-foreground/35"
          aria-hidden="true"
        />
      )}
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
));
SheetContent.displayName = 'SheetContent';

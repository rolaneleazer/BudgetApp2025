import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl md:rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45 active:scale-[0.97] cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs',
        destructive: 'bg-destructive/14 text-destructive hover:bg-destructive/22',
        destructiveSolid: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-xs',
        outline: 'border border-border bg-card text-foreground hover:bg-secondary/70',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 md:h-9 px-4 text-[15px] md:text-sm',
        sm: 'h-10 md:h-8 rounded-xl md:rounded-lg px-3.5 md:px-3 text-[13px] md:text-xs [&_svg]:size-3.5',
        xs: 'h-9 md:h-7 rounded-lg md:rounded-md px-2.5 text-xs [&_svg]:size-3.5',
        lg: 'h-12 md:h-10 rounded-xl px-5 text-[15px] md:text-sm',
        icon: 'h-11 w-11 md:h-8 md:w-8 p-0',
        iconSm: 'h-10 w-10 md:h-7 md:w-7 p-0 [&_svg]:size-3.5',
        touch: 'h-11 md:h-9 px-4 text-[15px] md:text-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    const isCompact = size === 'icon' || size === 'iconSm' || size === 'xs' || size === 'sm';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        data-control={isCompact ? 'compact' : undefined}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };

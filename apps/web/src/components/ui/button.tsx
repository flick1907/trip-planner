import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-md px-4 text-[15px] font-medium transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.98] h-11 md:h-9 aria-disabled:opacity-50 aria-disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:bg-primary-hover',
        secondary: 'bg-surface text-text border border-border-strong hover:bg-bg-subtle',
        ghost: 'text-text hover:bg-bg-subtle',
        destructive: 'bg-danger text-primary-fg',
        link: 'h-auto px-0 text-primary underline-offset-4 hover:underline',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
);

type Props = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({
  className,
  variant,
  asChild,
  loading,
  disabled,
  children,
  ...props
}: Props) {
  const Comp = asChild ? Slot : 'button';
  const off = disabled || loading;
  return (
    <Comp
      className={cn(buttonVariants({ variant }), className)}
      aria-disabled={off || undefined}
      aria-busy={loading || undefined}
      disabled={asChild ? undefined : off}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-label="Loading" /> : children}
    </Comp>
  );
}

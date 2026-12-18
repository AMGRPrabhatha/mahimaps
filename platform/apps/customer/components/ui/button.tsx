import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { twMerge } from 'tailwind-merge';
import type { ButtonHTMLAttributes } from 'react';
const variants = cva('button', { variants: { variant: { default: '', secondary: 'secondary', gold: 'gold' }, size: { default: '', small: 'small' } }, defaultVariants: { variant: 'default', size: 'default' } });
export function Button({ asChild = false, variant, size, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants> & {
    asChild?: boolean;
}) { const Component = asChild ? Slot : 'button'; return <Component className={twMerge(variants({ variant, size }), className)} {...props}/>; }

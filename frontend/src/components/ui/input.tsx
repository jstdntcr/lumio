import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
export function Input({className,...props}:InputHTMLAttributes<HTMLInputElement>){return <input className={cn('min-h-12 w-full rounded-full border bg-background px-5 py-3 text-base placeholder:text-muted-foreground aria-invalid:border-destructive disabled:opacity-50',className)} {...props}/>;}

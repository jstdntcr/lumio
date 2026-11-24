import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
export function Card({className,...props}:HTMLAttributes<HTMLDivElement>){return <div className={cn('rounded-[2rem] bg-card p-6 md:p-7',className)} {...props}/>;}

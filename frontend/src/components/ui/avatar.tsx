import { cn, initials } from '@/lib/utils';
export function Avatar({name,className}:{name:string;className?:string}){return <span aria-hidden className={cn('inline-grid size-12 shrink-0 place-items-center rounded-full bg-secondary font-bold text-secondary-foreground',className)}>{initials(name)}</span>;}

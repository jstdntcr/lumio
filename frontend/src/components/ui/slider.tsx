import type { CSSProperties, InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface SliderProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'min' | 'max' | 'value'
> {
  min: number;
  max: number;
  value: number;
}

export function Slider({ min, max, value, className, style, ...props }: SliderProps) {
  const progress = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      className={cn('lumio-slider', className)}
      style={{ ...style, '--slider-progress': `${progress}%` } as CSSProperties}
      {...props}
    />
  );
}

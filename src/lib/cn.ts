import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Compose conditional class names with predictable Tailwind conflict merging. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

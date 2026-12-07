import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: { theme: { radius: ['card'] } },
});

export function cn(...parts: (string | false | null | undefined)[]) {
  return merge(parts.filter(Boolean).join(' '));
}

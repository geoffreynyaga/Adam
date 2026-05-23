import { cn } from '@/lib/utils';
import { resolveStaticAssetUrl } from '@/utils';

const WORDMARK_SRC = resolveStaticAssetUrl('/static/logo/adam_logo.png');
const MASCOT_SRC = resolveStaticAssetUrl('/static/logo/adam.svg');

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <img
      src={WORDMARK_SRC}
      alt="ADAM"
      className={cn('block h-9 w-auto object-contain', className)}
      draggable={false}
    />
  );
}

export function AdamMascot({ className }: BrandLogoProps) {
  return (
    <img
      src={MASCOT_SRC}
      alt=""
      aria-hidden="true"
      className={cn('block h-5 w-5 object-contain', className)}
      draggable={false}
    />
  );
}

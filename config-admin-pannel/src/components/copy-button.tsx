'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

export function CopyButton({
  value,
  label = 'Copied to clipboard',
  size = 'icon-xs',
  className,
}: {
  value: string;
  label?: string;
  size?: 'icon-xs' | 'icon-sm' | 'xs' | 'sm';
  className?: string;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(label);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      onClick={handleCopy}
      aria-label={label}
      className={className}
    >
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
    </Button>
  );
}

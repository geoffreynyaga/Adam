import { useState } from 'react';

export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function useSlugDraft() {
  const [label, setLabel] = useState('');
  const [slug, setSlug] = useState('');
  const [slugDirty, setSlugDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onLabelChange = (v: string) => {
    setLabel(v);
    if (!slugDirty) setSlug(slugify(v));
  };

  const onSlugChange = (v: string) => {
    setSlug(slugify(v));
    setSlugDirty(true);
  };

  const reset = () => {
    setLabel('');
    setSlug('');
    setSlugDirty(false);
    setError(null);
  };

  return {
    label,
    slug,
    error,
    setError,
    onLabelChange,
    onSlugChange,
    reset,
  };
}

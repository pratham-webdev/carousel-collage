export function keepPages<D, P>(
  make: (doc: D) => P,
  storage?: { getItem: (slug: string) => string | null; setItem: (slug: string, value: string) => void },
): {
  /** The document's page, made if this is new or the document changed, and its place. */
  open: (slug: string, doc: D) => { page: P; top: number };
  /** Note the place before showing something else or going away. */
  leave: (slug: string, top: number) => void;
};

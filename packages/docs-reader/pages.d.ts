export function keepPages<D, P>(
  make: (doc: D) => P,
  storage?: { getItem: (slug: string) => string | null; setItem: (slug: string, value: string) => void },
): {
  /** The document's page, made if this is new or the document changed, its place, and on a first visit the rows noted as open. */
  open: (slug: string, doc: D) => { page: P; top: number; opened?: number[] };
  /** Note the place, and which rows are open, before showing something else or going away. */
  leave: (slug: string, top: number, opened?: number[]) => void;
};

// Test double for the keyset-paged pull in src/supabase/sync.ts:
// select('*').eq('user_id', id).order('id').limit(n)[.gt('id', cursor)].
// `read` returns the table's full result; the double serves the rows after the
// cursor, at most `pageSize` per page, so multi-page pulls are exercised.
type ReadResult = { data: Array<{ id: string }> | null; error: { message: string } | null };

export function pagedSelect(read: () => ReadResult | Promise<ReadResult>, pageSize = Infinity) {
  return {
    select: () => ({
      eq: (column: string) => {
        if (column !== 'user_id') throw new Error(`unexpected filter column ${column}`);
        let cursor: string | undefined;
        let limit = Infinity;
        const query = {
          order: (orderColumn: string) => {
            if (orderColumn !== 'id') throw new Error(`unexpected order column ${orderColumn}`);
            return query;
          },
          limit: (value: number) => { limit = value; return query; },
          gt: (gtColumn: string, value: string) => {
            if (gtColumn !== 'id') throw new Error(`unexpected cursor column ${gtColumn}`);
            cursor = value;
            return query;
          },
          then: (resolve: (value: ReadResult) => void, reject: (reason: unknown) => void) =>
            Promise.resolve(read()).then(result => {
              if (!result.data) return resolve(result);
              const rows = [...result.data]
                .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
                .filter(row => cursor === undefined || row.id > cursor)
                .slice(0, Math.min(limit, pageSize));
              resolve({ data: rows, error: null });
            }, reject),
        };
        return query;
      },
    }),
  };
}

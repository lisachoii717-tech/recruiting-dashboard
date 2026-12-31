// Supabase는 한 번에 최대 1,000행까지만 돌려줍니다. 지원자가 1,000명을 넘으면 뒤쪽이
// 조용히 잘리기 때문에, 1,000행씩 나눠서 끝까지 가져옵니다.
const PAGE = 1000;

export async function selectAll(supabase, table, { columns = "*", orderBy } = {}) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select(columns);
    if (orderBy) query = query.order(orderBy);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) return { data: rows.length ? rows : null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { data: rows, error: null };
  }
}

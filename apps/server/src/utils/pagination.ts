export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function parsePaginationQuery(
  query: Record<string, unknown>,
  defaultLimit = 50,
  maxLimit = 200
): { page: number; limit: number } {
  const rawPage = typeof query.page === 'string' ? Number(query.page) : Number(query.page);
  const rawLimit = typeof query.limit === 'string' ? Number(query.limit) : Number(query.limit);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;

  return { page, limit };
}

export function paginateArray<T>(
  list: T[],
  page: number,
  limit: number
): { items: T[]; pagination: PaginationMeta } {
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const items = list.slice(start, start + limit);

  return {
    items,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPreviousPage: safePage > 1,
    },
  };
}

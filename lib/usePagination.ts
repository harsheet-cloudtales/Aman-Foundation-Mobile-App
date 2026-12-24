import { useMemo, useState } from "react";

export function usePagination<T>(items: T[], perPage: number) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(page, totalPages);

  const pageItems = useMemo(
    () => items.slice((currentPage - 1) * perPage, currentPage * perPage),
    [items, currentPage, perPage],
  );

  return {
    pageItems,
    currentPage,
    totalPages,
    totalItems: items.length,
    perPage,
    setCurrentPage: (next: number) => setPage(Math.max(1, Math.min(next, totalPages))),
  };
}

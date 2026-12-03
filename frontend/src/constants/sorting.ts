export type SortDirection = "asc" | "desc";

/** Case-insensitive, number-aware name order (so "Org 2" sorts before "Org 10"). */
export function compareNames(a: string, b: string, direction: SortDirection): number {
  const result = a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
  return direction === "asc" ? result : -result;
}

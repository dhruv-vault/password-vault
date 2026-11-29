// How the list is ordered: A–Z, or grouped by type or by category (groups A–Z,
// items A–Z inside each). Remembered per device in localStorage; not secret.

export type ListOrder = 'az' | 'kind' | 'category';

const KEY = 'vault-list-order';
const ORDERS: readonly ListOrder[] = ['az', 'kind', 'category'];

export function parseListOrder(raw: string | null | undefined): ListOrder {
  return ORDERS.includes(raw as ListOrder) ? (raw as ListOrder) : 'az';
}

export function savedListOrder(): ListOrder {
  try {
    return parseListOrder(localStorage.getItem(KEY));
  } catch {
    return 'az';
  }
}

export function saveListOrder(order: ListOrder): void {
  try {
    localStorage.setItem(KEY, parseListOrder(order));
  } catch {
    /* private browsing: the order just won't be remembered */
  }
}

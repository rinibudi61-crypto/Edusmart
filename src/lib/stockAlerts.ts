import type { Book, InventoryItem, SchoolSettings } from '../types/edusmart.ts';

export const DEFAULT_BOOK_LOW_STOCK_THRESHOLD = 5;
export const DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD = 5;
export const MAX_STOCK_THRESHOLD = 1000;

export interface StockAlertThresholds {
  bookMinStock: number;
  inventoryMinStock: number;
}

export interface LowStockBookAlert {
  id: string;
  title: string;
  shelfCode: string;
  category: string;
  availableStock: number;
  totalStock: number;
  severity: 'empty' | 'low';
}

export interface LowStockInventoryAlert {
  id: string;
  code: string;
  name: string;
  location: string;
  category: string;
  quantity: number;
  condition: InventoryItem['condition'];
  severity: 'empty' | 'low';
}

export interface StockAlertReport {
  thresholds: StockAlertThresholds;
  lowStockBooks: LowStockBookAlert[];
  lowStockInventory: LowStockInventoryAlert[];
  totalAlerts: number;
  emptyCount: number;
}

export function clampStockThreshold(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(MAX_STOCK_THRESHOLD, Math.round(num)));
}

export function extractStockThresholds(settings: SchoolSettings | null): StockAlertThresholds {
  return {
    bookMinStock: clampStockThreshold(
      settings?.bookLowStockThreshold,
      DEFAULT_BOOK_LOW_STOCK_THRESHOLD
    ),
    inventoryMinStock: clampStockThreshold(
      settings?.inventoryLowStockThreshold,
      DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD
    ),
  };
}

export function computeStockAlerts(
  books: Book[],
  inventory: InventoryItem[],
  settings: SchoolSettings | null
): StockAlertReport {
  const thresholds = extractStockThresholds(settings);

  const lowStockBooks: LowStockBookAlert[] = books
    .filter((b) => (b.availableStock ?? 0) <= thresholds.bookMinStock)
    .map((b) => {
      const avail = Math.max(0, Number(b.availableStock ?? 0));
      return {
        id: b.id || b.isbn || b.title,
        title: b.title,
        shelfCode: b.shelfCode || '-',
        category: b.category || '-',
        availableStock: avail,
        totalStock: Math.max(0, Number(b.stock ?? 0)),
        severity: (avail === 0 ? 'empty' : 'low') as 'empty' | 'low',
      };
    })
    .sort((a, b) => a.availableStock - b.availableStock);

  const lowStockInventory: LowStockInventoryAlert[] = inventory
    .filter((item) => (item.quantity ?? 0) <= thresholds.inventoryMinStock)
    .map((item) => {
      const qty = Math.max(0, Number(item.quantity ?? 0));
      return {
        id: item.id || item.code || item.name,
        code: item.code || '-',
        name: item.name,
        location: item.location || '-',
        category: item.category || '-',
        quantity: qty,
        condition: item.condition,
        severity: (qty === 0 ? 'empty' : 'low') as 'empty' | 'low',
      };
    })
    .sort((a, b) => a.quantity - b.quantity);

  const emptyCount =
    lowStockBooks.filter((b) => b.severity === 'empty').length +
    lowStockInventory.filter((i) => i.severity === 'empty').length;

  return {
    thresholds,
    lowStockBooks,
    lowStockInventory,
    totalAlerts: lowStockBooks.length + lowStockInventory.length,
    emptyCount,
  };
}

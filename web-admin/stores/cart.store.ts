'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartItem {
  drug_id: string;
  quantity: number;
  prescription_item_id: string | null;
}
interface Cart {
  /** One cart per pharmacy: prices and stock differ. It stays when the connection or the tab is lost. */
  carts: Record<string, CartItem[]>;
  set: (pharmacyId: string, items: CartItem[]) => void;
  clear: (pharmacyId: string) => void;
}

export const sameLine = (a: Pick<CartItem, 'drug_id' | 'prescription_item_id'>, b: Pick<CartItem, 'drug_id' | 'prescription_item_id'>) =>
  a.drug_id === b.drug_id && a.prescription_item_id === b.prescription_item_id;

/** A new amount for one line; 0 takes it out. */
export function withQuantity(items: CartItem[], line: Omit<CartItem, 'quantity'>, quantity: number): CartItem[] {
  const q = Math.max(0, Math.min(50, Math.round(quantity)));
  if (q === 0) return items.filter((i) => !sameLine(i, line));
  return items.some((i) => sameLine(i, line)) ? items.map((i) => (sameLine(i, line) ? { ...i, quantity: q } : i)) : [...items, { ...line, quantity: q }];
}

export const useCart = create<Cart>()(
  persist(
    (set) => ({
      carts: {},
      set: (id, items) => set((s) => ({ carts: { ...s.carts, [id]: items } })),
      clear: (id) => set((s) => ({ carts: Object.fromEntries(Object.entries(s.carts).filter(([k]) => k !== id)) })),
    }),
    // Ids and amounts only, no names of medicines; gone when the browser closes.
    { name: 'sh:cart', storage: { getItem: (k) => JSON.parse(sessionStorage.getItem(k) ?? 'null'), setItem: (k, v) => sessionStorage.setItem(k, JSON.stringify(v)), removeItem: (k) => sessionStorage.removeItem(k) } },
  ),
);

"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { demoProducts } from "@/data/demo-catalog";
import { addCartItem, calculateCartSummary, countCartUnits, removeCartItem, updateCartItemQuantity } from "@/lib/cart.js";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const addItem = useCallback((selection) => {
    const result = addCartItem(items, selection, demoProducts);
    if (result.result.valid) setItems(result.items);
    return result.result;
  }, [items]);
  const updateQuantity = useCallback((itemId, quantity) => {
    setItems((current) => updateCartItemQuantity(current, itemId, quantity));
  }, []);
  const removeItem = useCallback((itemId) => {
    setItems((current) => removeCartItem(current, itemId));
  }, []);
  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({
    items,
    addItem,
    updateQuantity,
    removeItem,
    clear,
    unitCount: countCartUnits(items),
    summary: calculateCartSummary(items, demoProducts),
  }), [items, addItem, updateQuantity, removeItem, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart debe usarse dentro de CartProvider.");
  return context;
}
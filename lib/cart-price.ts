import { CartItem } from "@/types";
import { round2 } from "./utils";

// Calculate cart prices
export const calcPrice = (items: CartItem[]) => {
  const itemsPrice = round2(
      items.reduce((acc, item) => acc + Number(item.price) * item.qty, 0)
    ),
    // shippingPrice = round2(itemsPrice > 100 ? 0 : 100),
    shippingPrice = 30,
    // taxPrice = round2(0.15*itemsPrice)
    taxPrice = 0,
    totalPrice = round2(itemsPrice + taxPrice + shippingPrice);

  return {
    itemsPrice: itemsPrice.toFixed(2),
    shippingPrice: shippingPrice.toFixed(2),
    taxPrice: taxPrice.toFixed(2),
    totalPrice: totalPrice.toFixed(2),
  };
};

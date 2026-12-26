// El registro de un pedido en la base, para el panel. Se baja sólo si la base está en línea.
import { CartItem } from "../types";
import { supabase } from "./supabase";

export const registerOrder = async (
  order: {
    code: string;
    customer: string;
    email: string;
    phone: string;
    payment_method: string;
    total: number;
    items: string[];
  },
  cart: CartItem[]
) => {
  const { data: sale, error } = await supabase
    .from("sales")
    .insert([
      {
        ...order,
        status: "Pendiente",
        date: new Date().toISOString().split("T")[0],
      },
    ])
    .select()
    .single();
  if (error) throw error;

  const { error: itemsError } = await supabase.from("sale_items").insert(
    cart.map((item) => ({
      sale_id: sale.id,
      product_id: item.id,
      product_name: item.name,
      quantity: item.quantity,
      unit_price: item.price,
    }))
  );
  if (itemsError) throw itemsError;

  for (const item of cart) {
    const { data: product } = await supabase
      .from("products")
      .select("stock")
      .eq("id", item.id)
      .single();
    if (product) {
      await supabase
        .from("products")
        .update({ stock: Math.max(0, (product.stock || 0) - item.quantity) })
        .eq("id", item.id);
    }
  }
};

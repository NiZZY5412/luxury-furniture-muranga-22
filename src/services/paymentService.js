import { supabase } from "../lib/supabase";

export async function startMpesaPayment({ orderId, phone, amount }) {
  const { data, error } = await supabase.functions.invoke("mpesa-stk-push", {
    body: { orderId, phone, amount },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function queryMpesaPayment({ orderId, checkoutRequestId }) {
  const { data, error } = await supabase.functions.invoke("mpesa-query", {
    body: { orderId, checkoutRequestId },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

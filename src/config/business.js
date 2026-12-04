export const OWNER_WHATSAPP_NUMBER = "254703905971";

export function whatsappLink(message) {
  return `https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

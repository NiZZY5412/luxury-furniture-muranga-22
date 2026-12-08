export const OWNER_WHATSAPP_NUMBER = "254703905971";
export const STORE_EMAIL = "luxuryfurnituremurangatown@gmail.com";

export function whatsappLink(message) {
  return `https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

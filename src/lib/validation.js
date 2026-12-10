export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const KENYAN_PHONE_PATTERN = /^(?:\+?254|0)?7\d{8}$/;

export function cleanPhone(value) {
  return String(value || "").replace(/[\s()-]/g, "");
}

export function isValidKenyanPhone(value) {
  return KENYAN_PHONE_PATTERN.test(cleanPhone(value));
}

export function validateEmail(value) {
  return EMAIL_PATTERN.test(String(value || "").trim().toLowerCase());
}

export function validateText(value, label, { min = 1, max = 200 } = {}) {
  const text = String(value || "").trim();
  if (text.length < min) return `${label} must be at least ${min} characters.`;
  if (text.length > max) return `${label} must be ${max} characters or fewer.`;
  if (/[\u0000-\u001F\u007F]/.test(text)) return `${label} contains invalid characters.`;
  return "";
}

export function validateCheckoutCustomer(customer) {
  const checks = [
    validateText(customer.fullName, "Full name", { min: 2, max: 80 }),
    validateText(customer.county, "County", { min: 2, max: 80 }),
    validateText(customer.town, "Town / Area", { min: 2, max: 100 }),
    validateText(customer.address, "Delivery address", { min: 5, max: 240 }),
  ];
  if (checks.find(Boolean)) return checks.find(Boolean);
  if (!isValidKenyanPhone(customer.phone)) return "Enter a valid Kenyan M-Pesa phone number, such as 0712345678 or +254712345678.";
  if (customer.email.trim() && !validateEmail(customer.email)) return "Enter a valid email address.";
  if (customer.instructions && validateText(customer.instructions, "Delivery instructions", { min: 1, max: 500 })) return validateText(customer.instructions, "Delivery instructions", { min: 1, max: 500 });
  return "";
}

export function validateEnquiry(form) {
  const checks = [
    validateText(form.name, "Full name", { min: 2, max: 80 }),
    validateText(form.subject, "Subject", { min: 3, max: 140 }),
    validateText(form.message, "Message", { min: 10, max: 2000 }),
  ];
  if (checks.find(Boolean)) return checks.find(Boolean);
  if (!validateEmail(form.email)) return "Enter a valid email address.";
  if (form.phone.trim() && !isValidKenyanPhone(form.phone)) return "Enter a valid Kenyan phone number or leave the phone field empty.";
  return "";
}

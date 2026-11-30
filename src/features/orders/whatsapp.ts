/**
 * Argentine phone as typed by a buyer -> wa.me link, or null when it cannot
 * be read without guessing. wa.me needs 54 + 9 + area code + number
 * (10 digits, without the leading 0 or the mobile "15").
 *
 *   "11 5555-6666"       -> https://wa.me/5491155556666
 *   "+54 9 11 5555 6666" -> https://wa.me/5491155556666
 *   "011 15 5555-6666"   -> null (the 15 makes the split ambiguous)
 */
export function whatsappLink(phone: string, text?: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("54")) {
    digits = digits.slice(2);
    if (digits.startsWith("9")) digits = digits.slice(1);
  }
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/549${digits}${query}`;
}

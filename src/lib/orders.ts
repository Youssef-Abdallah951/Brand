// ---------------------------------------------------------------------------
// Frontend-only order creation (no backend/database).
// The order is generated in the browser and stored in THIS browser's localStorage
// as a convenience only (not shared, not central, not permanent). The shopper is
// handed to WhatsApp with the full order details so the store receives it.
// ---------------------------------------------------------------------------
import { WHATSAPP_NUMBER } from "./config";
import type { Order } from "./types";

export interface CreateOrderInput {
  firstName: string;
  lastName: string;
  // Customer contact is no longer collected at checkout — always "" for new orders.
  whatsapp: string;
  phone: string;
  governorate: string;
  area: string;
  city: string;
  address: string;
  building: string;
  apartment: string;
  notes: string;
  deliveryMethod: "standard" | "express";
  items: Order["items"];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  // Payment
  paymentMethod: "cod" | "instapay" | "vodafone_cash";
  paymentRecipientNumber?: string;
  senderPhone?: string;
  transactionRef?: string;
  paymentScreenshot?: string;
}

export interface CreateOrderResult {
  orderNumber: string;
  mode: "local";
  order: Order;
  whatsapp: string;
}

const STORAGE_KEY = "jia_orders_v1";
const MAX_STORED = 50;

function readAllLocalOrders(): Order[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

function saveLocalOrder(order: Order): void {
  try {
    const all = readAllLocalOrders().filter((o) => o.orderNumber !== order.orderNumber);
    all.unshift(order);
    while (all.length > MAX_STORED) all.pop();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked/full — the order still succeeds: the success page and
       WhatsApp message both carry the snapshot in the navigation payload */
  }
}

export function getLocalOrder(orderNumber: string): Order | null {
  return readAllLocalOrders().find((o) => o.orderNumber === orderNumber) ?? null;
}

/** LM-XXXXXX — validated against already stored local orders (retry on collision). */
function generateLocalOrderNumber(): string {
  const taken = new Set(readAllLocalOrders().map((o) => o.orderNumber));
  for (let i = 0; i < 250; i++) {
    const n = `LM-${Math.floor(100000 + Math.random() * 900000)}`;
    if (!taken.has(n)) return n;
  }
  // Fallback: millisecond precision makes a repeat practically impossible.
  return `LM-${String(Date.now()).slice(-9)}`;
}

/** Arabic-first order summary for the store's WhatsApp number. Arabic content
 *  is preserved verbatim — encodeURIComponent at the wa.me link boundary. */
export function buildOrderWhatsAppMessage(order: Order, lang: "ar" | "en" = "en"): string {
  const paymentLabel =
    order.paymentMethod === "instapay"
      ? "InstaPay"
      : order.paymentMethod === "vodafone_cash"
        ? "Vodafone Cash"
        : lang === "ar"
          ? "كاش عند الاستلام"
          : "Cash on Delivery";

  if (lang === "en") {
    const lines: string[] = [];
    lines.push(`New order #${order.orderNumber}`);
    lines.push("");
    lines.push("Customer:");
    lines.push(`${order.firstName} ${order.lastName}`.trim());
    lines.push("");
    lines.push("Phone:");
    lines.push(order.phone || order.whatsapp);
    lines.push("");
    lines.push("Governorate:");
    lines.push(order.governorate);
    lines.push("");
    lines.push("Address:");
    lines.push(
      [
        order.address,
        order.area,
        order.city,
        ...(order.building ? [`Building ${order.building}`] : []),
        ...(order.apartment ? [`Apt ${order.apartment}`] : []),
      ].filter(Boolean).join(" - "),
    );
    lines.push("");
    lines.push("Products:");
    for (const it of order.items) {
      const nm = it.nameEn || it.nameAr;
      const color = it.color ? ` — Color: ${it.color}` : "";
      lines.push(`• ${nm}${color} — Qty: ${it.qty} — Unit: ${it.price} EGP — Total: ${it.price * it.qty} EGP`);
    }
    lines.push("");
    lines.push(`Subtotal: ${order.subtotal} EGP`);
    if (order.discount > 0) lines.push(`Discount: -${order.discount} EGP`);
    lines.push(`Delivery: ${order.deliveryFee} EGP`);
    lines.push(`Grand total: ${order.total} EGP`);
    lines.push("");
    lines.push(`Payment method: ${paymentLabel}`);
    if (order.paymentMethod !== "cod") {
      if (order.paymentRecipientNumber) lines.push(`Recipient number: ${order.paymentRecipientNumber}`);
      if (order.senderPhone) lines.push(`Sender's number: ${order.senderPhone}`);
      if (order.transactionRef) lines.push(`Transaction reference: ${order.transactionRef}`);
      if (order.paymentScreenshot) lines.push("Payment screenshot uploaded on the website. Please attach it to this chat (downloadable from the confirmation page).");
    }
    lines.push(`Delivery method: ${order.deliveryMethod === "express" ? "Express" : "Standard"}`);
    if (order.notes?.trim()) {
      lines.push("");
      lines.push("Notes / Gift:");
      lines.push(order.notes.trim());
    }
    lines.push("");
    lines.push("— Jia | Silk & Essentials");
    return lines.join("\n");
  }

  const lines: string[] = [];
  lines.push(`طلب جديد رقم ${order.orderNumber}`);
  lines.push("");
  lines.push("العميل:");
  lines.push(`${order.firstName} ${order.lastName}`.trim());
  lines.push("");
  lines.push("رقم الهاتف:");
  lines.push(order.phone || order.whatsapp);
  lines.push("");
  lines.push("المحافظة:");
  lines.push(order.governorate);
  lines.push("");
  lines.push("العنوان:");
  lines.push(
    [
      order.address,
      order.area,
      order.city,
      ...(order.building ? [`عمارة ${order.building}`] : []),
      ...(order.apartment ? [`شقة ${order.apartment}`] : []),
    ].filter(Boolean).join(" - "),
  );
  lines.push("");
  lines.push("المنتجات:");
  for (const it of order.items) {
    const nm = it.nameAr || it.nameEn;
    const color = it.color ? ` — اللون: ${it.color}` : "";
    lines.push(`• ${nm}${color} — الكمية: ${it.qty} — سعر الوحدة: ${it.price} ج.م — الإجمالي: ${it.price * it.qty} ج.م`);
  }
  lines.push("");
  lines.push(`الإجمالي الفرعي: ${order.subtotal} ج.م`);
  if (order.discount > 0) lines.push(`الخصم: -${order.discount} ج.م`);
  lines.push(`الشحن: ${order.deliveryFee} ج.م`);
  lines.push(`الإجمالي النهائي: ${order.total} ج.م`);
  lines.push("");
  lines.push(`طريقة الدفع: ${paymentLabel}`);
  if (order.paymentMethod !== "cod") {
    if (order.paymentRecipientNumber) lines.push(`رقم التحويل إليه: ${order.paymentRecipientNumber}`);
    if (order.senderPhone) lines.push(`رقم المرسل: ${order.senderPhone}`);
    if (order.transactionRef) lines.push(`رقم العملية: ${order.transactionRef}`);
    if (order.paymentScreenshot) lines.push("تم رفع صورة إثبات الدفع على الموقع. الرجاء إرفاقها في هذا المحادثة (يمكن تحميلها من صفحة التأكيد).");
  }
  lines.push(`طريقة الشحن: ${order.deliveryMethod === "express" ? "سريع" : "عادي"}`);
  if (order.notes?.trim()) {
    lines.push("");
    lines.push("ملاحظات الطلب / الهدية:");
    lines.push(order.notes.trim());
  }
  lines.push("");
  lines.push("— من موقع Jia | Silk & Essentials");
  return lines.join("\n");
}

export function orderWhatsAppLink(order: Order, lang: "ar" | "en" = "en"): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildOrderWhatsAppMessage(order, lang))}`;
}

function toOrder(input: CreateOrderInput, orderNumber: string): Order {
  const createdAt = new Date().toISOString();
  return {
    orderNumber,
    firstName: input.firstName,
    lastName: input.lastName,
    whatsapp: input.whatsapp,
    phone: input.phone,
    governorate: input.governorate,
    area: input.area,
    city: input.city,
    address: input.address,
    building: input.building,
    apartment: input.apartment,
    notes: input.notes,
    deliveryMethod: input.deliveryMethod,
    paymentMethod: input.paymentMethod ?? "cod",
    paymentStatus:
      input.paymentMethod === "instapay" || input.paymentMethod === "vodafone_cash"
        ? "pending_verification"
        : "pending",
    paymentRecipientNumber: input.paymentRecipientNumber,
    senderPhone: input.senderPhone,
    transactionRef: input.transactionRef,
    paymentScreenshot: input.paymentScreenshot,
    items: input.items,
    subtotal: input.subtotal,
    deliveryFee: input.deliveryFee,
    discount: input.discount,
    total: input.total,
    status: "pending",
    createdAt,
    timeline: [{ status: "pending", at: createdAt }],
  };
}

// Frontend-only order creation. No backend/database is required: the order is
// generated in the browser and stored in THIS browser's localStorage (a
// browser-local convenience, NOT a shared/central database).
export async function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  const order = toOrder(input, generateLocalOrderNumber());
  saveLocalOrder(order);
  return { orderNumber: order.orderNumber, mode: "local", order, whatsapp: "" };
}


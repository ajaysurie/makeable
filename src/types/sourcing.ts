export type LiveVendorId = "adafruit" | "m5stack" | "pimoroni" | "lilygo";

export interface LiveVendorProduct {
  id: string;
  vendor: LiveVendorId;
  vendorName: string;
  sku: string;
  title: string;
  priceUsd: number;
  currency: "USD" | "GBP";
  originalPriceText: string;
  inStock: boolean;
  stockCount?: number;
  stockLabel: string;
  url: string;
  imageUrl?: string;
  shopifyVariantId?: number;
  snippet?: string;
  score: number;
}

export interface LiveVendorQueryStatus {
  ok: boolean;
  latencyMs: number;
  count: number;
}

export interface ShoppedSlotResult {
  slotId: string;
  role: string;
  query: string;
  why: string;
  quantity: number;
  meshPartId?: string;
  selected: LiveVendorProduct | null;
  alternatives: LiveVendorProduct[];
  rescuedFromOutOfStock?: {
    originalTitle: string;
    vendor: LiveVendorId;
  };
}

export interface LiveVendorCartGroup {
  vendor: LiveVendorId;
  vendorName: string;
  items: Array<{
    slotId: string;
    role: string;
    quantity: number;
    product: LiveVendorProduct;
  }>;
  subtotalUsd: number;
  checkoutType: "shopify-cart" | "vendor-tabs";
  checkoutUrl?: string;
  checkoutLabel: string;
}

export interface LiveShopResponse {
  fetchedAt: string;
  vendorsQueried: LiveVendorId[];
  vendorStatus: Record<LiveVendorId, LiveVendorQueryStatus>;
  slots: ShoppedSlotResult[];
  carts: LiveVendorCartGroup[];
  totalUsd: number;
  inStockCount: number;
  totalSlots: number;
}

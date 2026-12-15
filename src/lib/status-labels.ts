// Turkish names for the status, type, role and action codes the panel shows. Only the displayed text comes
// from here: the database, the API and the code keep the English codes.
import type {
  CampaignStatus,
  CampaignType,
  GoodsReceiptStatus,
  InvoiceStatus,
  MovementStatus,
  PaymentType,
  PurchaseOrderStatus,
  SaleStatus,
  SupplierReturnStatus,
} from '@prisma/client';
import type { ReplenishmentSuggestion } from '@/lib/services/replenishment-service';
import type { ResolvedPriceResult } from '@/lib/services/price-service';

/** The Turkish name of a code, or the code itself when no name is known yet. */
export function labelFor(labels: Record<string, string>, code: string | null | undefined): string {
  if (!code) return '';
  return labels[code] ?? code;
}

/** Codes whose Turkish name contains the search text, so a search typed as shown on screen finds them. */
export function codesMatchingLabel(labels: Record<string, string>, search: string): string[] {
  const needle = search.trim().toLocaleLowerCase('tr-TR');
  if (!needle) return [];
  return Object.keys(labels).filter((code) => labels[code].toLocaleLowerCase('tr-TR').includes(needle));
}

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  MATCHED: 'Eşleşti',
  QUANTITY_MISMATCH: 'Miktar Farkı',
  PRICE_MISMATCH: 'Fiyat Farkı',
  TAX_MISMATCH: 'KDV Farkı',
  MULTIPLE_MISMATCH: 'Birden Fazla Fark',
  MANUAL_REVIEW: 'İnceleme Bekliyor',
  APPROVED: 'Onaylandı',
  REJECTED: 'Reddedildi',
  CANCELLED: 'İptal Edildi',
};

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Taslak',
  PENDING_APPROVAL: 'Onay Bekliyor',
  APPROVED: 'Onaylandı',
  SENT: 'Gönderildi',
  PARTIALLY_RECEIVED: 'Kısmen Alındı',
  FULLY_RECEIVED: 'Teslim Alındı',
  CLOSED: 'Kapatıldı',
  CANCELLED: 'İptal',
};

export const GOODS_RECEIPT_STATUS_LABELS: Record<GoodsReceiptStatus, string> = {
  DRAFT: 'Taslak',
  IN_PROGRESS: 'İşlemde',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal',
  REVERSED: 'Geri Alındı',
};

export const SUPPLIER_RETURN_STATUS_LABELS: Record<SupplierReturnStatus, string> = {
  DRAFT: 'Taslak',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal',
};

export const MOVEMENT_STATUS_LABELS: Record<MovementStatus, string> = {
  PENDING: 'Bekliyor',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal',
  REJECTED: 'Reddedildi',
};

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  DRAFT: 'Taslak',
  ACTIVE: 'Aktif',
  PASSIVE: 'Pasif',
  EXPIRED: 'Süresi Doldu',
};

export const CAMPAIGN_TYPE_LABELS: Record<CampaignType, string> = {
  PERCENT_DISCOUNT: 'Yüzde İndirim',
  FIXED_DISCOUNT: 'Tutar İndirimi',
  BUY_X_GET_Y: 'X Alana Y Bedava',
  MULTIBUY_FIXED_PRICE: 'Çoklu Alımda Sabit Fiyat',
  CART_THRESHOLD_DISCOUNT: 'Sepet Tutarına Göre İndirim',
  CATEGORY_DISCOUNT: 'Kategori İndirimi',
  BRAND_DISCOUNT: 'Marka İndirimi',
  VARIANT_DISCOUNT: 'Varyant İndirimi',
};

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  DRAFT: 'Taslak',
  HELD: 'Bekletiliyor',
  AWAITING_FISCAL: 'Fiş Bekliyor',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal Edildi',
  PARTIALLY_RETURNED: 'Kısmi İade',
  RETURNED: 'Tamamen İade',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  CASH: 'Nakit',
  CREDIT_CARD: 'Kredi Kartı',
  DEBIT_CARD: 'Banka Kartı',
  BANK_TRANSFER: 'Havale / EFT',
  TRANSFER: 'Havale / EFT',
  GIFT_CARD: 'Hediye Kartı',
  LOYALTY_POINTS: 'Sadakat Puanı',
  MIXED: 'Karma Ödeme',
  OTHER: 'Diğer',
};

// Gift card and stock request statuses are plain strings in the schema, so these tables cannot be checked
// against an enum; the values come from the schema comments.
export const GIFT_CARD_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Aktif',
  EXPIRED: 'Süresi Doldu',
  CANCELLED: 'İptal',
  FULLY_REDEEMED: 'Tamamı Kullanıldı',
};

export const STOCK_REQUEST_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Taslak',
  REQUESTED: 'Talep Edildi',
  APPROVED: 'Onaylandı',
  PARTIALLY_APPROVED: 'Kısmen Onaylandı',
  REJECTED: 'Reddedildi',
  TRANSFER_CREATED: 'Transfer Oluşturuldu',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal',
};

export const PRICE_SOURCE_LABELS: Record<ResolvedPriceResult['source'], string> = {
  CUSTOMER_GROUP: 'Müşteri grubu fiyat listesi',
  BRANCH: 'Şube fiyat listesi',
  TENANT_DEFAULT: 'Varsayılan fiyat listesi',
  VARIANT_DEFAULT: 'Ürünün satış fiyatı',
};

export const REPLENISHMENT_STATUS_LABELS: Record<ReplenishmentSuggestion['status'], string> = {
  CRITICAL_STOCKOUT: 'Mağazada Tükendi',
  REPLENISHMENT_NEEDED: 'İkmal Gerekli',
  WAREHOUSE_DEFICIT: 'Ana Depoda Yok',
  ADEQUATE: 'Yeterli',
};

// Notifications carry the stock alert type, or CASH_DIFFERENCE for a register closed with a difference.
export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  CRITICAL_STOCK: 'Kritik Stok',
  DEAD_STOCK: 'Satılmayan Stok',
  SIZE_IMBALANCE: 'Beden Dengesizliği',
  REORDER_RECOMMENDED: 'Sipariş Önerisi',
  CASH_DIFFERENCE: 'Kasa Farkı',
  FISCAL_MISMATCH: 'Fiş Tutarı Farkı',
  FISCAL_Z_MISMATCH: 'Z Raporu Farkı',
  FISCAL_REFUND_VOIDED_ALL: 'Kartın Tamamı İade Edildi',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: 'Başarılı Giriş',
  LOGIN_FAILED: 'Hatalı Şifreyle Giriş Denemesi',
  LOGIN_BLOCKED_OR_INVALID: 'Engellenen Giriş Denemesi',
  PASSWORD_CHANGED: 'Şifre Değiştirildi',
  USER_CREATE: 'Kullanıcı Oluşturuldu',
  SUPPLIER_CREATE: 'Tedarikçi Oluşturuldu',
  WAREHOUSE_CREATE: 'Depo Oluşturuldu',
  LOCATION_CREATE: 'Raf Lokasyonu Oluşturuldu',
  BRAND_CREATE: 'Marka Oluşturuldu',
  CATEGORY_CREATE: 'Kategori Oluşturuldu',
  CATEGORY_DELETE: 'Kategori Silindi',
  PRODUCT_CREATE: 'Ürün Oluşturuldu',
  PRODUCT_SOFT_DELETE: 'Ürün Pasife Alındı',
  VARIANTS_GENERATE: 'Varyantlar Üretildi',
  BARCODE_GENERATE: 'Barkod Üretildi',
  BULK_PRICE_UPDATE: 'Toplu Fiyat Güncellemesi',
  STOCK_RECEIVE: 'Mal Kabul Stoğa Alındı',
  STOCK_DISPATCH: 'Stok Çıkışı',
  STOCK_MOVEMENT_EXECUTE: 'Stok Hareketi Yapıldı',
  STOCK_MOVEMENT_REVERSE: 'Stok Hareketi Geri Alındı',
  MANUAL_STOCK_ADJUSTMENT: 'Elle Stok Düzeltmesi',
  STOCK_REQUEST_CREATE: 'Stok Talebi Oluşturuldu',
  STOCK_REQUEST_APPROVE: 'Stok Talebi Onaylandı',
  REPLENISHMENT_DRAFT_TRANSFER_CREATED: 'İkmal Transfer Taslağı Oluşturuldu',
  COUNT_SESSION_START: 'Sayım Başlatıldı',
  COUNT_SESSION_APPROVE: 'Sayım Onaylandı',
  COUNT_DRAFT_RECORD: 'Mobil Sayım Okutmaları İşlendi',
  ADD_SCAN: 'Barkod Okutuldu',
  CREATE_DRAFT: 'Taslak Oluşturuldu',
  DRAFT_CREATE: 'Taslak Oluşturuldu',
  DRAFT_CANCEL: 'Taslak İptal Edildi',
  DRAFT_FINALIZE: 'Taslak Kesinleştirildi',
  PURCHASE_ORDER_CREATE: 'Satın Alma Siparişi Oluşturuldu',
  PURCHASE_ORDER_APPROVE: 'Satın Alma Siparişi Onaylandı',
  PURCHASE_ORDER_CANCEL: 'Satın Alma Siparişi İptal Edildi',
  INVOICE_MATCH_MANAGE: 'Fatura Eşleştirildi',
  INVOICE_APPROVE: 'Fatura Farkı Onaylandı',
  INVOICE_REJECT: 'Fatura Reddedildi',
  INVOICE_UPDATE: 'Fatura Düzeltildi',
  INVOICE_CANCEL: 'Fatura İptal Edildi',
  CASH_REGISTER_CREATE: 'Kasa Tanımlandı',
  REGISTER_SESSION_OPEN: 'Kasa Açıldı',
  REGISTER_SESSION_CLOSE: 'Kasa Kapatıldı',
  REGISTER_SESSION_CLOSE_MANAGER_OVERRIDE: 'Kasa Yönetici Onayıyla Kapatıldı',
  CASH_MOVEMENT_CASH_IN: 'Kasaya Para Girişi',
  CASH_MOVEMENT_CASH_OUT: 'Kasadan Para Çıkışı',
  RETAIL_SALE_COMPLETE: 'Satış Tamamlandı',
  RETAIL_SALE_COMPLETE_WITHOUT_DEVICE: 'Satış Yazar Kasaya Gönderilmeden Tamamlandı',
  RETAIL_SALE_CANCEL: 'Satış İptal Edildi',
  RETAIL_SALE_RETURN: 'Satış İadesi Alındı',
  RETAIL_SALE_AWAITING_FISCAL: 'Satış Fiş Bekliyor',
  FISCAL_DEVICE_SAVE: 'Yazar Kasa Kaydedildi',
  EINVOICE_ISSUED: 'e-Arşiv Faturası Kesildi',
  FISCAL_RECEIPT_ISSUED: 'Mali Fiş Kesildi',
  FISCAL_DECLARED_NOT_PRINTED: 'Fiş Basılmadı Onayı Verildi',
  FISCAL_SALE_CANCELLED: 'Fiş Bekleyen Satış İptal Edildi',
  FISCAL_JOB_RESULT: 'Yazar Kasa İşlem Sonucu',
  FISCAL_REFUND_CONFIRMED: 'Kart İadesi Yapıldı Olarak Kapatıldı',
  FISCAL_REFUND_NOT_DONE: 'Kart İadesi Yapılmadı Olarak Kaydedildi',
  FISCAL_Z_REPORT: 'Z Raporu Kaydedildi',
  RETAIL_RECEIPT_PRINT: 'Fiş Yazdırıldı',
  RETAIL_RECEIPT_REPRINT: 'Fiş Yeniden Yazdırıldı',
  MANAGER_OVERRIDE_MAX_DISCOUNT_OVERRIDE: 'Yönetici Onayı: İndirim Sınırı Aşımı',
  MANAGER_OVERRIDE_PRICE_OVERRIDE: 'Yönetici Onayı: Fiyat Değişikliği',
  MANAGER_OVERRIDE_FULL_REVERSAL: 'Yönetici Onayı: Tam İptal',
  MANAGER_OVERRIDE_LARGE_RETURN: 'Yönetici Onayı: Yüksek Tutarlı İade',
  MANAGER_OVERRIDE_CASH_DIFFERENCE_SETTLEMENT: 'Yönetici Onayı: Kasa Farkı Kapatma',
  MANAGER_OVERRIDE_DELETE_OFFLINE_DRAFT: 'Yönetici Onayı: Çevrimdışı Taslak Silme',
  // Values the audit log screen's filter offers.
  STOCK_MOVEMENT: 'Stok Hareketi',
  STOCK_TRANSFER: 'Stok Transferi',
  COUNT_START: 'Sayım Başlatma',
  COUNT_APPROVE: 'Sayım Onayı',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  User: 'Kullanıcı',
  Supplier: 'Tedarikçi',
  Warehouse: 'Depo',
  Location: 'Raf Lokasyonu',
  Brand: 'Marka',
  Category: 'Kategori',
  Product: 'Ürün',
  ProductVariant: 'Ürün Varyantı',
  Barcode: 'Barkod',
  StockMovement: 'Stok Hareketi',
  StockRequest: 'Stok Talebi',
  CountSession: 'Sayım',
  OperationDraft: 'İşlem Taslağı',
  PurchaseOrder: 'Satın Alma Siparişi',
  GoodsReceipt: 'Mal Kabul',
  SupplierReturn: 'Tedarikçi İadesi',
  InvoiceRecord: 'Fatura',
  CashRegister: 'Kasa',
  RegisterSession: 'Kasa Oturumu',
  CashMovement: 'Kasa Hareketi',
  ManagerApproval: 'Yönetici Onayı',
  Sale: 'Satış',
  SalesReturn: 'Satış İadesi',
  ReceiptPrintLog: 'Fiş Yazdırma Kaydı',
  FiscalDevice: 'Yazar Kasa',
  FiscalJob: 'Yazar Kasa İşlemi',
  FiscalZReport: 'Z Raporu',
};

export const POS_CHECK_STATUS_LABELS: Record<string, string> = {
  READY: 'Hazır',
  WARNING: 'Uyarı',
  NOT_READY: 'Hazır Değil',
  PASS: 'Başarılı',
  FAIL: 'Başarısız',
  EXPECTED_FAIL: 'Beklendiği Gibi Engellendi',
  'STORE PILOT READY': 'Mağaza Pilotuna Hazır',
  BLOCKED: 'Pilota Hazır Değil',
};

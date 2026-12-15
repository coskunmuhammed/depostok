'use client';

import Link from 'next/link';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import HardwareHidListener from '@/components/scanner/HardwareHidListener';
import { ReceiptPreviewModal } from '@/components/pos/receipt-preview-modal';
import { SessionClosureModal } from '@/components/pos/session-closure-modal';
import { CashMovementModal } from '@/components/pos/cash-movement-modal';
import { CustomerPickerModal, type PosCustomer } from '@/components/pos/customer-picker-modal';
import { ManagerPinModal } from '@/components/pos/manager-pin-modal';
import { ReturnRefundSummary } from '@/components/pos/return-refund-summary';
import { api } from '@/lib/client/api';
import { DEFAULT_LOYALTY_POLICY } from '@/lib/loyalty-policy';
import { FiscalSaleDialog } from '@/components/fiscal/fiscal-sale-dialog';
import type { FiscalState } from '@/lib/services/fiscal-service';
import type { ReturnRefund } from '@/lib/services/sales-return-service';
import { parseMoneyInput, MONEY_INPUT_HINT, formatCurrency, sanitizeTypingInput } from '@/lib/utils/currency-parser';
import { formatNumber } from '@/lib/formatters';
import {
  ShoppingCart,
  Barcode as BarcodeIcon,
  Search,
  Plus,
  Minus,
  Trash2,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Printer,
  CheckCircle2,
  XCircle,
  CreditCard,
  Banknote,
  Building2,
  Calculator,
  KeyRound,
  AlertTriangle,
  Clock,
  User,
  Store,
  Layers,
  ArrowRight,
  RefreshCw,
  X,
  ChevronDown,
} from 'lucide-react';

interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  brandName?: string;
  mainSku?: string;
  variantSku: string;
  size: string;
  color: string;
  barcode: string;
  unitPrice: number;
  originalUnitPrice: number;
  /** The customer group's price list the unit price comes from, if any. */
  priceListName?: string | null;
  /** The register and customer the line was priced for (a `priceKey`); unset on a line the till has not priced. */
  pricedFor?: string;
  quantity: number;
  discountAmount: number;
  /** The discount box's text as typed, once it has been typed in; discountAmount is what it reads as. */
  discountText?: string;
  vatRate: number;
  activeLocationStock: number;
}

interface TillPrice {
  variantId: string;
  unitPrice: number;
  regularPrice: number;
  priceListName: string | null;
}

/** A line whose discount box holds text that is not an amount; nothing is sold or held while one does. */
const unreadableDiscount = (item: CartItem) =>
  item.discountText !== undefined && item.discountText.trim() !== '' && parseMoneyInput(item.discountText) === null;

/** Text in a tender, count or opening cash box that is not an amount; an empty box is no tender, nothing counted, or no opening cash. */
const unreadableAmount = (text: string) => text.trim() !== '' && parseMoneyInput(text) === null;

/** The counted cash after a quick-add button; text that is not an amount stays as typed, under its warning. */
const addToCount = (counted: string, amount: number) => {
  if (unreadableAmount(counted)) return counted;
  // Rounded to kuruş: a float sum can print more decimals than parseMoneyInput reads back.
  return String(Math.round(((parseMoneyInput(counted) ?? 0) + amount) * 100) / 100);
};

const POINTS_INPUT_HINT = 'Puanı rakamla, ondalığı virgülle yazın (ör. 150 ya da 12,50); binlik ayırıcı kullanmayın.';

type TenderBox = 'gift' | 'points' | 'mixedCash' | 'mixedCard';

interface Register {
  id: string;
  code: string;
  name: string;
  warehouseId: string;
  defaultLocationId: string;
  sessions: any[];
}

const customerQuery = (customerId: string | null) => (customerId ? `&customerId=${encodeURIComponent(customerId)}` : '');

const NO_BUYER = { taxNumber: '', name: '', taxOffice: '', address: '', district: '', city: '', email: '' };

/**
 * Call the returned function as a request starts; it gives back a check of whether that request is still the
 * newest of its kind. Answers do not come back in the order they were asked: one asked for the till selected
 * before can arrive after the new till's, and only the newest may set the screen.
 */
function useNewestRequest() {
  const newest = useRef(0);
  return () => {
    const request = ++newest.current;
    return () => request === newest.current;
  };
}

export default function PosTerminalPage() {
  // Register & Session state
  const [registers, setRegisters] = useState<Register[]>([]);
  const [selectedRegisterId, setSelectedRegisterId] = useState<string>('');
  // The till selected now, for code that resumes after an await with the till id it started with. A session or
  // held-sales read for a till that is no longer selected, such as the refresh after a hold sent before the
  // till changed, asks nothing: its answer could not be used, and as the newest request it would make the
  // selected till's own answer be dropped.
  const selectedRegisterRef = useRef('');
  const selectRegister = (regId: string) => {
    selectedRegisterRef.current = regId;
    setSelectedRegisterId(regId);
  };
  const [activeSession, setActiveSession] = useState<any>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const startSessionRequest = useNewestRequest();

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartDiscount, setCartDiscount] = useState<number>(0);
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(null);

  // Modals
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showHeldSalesModal, setShowHeldSalesModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);

  // Faz 6.3 Modals & State
  const [showPriceLookupModal, setShowPriceLookupModal] = useState(false);
  const [priceLookupCode, setPriceLookupCode] = useState('');
  const [priceLookupData, setPriceLookupData] = useState<any>(null);
  const [isLookingUpPrice, setIsLookingUpPrice] = useState(false);

  // Register Session Closure State
  const [closureData, setClosureData] = useState<any>(null);
  const [showClosureModal, setShowClosureModal] = useState<boolean>(false);
  const [managerEmailInput, setManagerEmailInput] = useState<string>('');
  const [managerPasswordInput, setManagerPasswordInput] = useState<string>('');
  const [managerReasonInput, setManagerReasonInput] = useState<string>('');

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<PosCustomer | null>(null);
  const customerKey = selectedCustomer?.id ?? null;
  // A price depends on the customer's group and on the register's branch, since a list may be bound to one.
  const priceKey = `${selectedRegisterId}|${customerKey ?? ''}`;
  const priceKeyRef = useRef(priceKey);
  priceKeyRef.current = priceKey;
  const [loyaltyPoints, setLoyaltyPoints] = useState<number | null>(null);

  const [showCashMovementModal, setShowCashMovementModal] = useState(false);
  // Set while a sale waits for a manager's PIN; holds the discount percentage being approved.
  const [approvalPercent, setApprovalPercent] = useState<number | null>(null);

  // Gift card and points tendered against the sale in the payment window.
  const [giftCode, setGiftCode] = useState('');
  const [giftCard, setGiftCard] = useState<{ code: string; balance: number } | null>(null);
  const [giftAmountInput, setGiftAmountInput] = useState('');
  const [pointsInput, setPointsInput] = useState('');
  const [tenderError, setTenderError] = useState('');

  const [isOffline, setIsOffline] = useState(false);

  // Held sales
  const [heldSales, setHeldSales] = useState<any[]>([]);
  const startHeldSalesRequest = useNewestRequest();

  // Payment State
  const [paymentType, setPaymentType] = useState<'CASH' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_TRANSFER' | 'MIXED'>('CASH');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [cardAmount, setCardAmount] = useState<string>('');
  const [isCompletingSale, setIsCompletingSale] = useState(false);
  const [completedSaleData, setCompletedSaleData] = useState<any>(null);

  // Fiscal device (yazar kasa)
  // Kept while a completion's outcome is unknown, so pressing again cannot make a second sale and card charge.
  const saleKey = useRef<string | null>(null);
  // Whether the sale in the fiscal dialog is the one in the cart; only then may finishing it empty the cart.
  const dialogOwnsCart = useRef(false);
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [invoiceCustomer, setInvoiceCustomer] = useState(NO_BUYER);
  const [fiscalSale, setFiscalSale] = useState<(FiscalState & { notice?: string }) | null>(null);
  const [showFiscalDialog, setShowFiscalDialog] = useState(false);
  const [fiscalProblem, setFiscalProblem] = useState<string | null>(null);
  const [hasFiscalDevice, setHasFiscalDevice] = useState(false);
  // Saving a sale without sending it to the device; only for who holds RETAIL_SALE_WITHOUT_DEVICE, and never with an invoice.
  const [skipDevice, setSkipDevice] = useState(false);
  const [externalDocumentNo, setExternalDocumentNo] = useState('');
  const [canSkipDevice, setCanSkipDevice] = useState(false);
  const [buyerInvoiceNo, setBuyerInvoiceNo] = useState('');
  const [returnOutcome, setReturnOutcome] = useState<{ returnId: string; returnNumber: string; saleDocument: string; buyerInvoiceNo?: string | null; refund: string | null } | null>(null);

  // Return state
  const [returnSaleNumber, setReturnSaleNumber] = useState('');
  const [foundSaleToReturn, setFoundSaleToReturn] = useState<any>(null);
  const [returnItemsSelection, setReturnItemsSelection] = useState<Record<string, { qty: number; isDamaged: boolean }>>({});
  const [isProcessingReturn, setIsProcessingReturn] = useState(false);
  const [returnRefund, setReturnRefund] = useState<{ refund: ReturnRefund | null; error: string; loading: boolean } | null>(null);

  // Session Open/Close Inputs
  const [openingCashInput, setOpeningCashInput] = useState<string>('500');
  const [closingCashInput, setClosingCashInput] = useState<string>('');
  const [sessionNotesInput, setSessionNotesInput] = useState<string>('');

  // Status/Error Message
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Online / Offline Listener
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOffline(!navigator.onLine);
      const handleOnline = () => {
        setIsOffline(false);
        showToast('İnternet bağlantısı yeniden sağlandı', 'success');
      };
      const handleOffline = () => {
        setIsOffline(true);
        showToast('İnternet kesildi! Çevrimdışı modda satış tamamlanamaz.', 'error');
      };
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  // Only whether the box is drawn: the server checks the permission on the sale.
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        const user = data.user as { roles: string[]; permissions: string[] } | undefined;
        setCanSkipDevice(!!user && (user.roles.includes('ADMIN') || user.permissions.includes('RETAIL_SALE_WITHOUT_DEVICE')));
      })
      .catch(() => {});
  }, []);

  // Load Registers on Mount
  useEffect(() => {
    fetchRegisters();
  }, []);

  const fetchRegisters = async () => {
    try {
      const res = await fetch('/api/v1/registers');
      const data = await res.json();
      if (data.success && data.data.length > 0) {
        setRegisters(data.data);
        const defaultReg = data.data[0];
        selectRegister(defaultReg.id);
        fetchActiveSession(defaultReg.id);
      }
    } catch (err) {
      showToast('Kasalar yüklenirken hata oluştu', 'error');
    }
  };

  const fetchActiveSession = async (regId: string) => {
    if (regId !== selectedRegisterRef.current) return;
    const isNewest = startSessionRequest();
    setIsLoadingSession(true);
    try {
      const res = await fetch(`/api/v1/registers/${regId}/sessions/active`);
      const data = await res.json();
      if (!isNewest()) return;
      if (data.success) {
        setActiveSession(data.data);
      } else {
        setActiveSession(null);
      }
    } catch (err) {
      if (isNewest()) setActiveSession(null);
    } finally {
      if (isNewest()) setIsLoadingSession(false);
    }
  };

  // A sale left waiting by a reload or another shift has to come back into view.
  useEffect(() => {
    if (!selectedRegisterId) return;
    let current = true;
    setFiscalSale(null);
    setFiscalProblem(null);
    setHasFiscalDevice(false);
    setSkipDevice(false);
    setExternalDocumentNo('');
    fetch(`/api/v1/fiscal/connection?registerId=${selectedRegisterId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!current || !data.success) return;
        setHasFiscalDevice(data.data.hasDevice);
        setFiscalProblem(data.data.problem);
      })
      .catch(() => {});
    openWaitingSale(selectedRegisterId, () => current).catch(() => {});
    return () => {
      current = false;
    };
  }, [selectedRegisterId]);

  const openWaitingSale = async (regId: string, stillWanted = () => true) => {
    const data = await fetch(`/api/v1/fiscal/unfinished?registerId=${regId}`).then((r) => r.json());
    if (!stillWanted() || !data.success || !data.data.sales.length) return;
    dialogOwnsCart.current = false;
    setFiscalSale(data.data.sales[0]);
    setShowFiscalDialog(true);
  };

  const handleRegisterChange = (regId: string) => {
    saleKey.current = null;
    selectRegister(regId);
    // Until the new till's own answers arrive, the previous till's session must not take a sale or a cash
    // movement, and its held sales must not be resumed here.
    setActiveSession(null);
    setHeldSales([]);
    fetchActiveSession(regId);
    fetchHeldSales(regId);
  };

  const fetchHeldSales = async (regId: string) => {
    if (regId !== selectedRegisterRef.current) return;
    const isNewest = startHeldSalesRequest();
    try {
      const res = await fetch(`/api/v1/sales?held=true&registerId=${regId}`);
      const data = await res.json();
      if (isNewest() && data.success) {
        setHeldSales(data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Keep Barcode input focused
  useEffect(() => {
    if (!showPaymentModal && !showSearchModal && !showHeldSalesModal && !showSessionModal && !showReturnModal && !showCustomerModal && !showCashMovementModal) {
      barcodeInputRef.current?.focus();
    }
  }, [showPaymentModal, showSearchModal, showHeldSalesModal, showSessionModal, showReturnModal, showCustomerModal, showCashMovementModal]);

  useEffect(() => {
    setLoyaltyPoints(null);
    setPointsInput('');
    if (!selectedCustomer) return;
    let stale = false;
    api<{ pointsBalance: string }>(`/api/v1/loyalty?customerId=${selectedCustomer.id}`)
      .then((account) => !stale && setLoyaltyPoints(Number(account.pointsBalance)))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [selectedCustomer]);

  // Handle Scan / Barcode Lookup
  const processBarcodeScan = useCallback(
    async (code: string) => {
      if (!code || !code.trim()) return;

      try {
        const res = await fetch(
          `/api/v1/pos/products/lookup?q=${encodeURIComponent(code.trim())}&registerId=${selectedRegisterId}${customerQuery(customerKey)}`
        );
        const data = await res.json();

        if (data.success && data.data.length > 0) {
          const itemData = data.data[0];

          // Check if item exists in cart
          setCart((prevCart) => {
            const existingIdx = prevCart.findIndex((i) => i.variantId === itemData.variantId);
            if (existingIdx >= 0) {
              const updated = [...prevCart];
              updated[existingIdx].quantity += 1;
              return updated;
            } else {
              return [
                ...prevCart,
                {
                  variantId: itemData.variantId,
                  productId: itemData.productId,
                  productName: itemData.productName,
                  brandName: itemData.brandName,
                  mainSku: itemData.mainSku,
                  variantSku: itemData.variantSku,
                  size: itemData.size,
                  color: itemData.color,
                  barcode: itemData.barcode,
                  unitPrice: itemData.unitPrice,
                  originalUnitPrice: itemData.regularPrice,
                  priceListName: itemData.priceListName,
                  pricedFor: priceKey,
                  quantity: 1,
                  discountAmount: 0,
                  vatRate: itemData.vatRate,
                  activeLocationStock: itemData.activeLocationStock,
                },
              ];
            }
          });

          setBarcodeInput('');
          showToast(`${itemData.productName} (${itemData.size}) sepete eklendi`, 'success');
        } else {
          showToast(`'${code}' barkodlu ürün bulunamadı`, 'error');
        }
      } catch (err) {
        showToast('Ürün sorgulama hatası', 'error');
      }
    },
    [selectedRegisterId, customerKey, priceKey]
  );

  // Search Products for Search Modal
  const handleProductSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/v1/pos/products/lookup?q=${encodeURIComponent(query.trim())}&registerId=${selectedRegisterId}${customerQuery(customerKey)}`
      );
      const data = await res.json();
      if (data.success) {
        setSearchResults(data.data.map((item: any) => ({ ...item, pricedFor: priceKey })));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  const addSearchedProductToCart = (itemData: any) => {
    setCart((prevCart) => {
      const existingIdx = prevCart.findIndex((i) => i.variantId === itemData.variantId);
      if (existingIdx >= 0) {
        const updated = [...prevCart];
        updated[existingIdx].quantity += 1;
        return updated;
      } else {
        return [
          ...prevCart,
          {
            variantId: itemData.variantId,
            productId: itemData.productId,
            productName: itemData.productName,
            brandName: itemData.brandName,
            mainSku: itemData.mainSku,
            variantSku: itemData.variantSku,
            size: itemData.size,
            color: itemData.color,
            barcode: itemData.barcode,
            unitPrice: itemData.unitPrice,
            originalUnitPrice: itemData.regularPrice,
            priceListName: itemData.priceListName,
            pricedFor: itemData.pricedFor,
            quantity: 1,
            discountAmount: 0,
            vatRate: itemData.vatRate,
            activeLocationStock: itemData.activeLocationStock,
          },
        ];
      }
    });
    setShowSearchModal(false);
    showToast(`${itemData.productName} sepete eklendi`, 'success');
  };

  // A line keeps the price of the register and customer selected when it was added. Once another register or
  // customer, or no customer, is selected, or a held sale comes back unpriced, the server prices it again; the
  // sale waits for that.
  const [priceRetry, setPriceRetry] = useState(0);
  const [failedPriceRequest, setFailedPriceRequest] = useState<string | null>(null);
  const unpricedVariantIds = [...new Set(cart.filter((i) => i.pricedFor !== priceKey).map((i) => i.variantId))].sort();
  const unpricedKey = unpricedVariantIds.join(',');
  const priceRequest = unpricedKey ? `${priceKey}|${unpricedKey}|${priceRetry}` : '';
  // A failed request leaves the sale button pressable, so that pressing it asks for the prices again.
  const awaitingPrices = !!priceRequest && failedPriceRequest !== priceRequest;
  useEffect(() => {
    if (!priceRequest) return;
    const variantIds = unpricedKey.split(',');
    api<TillPrice[]>('/api/v1/pos/prices', {
      method: 'POST',
      body: JSON.stringify({
        registerId: selectedRegisterId || undefined,
        customerId: customerKey ?? undefined,
        variantIds,
      }),
    })
      .then((prices) => {
        if (priceKeyRef.current !== priceKey) return;
        const byVariant = new Map(prices.map((p) => [p.variantId, p]));
        setCart((prev) =>
          prev.map((line) => {
            if (line.pricedFor === priceKey || !variantIds.includes(line.variantId)) return line;
            const price = byVariant.get(line.variantId);
            // A variant the server no longer prices keeps its price; completing the sale reports it.
            if (!price) return { ...line, pricedFor: priceKey };
            return {
              ...line,
              unitPrice: price.unitPrice,
              originalUnitPrice: price.regularPrice,
              priceListName: price.priceListName,
              pricedFor: priceKey,
            };
          })
        );
      })
      .catch((err) => {
        setFailedPriceRequest(priceRequest);
        showToast(err.message || 'Fiyatlar alınamadı', 'error');
      });
  }, [priceRequest, unpricedKey, priceKey, selectedRegisterId, customerKey]);

  // Cart Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const lineDiscounts = cart.reduce((sum, item) => sum + item.discountAmount, 0);
  const totalDiscount = lineDiscounts + cartDiscount;
  const netTotalBeforeVat = subtotal - totalDiscount;

  // Average VAT calculation
  const vatTotal = cart.reduce((sum, item) => {
    const lineNet = item.unitPrice * item.quantity - item.discountAmount;
    return sum + (lineNet - lineNet / (1 + item.vatRate / 100));
  }, 0);

  const grandTotal = Math.max(0, subtotal - totalDiscount);

  // Tenders that come off a stored balance are taken first; the chosen method pays the rest.
  const toMoney = (value: number) => Math.round(value * 100) / 100;
  const giftTender = giftCard ? toMoney(Math.min(parseMoneyInput(giftAmountInput) ?? 0, giftCard.balance, grandTotal)) : 0;
  const pointsUsed = selectedCustomer ? toMoney(Math.min(parseMoneyInput(pointsInput) ?? 0, loyaltyPoints ?? 0)) : 0;
  const pointsTender = toMoney(Math.min(pointsUsed * DEFAULT_LOYALTY_POLICY.redeemRate, grandTotal - giftTender));
  const amountDue = toMoney(grandTotal - giftTender - pointsTender);
  // A tender box counts only while it is in use; nothing is sold while one holds text that is not an amount.
  const unreadableTenders = (
    [
      { box: 'gift', label: 'Karttan çekilecek tutar', hint: MONEY_INPUT_HINT, text: giftCard ? giftAmountInput : '' },
      { box: 'points', label: 'Kullanılacak puan', hint: POINTS_INPUT_HINT, text: selectedCustomer ? pointsInput : '' },
      { box: 'mixedCash', label: 'Nakit kısmı', hint: MONEY_INPUT_HINT, text: paymentType === 'MIXED' && amountDue > 0 ? cashReceived : '' },
      { box: 'mixedCard', label: 'Kart kısmı', hint: MONEY_INPUT_HINT, text: paymentType === 'MIXED' && amountDue > 0 ? cardAmount : '' },
    ] satisfies { box: TenderBox; label: string; hint: string; text: string }[]
  ).filter((tender) => unreadableAmount(tender.text));
  const unreadableTender = (box: TenderBox) => unreadableTenders.some((tender) => tender.box === box);
  // The cash the customer handed over, for the change shown; a cash sale is booked at amountDue.
  const cashGiven = parseMoneyInput(cashReceived);

  const resetTenders = () => {
    setGiftCode('');
    setGiftCard(null);
    setGiftAmountInput('');
    setPointsInput('');
    setTenderError('');
    setCashReceived('');
    setCardAmount('');
  };

  const lookupGiftCard = async () => {
    setTenderError('');
    setGiftCard(null);
    const code = giftCode.trim().toUpperCase();
    if (!code) return;
    try {
      const card = await api<any>(`/api/v1/gift-cards?code=${encodeURIComponent(code)}`);
      if (!card) throw new Error('Hediye kartı bulunamadı.');
      if (card.status !== 'ACTIVE') throw new Error('Hediye kartı kullanılabilir durumda değil.');
      const balance = Number(card.currentBalance);
      setGiftCard({ code, balance });
      setGiftAmountInput(String(toMoney(Math.min(balance, grandTotal - pointsTender))));
    } catch (err: any) {
      setTenderError(err.message);
    }
  };

  // Cart Item Modifications
  const updateQuantity = (index: number, delta: number) => {
    setCart((prev) => {
      const updated = [...prev];
      const newQty = updated[index].quantity + delta;
      if (newQty <= 0) {
        updated.splice(index, 1);
      } else {
        updated[index].quantity = newQty;
      }
      return updated;
    });
  };

  const removeCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const updateLineDiscount = (index: number, text: string) => {
    setCart((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], discountText: text, discountAmount: parseMoneyInput(text) ?? 0 };
      return updated;
    });
  };

  const refuseUnreadableDiscount = () => {
    const line = cart.find(unreadableDiscount);
    if (line) showToast(`Satır indirimi anlaşılmadı: ${line.productName}. ${MONEY_INPUT_HINT}`, 'error');
    return !!line;
  };

  const refuseUnreadableTender = () => {
    const [tender] = unreadableTenders;
    if (tender) showToast(`${tender.label} anlaşılmadı. ${tender.hint}`, 'error');
    return !!tender;
  };

  // One sale's buyer is never offered to the next, and a new cart is a new sale.
  const forgetSale = () => {
    saleKey.current = null;
    setSkipDevice(false);
    setExternalDocumentNo('');
    setWantsInvoice(false);
    setInvoiceCustomer(NO_BUYER);
  };

  useEffect(() => {
    if (!cart.length) forgetSale();
  }, [cart.length]);

  useEffect(() => {
    setWantsInvoice(false);
    setInvoiceCustomer(NO_BUYER);
  }, [selectedCustomer?.id]);

  const clearCart = () => {
    setCart([]);
    setCartDiscount(0);
    setSelectedItemIndex(null);
    resetTenders();
  };

  // Keyboard Shortcuts (F2, F4, F6, F8, F9, F10, F12, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if inside text inputs (unless scanner capture)
      const target = e.target as HTMLElement;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (isInput && target.getAttribute('data-scanner-capture') !== 'true' && e.key !== 'Escape') {
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        setShowSearchModal(true);
      } else if (e.key === 'F4' && cart.length > 0) {
        e.preventDefault();
        const newQty = prompt('Seçili ürün için yeni miktar girin:', '1');
        if (newQty && !isNaN(Number(newQty))) {
          const qty = parseInt(newQty, 10);
          if (qty > 0 && selectedItemIndex !== null) {
            setCart((prev) => {
              const updated = [...prev];
              updated[selectedItemIndex].quantity = qty;
              return updated;
            });
          }
        }
      } else if (e.key === 'F6' && cart.length > 0) {
        e.preventDefault();
        const disc = prompt('Sepet indirimi tutarı girin (₺):', '0');
        if (disc !== null) {
          const amount = parseMoneyInput(disc);
          if (amount === null) showToast(`Sepet indirimi anlaşılmadı. ${MONEY_INPUT_HINT}`, 'error');
          else setCartDiscount(amount);
        }
      } else if (e.key === 'F7') {
        e.preventDefault();
        setShowCustomerModal(true);
      } else if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        handleHoldSale();
      } else if (e.key === 'F9') {
        e.preventDefault();
        fetchHeldSales(selectedRegisterId);
        setShowHeldSalesModal(true);
      } else if (e.key === 'F10' || e.key === 'F12') {
        e.preventDefault();
        if (cart.length > 0 && activeSession) {
          if (!refuseUnreadableDiscount()) setShowPaymentModal(true);
        } else if (!activeSession) {
          showToast('Satış yapabilmek için önce kasayı açmalısınız', 'error');
        }
      } else if (e.key === 'Escape') {
        if (approvalPercent !== null) setApprovalPercent(null);
        else if (showCustomerModal) setShowCustomerModal(false);
        else if (showCashMovementModal) setShowCashMovementModal(false);
        else if (showPaymentModal) setShowPaymentModal(false);
        else if (showSearchModal) setShowSearchModal(false);
        else if (showHeldSalesModal) setShowHeldSalesModal(false);
        else if (showSessionModal) setShowSessionModal(false);
        else if (showReturnModal) setShowReturnModal(false);
        else if (cart.length > 0) {
          if (confirm('Sepeti temizlemek istediğinize emin misiniz?')) {
            clearCart();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, selectedItemIndex, activeSession, showPaymentModal, showSearchModal, showHeldSalesModal, selectedRegisterId, showCustomerModal, showCashMovementModal, approvalPercent]);

  // Hold Sale
  const handleHoldSale = async () => {
    if (cart.length === 0 || refuseUnreadableDiscount()) return;
    try {
      const res = await fetch('/api/v1/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registerId: selectedRegisterId,
          registerSessionId: activeSession?.id,
          items: cart.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            discountAmount: i.discountAmount,
          })),
          cartDiscount,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast('Satış askıya alındı / bekletildi', 'success');
        clearCart();
        fetchHeldSales(selectedRegisterId);
      } else {
        showToast(data.error || 'Satış bekletilemedi', 'error');
      }
    } catch (err) {
      showToast('İşlem başarısız', 'error');
    }
  };

  // Resume Held Sale
  const resumeHeldSale = (heldSale: any) => {
    const loadedCart: CartItem[] = heldSale.items.map((i: any) => ({
      variantId: i.variantId,
      productId: i.productId || '',
      productName: i.productNameSnapshot || 'Ürün',
      brandName: '',
      variantSku: i.variantSkuSnapshot || '',
      size: i.sizeSnapshot || '',
      color: i.colorSnapshot || '',
      barcode: i.barcodeSnapshot || '',
      unitPrice: Number(i.unitPrice),
      originalUnitPrice: Number(i.originalUnitPrice || i.unitPrice),
      quantity: i.quantity,
      discountAmount: Number(i.discountAmount || 0),
      vatRate: Number(i.vatRate || 20),
      activeLocationStock: 999,
    }));

    forgetSale();
    setCart(loadedCart);
    setCartDiscount(Number(heldSale.discount || 0));
    setShowHeldSalesModal(false);
    showToast(`${heldSale.saleNumber} nolu bekleyen satış sepetinize yüklendi`, 'info');
  };

  const openingCashUnreadable = unreadableAmount(openingCashInput);

  // Open Register Session
  const handleOpenSession = async () => {
    if (openingCashUnreadable) {
      showToast(`Açılış nakdi anlaşılmadı. ${MONEY_INPUT_HINT}`, 'error');
      return;
    }
    try {
      const res = await fetch(`/api/v1/registers/${selectedRegisterId}/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          openingCash: parseMoneyInput(openingCashInput) ?? 0,
          notes: sessionNotesInput,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActiveSession(data.data);
        setShowSessionModal(false);
        showToast('Kasa oturumu başarıyla açıldı', 'success');
      } else {
        showToast(data.error || 'Kasa açılamadı', 'error');
      }
    } catch (err) {
      showToast('Oturum açma hatası', 'error');
    }
  };

  // Close Register Session
  const handleCloseSession = async () => {
    if (!activeSession) return;
    if (unreadableAmount(closingCashInput)) {
      showToast(`Sayılan nakit anlaşılmadı. ${MONEY_INPUT_HINT}`, 'error');
      return;
    }
    try {
      const parsedClosingCash = parseMoneyInput(closingCashInput) ?? 0;
      const res = await fetch(`/api/v1/registers/${selectedRegisterId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          closingCash: parsedClosingCash,
          notes: sessionNotesInput,
          managerEmail: managerEmailInput,
          managerPassword: managerPasswordInput,
          managerReason: managerReasonInput,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setClosureData(data.data);
        setActiveSession(null);
        setShowSessionModal(false);
        setShowClosureModal(true);
        setManagerPasswordInput('');
        setManagerReasonInput('');
        showToast('Kasa Oturumu Başarıyla Kapatıldı!', 'success');
      } else {
        showToast(data.error || 'Kasa kapatılamadı', 'error');
      }
    } catch (err) {
      showToast('Oturum kapatma hatası', 'error');
    }
  };

  // Complete Sale Execution
  const handleFinalizeSale = async (managerApprovalId?: string) => {
    if (isOffline) {
      showToast('Çevrimdışı durumda satış tamamlanamaz! Lütfen internet bağlantısını kontrol ediniz.', 'error');
      return;
    }
    if (cart.length === 0 || !activeSession || refuseUnreadableDiscount() || refuseUnreadableTender()) return;
    if (unpricedKey) {
      setPriceRetry((n) => n + 1);
      showToast('Fiyatlar seçili kasa ve müşteriye göre güncelleniyor; birazdan tekrar deneyin.', 'info');
      return;
    }

    setIsCompletingSale(true);

    try {
      const payments: any[] = [];
      if (giftCard && giftTender > 0) {
        payments.push({ paymentType: 'GIFT_CARD', amount: giftTender, referenceNo: giftCard.code });
      }
      if (pointsTender > 0) payments.push({ paymentType: 'LOYALTY_POINTS', amount: pointsTender });

      if (amountDue > 0) {
        if (paymentType === 'MIXED') {
          const cashVal = parseMoneyInput(cashReceived) ?? 0;
          const cardVal = parseMoneyInput(cardAmount) ?? 0;
          if (cashVal > 0) payments.push({ paymentType: 'CASH', amount: cashVal });
          if (cardVal > 0) payments.push({ paymentType: 'CREDIT_CARD', amount: cardVal });
        } else {
          payments.push({ paymentType: paymentType === 'DEBIT_CARD' ? 'CREDIT_CARD' : paymentType, amount: amountDue });
        }
      }

      const idempotencyKey = (saleKey.current ??= `POS_SALE_${selectedRegisterId}_${Date.now()}`);

      const res = await fetch('/api/v1/sales/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          registerId: selectedRegisterId,
          registerSessionId: activeSession.id,
          items: cart.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            discountAmount: i.discountAmount,
          })),
          payments,
          cartDiscount,
          customerId: selectedCustomer?.id || undefined,
          invoice: hasFiscalDevice && wantsInvoice && !skipDevice ? invoiceCustomer : undefined,
          withoutDevice: hasFiscalDevice && canSkipDevice && skipDevice ? true : undefined,
          externalDocumentNo:
            hasFiscalDevice && canSkipDevice && skipDevice && externalDocumentNo.trim() ? externalDocumentNo.trim() : undefined,
          idempotencyKey,
          managerApprovalId,
        }),
      });

      const data = await res.json();
      // A changed cart under the same key stays refused until it is cleared, or what was sold would be sold again.
      const cartChanged = data.code === 'IDEMPOTENCY_PAYLOAD_MISMATCH';
      if (res.status < 500 && !cartChanged) saleKey.current = null;
      if (data.success && data.fiscal) {
        dialogOwnsCart.current = true;
        // The receipt is the device's, so no preview here; the cart stays until the receipt is out.
        setShowPaymentModal(false);
        setWantsInvoice(false);
        setFiscalSale(data.fiscal);
        setShowFiscalDialog(true);
        if (data.fiscal.saleStatus === 'COMPLETED') {
          clearCart();
          setSelectedCustomer(null);
        }
      } else if (data.success) {
        setCompletedSaleData(data.data);
        setShowPaymentModal(false);
        setShowReceiptModal(true);
        clearCart();
        setSelectedCustomer(null);
        showToast('Satış Başarıyla Tamamlandı!', 'success');
      } else if (data.code === 'MANAGER_APPROVAL_REQUIRED') {
        setApprovalPercent((totalDiscount / subtotal) * 100);
      } else {
        showToast(data.error || 'Satış tamamlanamadı', 'error');
        if (cartChanged && data.fiscal) {
          // Shown without owning the cart: finishing that sale must not empty what is being rung up now.
          dialogOwnsCart.current = false;
          setShowPaymentModal(false);
          setFiscalSale({ ...data.fiscal, notice: data.error });
          setShowFiscalDialog(true);
        } else if (data.code === 'FISCAL_SALE_PENDING') {
          setShowPaymentModal(false);
          await openWaitingSale(selectedRegisterId);
        }
      }
    } catch (err) {
      showToast('İşlem hatası', 'error');
    } finally {
      setIsCompletingSale(false);
    }
  };

  // Search Sale to Return
  const handleSearchSaleToReturn = async () => {
    if (!returnSaleNumber.trim()) return;
    try {
      const res = await fetch(`/api/v1/sales?saleNumber=${encodeURIComponent(returnSaleNumber.trim())}`);
      const data = await res.json();
      if (data.success && data.items.length > 0) {
        setFoundSaleToReturn(data.items[0]);
        setBuyerInvoiceNo('');
        const initialSel: Record<string, { qty: number; isDamaged: boolean }> = {};
        data.items[0].items.forEach((item: any) => {
          initialSel[item.id] = { qty: 0, isDamaged: false };
        });
        setReturnItemsSelection(initialSel);
      } else {
        showToast('Satış kaydı bulunamadı', 'error');
      }
    } catch (err) {
      showToast('Arama hatası', 'error');
    }
  };

  const chosenReturnItems = useCallback(
    () =>
      Object.entries(returnItemsSelection)
        .filter(([_, val]) => val.qty > 0)
        .map(([saleItemId, val]) => {
          const item = foundSaleToReturn.items.find((i: any) => i.id === saleItemId);
          return {
            saleItemId,
            variantId: item.variantId,
            quantity: val.qty,
            isDamaged: val.isDamaged,
          };
        }),
    [foundSaleToReturn, returnItemsSelection]
  );

  // What the chosen pieces give back, and how, shown before the return is taken.
  useEffect(() => {
    const items = foundSaleToReturn && showReturnModal ? chosenReturnItems() : [];
    if (items.length === 0) {
      setReturnRefund(null);
      return;
    }
    setReturnRefund((prev) => (prev ? { ...prev, loading: true } : prev));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/sales/${foundSaleToReturn.id}/return/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items }),
          signal: controller.signal,
        });
        const data = await res.json();
        setReturnRefund(
          data.success
            ? { refund: data.data, error: '', loading: false }
            : { refund: null, error: data.error || 'Geri ödeme hesaplanamadı', loading: false }
        );
      } catch {
        if (!controller.signal.aborted) setReturnRefund({ refund: null, error: 'Geri ödeme hesaplanamadı', loading: false });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [foundSaleToReturn, showReturnModal, chosenReturnItems]);

  // Submit Sale Return
  const handleSubmitReturn = async () => {
    if (!foundSaleToReturn) return;

    const returnItemsPayload = chosenReturnItems();

    if (returnItemsPayload.length === 0) {
      showToast('İade edilecek en az bir ürün seçmelisiniz', 'error');
      return;
    }

    setIsProcessingReturn(true);
    try {
      const res = await fetch(`/api/v1/sales/${foundSaleToReturn.id}/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registerId: selectedRegisterId,
          items: returnItemsPayload,
          reason: 'Müşteri Kasa İadesi',
          buyerInvoiceNo: foundSaleToReturn.buyerIssuesReturnInvoice ? buyerInvoiceNo : undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast(`İade Tamamlandı! (${data.data.returnNumber})`, 'success');
        if (data.saleDocument) {
          setReturnOutcome({
            returnId: data.data.id,
            returnNumber: data.data.returnNumber,
            saleDocument: data.saleDocument,
            buyerInvoiceNo: data.buyerInvoiceNo,
            refund: !data.cardRefund
              ? null
              : data.cardRefund.status === 'DONE'
                ? `Kart iadesi yazar kasadan yapıldı (${Number(data.cardRefund.amount).toFixed(2)} ₺).`
                : data.cardRefund.message || 'Kart iadesi tamamlanmadı; Yazar Kasa ekranından sonuçlandırın.',
          });
        }
        setShowReturnModal(false);
        setFoundSaleToReturn(null);
      } else {
        showToast(data.error || 'İade gerçekleştirilemedi', 'error');
      }
    } catch (err) {
      showToast('İade hatası', 'error');
    } finally {
      setIsProcessingReturn(false);
    }
  };

  // Print Thermal Receipt
  const handlePrintReceipt = () => {
    if (!completedSaleData) return;
    const printWindow = window.open(`/api/v1/sales/${completedSaleData.id}/receipt?width=80mm`, '_blank');
    if (printWindow) {
      printWindow.onload = () => {
        printWindow.print();
      };
    }
  };

  const selectedRegister = registers.find((r) => r.id === selectedRegisterId);

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans select-none">
      {/* Background Hardware Barcode HID Listener */}
      <HardwareHidListener onScan={processBarcodeScan} />

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-[60] px-6 py-3 rounded-2xl shadow-2xl border text-sm font-bold flex items-center gap-3 animate-bounce ${
            toastMessage.type === 'success'
              ? 'bg-emerald-600 border-emerald-400 text-white'
              : toastMessage.type === 'error'
              ? 'bg-rose-600 border-rose-400 text-white'
              : 'bg-sky-600 border-sky-400 text-white'
          }`}
        >
          {toastMessage.type === 'success' && <CheckCircle2 className="w-5 h-5" />}
          {toastMessage.type === 'error' && <XCircle className="w-5 h-5" />}
          {toastMessage.type === 'info' && <AlertTriangle className="w-5 h-5" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* TOP KASA HEADER BAR */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Store className="w-6 h-6 text-sky-400" />
            <h1 className="font-black text-lg text-white tracking-wide uppercase">MAĞAZA KASA TERMINALI</h1>
          </div>

          {/* Active Register Selection */}
          <div className="flex items-center gap-2 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
            <Calculator className="w-4 h-4 text-sky-400" />
            <select
              value={selectedRegisterId}
              onChange={(e) => handleRegisterChange(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-200 focus:outline-none cursor-pointer"
            >
              {registers.map((reg) => (
                <option key={reg.id} value={reg.id} className="bg-slate-900 text-white">
                  {reg.code} - {reg.name}
                </option>
              ))}
            </select>
          </div>

          {/* Active Session Status Badge */}
          {activeSession ? (
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-xl text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              OTURUM AÇIK ({activeSession.user?.name || 'Kasiyer'})
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 text-rose-400 px-3 py-1 rounded-xl text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              OTURUM KAPALI
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Held Sales Badge */}
          <button
            onClick={() => {
              fetchHeldSales(selectedRegisterId);
              setShowHeldSalesModal(true);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 text-xs font-bold transition-all cursor-pointer"
          >
            <PauseCircle className="w-4 h-4" />
            Bekleyen Satışlar ({heldSales.length})
          </button>

          {activeSession && (
            <button
              onClick={() => setShowCashMovementModal(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              Kasa Giriş / Çıkış
            </button>
          )}

          {/* Register Session Open/Close Button */}
          <button
            onClick={() => {
              if (activeSession) fetchActiveSession(selectedRegisterId);
              setShowSessionModal(true);
            }}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md ${
              activeSession
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            {activeSession ? 'Kasa Kapat' : 'Kasa Aç'}
          </button>

          {/* Quick Exit / Back Link */}
          <Link
            href="/"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            title="Yönetim Paneline Dön"
          >
            <X className="w-5 h-5" />
          </Link>
        </div>
      </header>

      {fiscalProblem && (
        <div role="alert" className="px-4 py-2 bg-amber-950 text-amber-200 text-xs font-bold flex-shrink-0">
          Yazar kasa bağlı değil: {fiscalProblem}
        </div>
      )}
      {hasFiscalDevice && fiscalSale?.saleStatus === 'AWAITING_FISCAL' && !showFiscalDialog && (
        <button
          onClick={() => setShowFiscalDialog(true)}
          className="px-4 py-2 bg-sky-900 text-sky-100 text-xs font-bold text-left flex-shrink-0"
        >
          {fiscalSale.saleNumber} satışı yazar kasada bekliyor. Açmak için dokunun.
        </button>
      )}

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT / CENTER: BARCODE & CART TABLE (65% width) */}
        <div className="flex-1 flex flex-col border-r border-slate-800 bg-slate-950 p-4 gap-4 overflow-hidden">
          {/* Barcode & Search Input Bar */}
          <div className="flex items-center gap-3 bg-slate-900 p-2 rounded-2xl border border-slate-800 shadow-inner">
            <div className="flex-1 flex items-center gap-3 px-3 py-2 bg-slate-950 rounded-xl border border-slate-800 focus-within:border-sky-500 transition-all">
              <BarcodeIcon className="w-6 h-6 text-sky-400" />
              <input
                ref={barcodeInputRef}
                type="text"
                data-scanner-capture="true"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    processBarcodeScan(barcodeInput);
                  }
                }}
                placeholder="Barkod Okutun veya Manuel Kod Girin (Enter)..."
                className="w-full bg-transparent text-lg font-bold text-white placeholder-slate-500 focus:outline-none"
                autoFocus
              />
            </div>

            <button
              onClick={() => setShowSearchModal(true)}
              className="px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-sky-600/20"
            >
              <Search className="w-4 h-4" />
              Ürün Ara (F2)
            </button>

            {selectedCustomer ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/40 text-xs max-w-[240px]">
                <button onClick={() => setShowCustomerModal(true)} className="text-left min-w-0">
                  <div className="font-bold text-white truncate">{selectedCustomer.firstName} {selectedCustomer.lastName}</div>
                  <div className="text-indigo-300">{loyaltyPoints === null ? 'Müşteri' : `${formatNumber(loyaltyPoints)} puan`}</div>
                </button>
                <button onClick={() => setSelectedCustomer(null)} aria-label="Müşteriyi kaldır" className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowCustomerModal(true)}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <User className="w-4 h-4" />
                Müşteri Seç (F7)
              </button>
            )}
          </div>

          {/* Cart Table Container */}
          <div className="flex-1 bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden flex flex-col">
            <div className="bg-slate-950/80 px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-400">
              <div className="w-12 text-center">#</div>
              <div className="flex-1">ÜRÜN / AÇIKLAMA</div>
              <div className="w-24 text-center">BEDEN / RENK</div>
              <div className="w-32 text-center">MİKTAR</div>
              <div className="w-28 text-right">BİRİM FİYAT</div>
              <div className="w-24 text-right">İNDİRİM</div>
              <div className="w-32 text-right">TOPLAM</div>
              <div className="w-12 text-center">SİL</div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-600 gap-3">
                  <ShoppingCart className="w-16 h-16 opacity-30" />
                  <p className="text-sm font-semibold">Sepet boş. Barkod okutun veya F2 ile ürün arayın.</p>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <div
                    key={item.variantId + '_' + idx}
                    onClick={() => setSelectedItemIndex(idx)}
                    className={`px-4 py-3 flex items-center justify-between text-xs font-semibold transition-all cursor-pointer hover:bg-slate-850 ${
                      selectedItemIndex === idx ? 'bg-sky-950/40 border-l-4 border-sky-500' : ''
                    }`}
                  >
                    <div className="w-12 text-center text-slate-500 font-bold">{idx + 1}</div>
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="text-white font-bold text-sm truncate">{item.productName}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span>SKU: {item.variantSku}</span>
                        <span>• Barkod: {item.barcode}</span>
                        {item.activeLocationStock <= 3 && (
                          <span className="text-amber-400 font-bold">(Kritik Stok: {item.activeLocationStock})</span>
                        )}
                      </div>
                    </div>
                    <div className="w-24 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-sky-400 font-bold border border-slate-700">
                        {item.size} / {item.color}
                      </span>
                    </div>

                    {/* Quantity Control */}
                    <div className="w-32 flex items-center justify-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQuantity(idx, -1);
                        }}
                        className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center border border-slate-700"
                      >
                        -
                      </button>
                      <span className="w-10 text-center font-extrabold text-sm text-white">{item.quantity}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQuantity(idx, 1);
                        }}
                        className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center border border-slate-700"
                      >
                        +
                      </button>
                    </div>

                    {/* Unit Price */}
                    <div className="w-28 text-right">
                      <div className="font-bold text-slate-200">{item.unitPrice.toFixed(2)} ₺</div>
                      {item.priceListName && (
                        <div className="text-[10px] leading-tight font-bold text-indigo-300 break-words" title={`Normal fiyat ${item.originalUnitPrice.toFixed(2)} ₺`}>
                          {item.priceListName}
                        </div>
                      )}
                    </div>

                    {/* Discount */}
                    <div className="w-24 text-right">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Satır indirimi ${item.productName}`}
                        aria-invalid={unreadableDiscount(item)}
                        title={unreadableDiscount(item) ? MONEY_INPUT_HINT : undefined}
                        value={item.discountText ?? (item.discountAmount ? String(item.discountAmount) : '')}
                        placeholder="-"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateLineDiscount(idx, e.target.value)}
                        className={`w-20 bg-slate-950 border rounded-lg px-2 py-1 text-right font-bold text-amber-400 placeholder-slate-600 focus:outline-none ${
                          unreadableDiscount(item) ? 'border-rose-500 focus:border-rose-400' : 'border-slate-800 focus:border-amber-500'
                        }`}
                      />
                    </div>

                    {/* Line Total */}
                    <div className="w-32 text-right font-extrabold text-sm text-emerald-400">
                      {((item.unitPrice * item.quantity) - item.discountAmount).toFixed(2)} ₺
                    </div>

                    {/* Delete button */}
                    <div className="w-12 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCartItem(idx);
                        }}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: TOTALS & PAYMENT BUTTONS (35% width) */}
        <div className="w-[420px] bg-slate-900 border-l border-slate-800 p-5 flex flex-col justify-between flex-shrink-0">
          <div className="space-y-4">
            {/* Session Alert Warning if closed */}
            {!activeSession && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 text-center space-y-2">
                <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto animate-bounce" />
                <h4 className="font-bold text-sm text-rose-400">KASA OTURUMU KAPALI</h4>
                <p className="text-xs text-slate-400">Satış işlemini tamamlamak için önce kasayı açmanız gerekmektedir.</p>
                <button
                  onClick={() => setShowSessionModal(true)}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all shadow-md"
                >
                  Kasa Oturumunu Aç
                </button>
              </div>
            )}

            {/* Cart Summary Card */}
            <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 space-y-3 text-sm">
              <div className="flex justify-between text-slate-400 font-semibold">
                <span>Ara Toplam</span>
                <span className="text-white font-bold">{subtotal.toFixed(2)} ₺</span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between text-amber-400 font-semibold">
                  <span>Toplam İndirim</span>
                  <span className="font-bold">-{totalDiscount.toFixed(2)} ₺</span>
                </div>
              )}
              <div className="flex justify-between text-slate-400 font-semibold">
                <span>KDV Dahil Tutarlar</span>
                <span className="text-slate-300 font-bold">{vatTotal.toFixed(2)} ₺</span>
              </div>

              <div className="border-t border-slate-800 pt-3">
                <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">GENEL TOPLAM</div>
                <div className="text-4xl font-black text-emerald-400 tracking-tight mt-1">
                  {grandTotal.toFixed(2)} <span className="text-2xl font-bold">₺</span>
                </div>
              </div>
            </div>

            {/* Payment Method Selector Presets */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ödeme Yöntemi</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setPaymentType('CASH')}
                  className={`p-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentType === 'CASH'
                      ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg shadow-emerald-600/30'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-750'
                  }`}
                >
                  <Banknote className="w-4 h-4" /> Nakit
                </button>

                <button
                  onClick={() => setPaymentType('CREDIT_CARD')}
                  className={`p-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentType === 'CREDIT_CARD'
                      ? 'bg-sky-600 border-sky-400 text-white shadow-lg shadow-sky-600/30'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-750'
                  }`}
                >
                  <CreditCard className="w-4 h-4" /> Kredi Kartı
                </button>

                <button
                  onClick={() => setPaymentType('BANK_TRANSFER')}
                  className={`p-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentType === 'BANK_TRANSFER'
                      ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-600/30'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-750'
                  }`}
                >
                  <Building2 className="w-4 h-4" /> Havale / EFT
                </button>

                <button
                  onClick={() => setPaymentType('MIXED')}
                  className={`p-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentType === 'MIXED'
                      ? 'bg-purple-600 border-purple-400 text-white shadow-lg shadow-purple-600/30'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-750'
                  }`}
                >
                  <Layers className="w-4 h-4" /> Karma Ödeme
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3 pt-4 border-t border-slate-800">
            <button
              disabled={cart.length === 0 || !activeSession}
              onClick={() => !refuseUnreadableDiscount() && setShowPaymentModal(true)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-lg tracking-wide shadow-xl shadow-emerald-600/20 flex items-center justify-center gap-3 transition-all cursor-pointer active:scale-98"
            >
              <CheckCircle2 className="w-6 h-6" /> SATIŞI TAMAMLA (F12)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={cart.length === 0}
                onClick={handleHoldSale}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-400 font-bold text-xs flex items-center justify-center gap-2 border border-slate-700 transition-all cursor-pointer"
              >
                <PauseCircle className="w-4 h-4" /> Beklet (F8)
              </button>

              <button
                disabled={cart.length === 0}
                onClick={() => {
                  if (confirm('Sepet temizlensin mi?')) clearCart();
                }}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-rose-400 font-bold text-xs flex items-center justify-center gap-2 border border-slate-700 transition-all cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Sepeti Temizle
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SHORTCUT & ACTION BAR */}
      <footer className="h-10 bg-slate-950 border-t border-slate-800 px-4 flex items-center justify-between text-[11px] font-semibold text-slate-400 flex-shrink-0">
        <div className="flex items-center gap-4">
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F2</kbd> Ürün Ara</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F4</kbd> Miktar</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F6</kbd> İndirim</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F7</kbd> Müşteri</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F8</kbd> Beklet</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F9</kbd> Bekleyenler</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">F12</kbd> Ödeme</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">Esc</kbd> Kapat</span>
        </div>

        <div className="flex items-center gap-4">
          <Link href="/pos/z-report" className="text-sky-400 hover:text-sky-300 font-bold">
            Gün Sonu Raporu
          </Link>
          <button
            onClick={() => setShowReturnModal(true)}
            className="flex items-center gap-1.5 text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Satış İadesi
          </button>
          <span>Kasa: {selectedRegister?.code || 'KASA-01'}</span>
        </div>
      </footer>

      {/* MODAL 1: PAYMENT MODAL */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  <Calculator className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-lg text-white">ÖDEME AL VE SATIŞI TAMAMLA</h3>
                  <p className="text-xs text-slate-400">Harici POS cihazından tahsilatı yaptıktan sonra onaylayın.</p>
                </div>
              </div>
              <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-white p-2">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Total Display */}
            <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 flex justify-between items-center">
              <span className="text-slate-400 font-bold text-sm">Ödenecek Tutar:</span>
              <span className="text-3xl font-black text-emerald-400">{grandTotal.toFixed(2)} ₺</span>
            </div>

            {/* Gift card and loyalty points */}
            <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 space-y-3 text-xs">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Hediye kartı kodu"
                  value={giftCode}
                  onChange={(e) => {
                    setGiftCode(e.target.value);
                    setGiftCard(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && lookupGiftCard()}
                  placeholder="Hediye kartı kodu (GC-...)"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold font-mono uppercase placeholder:normal-case placeholder:font-sans focus:border-sky-500 focus:outline-none"
                />
                <button onClick={lookupGiftCard} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold">
                  Kartı Sorgula
                </button>
              </div>
              {giftCard && (
                <label className="flex items-center justify-between gap-3 text-slate-300 font-bold">
                  <span>Karttan çekilecek (bakiye {formatCurrency(giftCard.balance)})</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-invalid={unreadableTender('gift')}
                    value={giftAmountInput}
                    onChange={(e) => setGiftAmountInput(e.target.value)}
                    className={`w-32 bg-slate-900 border rounded-lg px-3 py-1.5 text-right text-white font-bold ${unreadableTender('gift') ? 'border-rose-500' : 'border-slate-700'}`}
                  />
                </label>
              )}
              {tenderError && <p role="alert" className="font-bold text-rose-400">{tenderError}</p>}
              {selectedCustomer && loyaltyPoints !== null && loyaltyPoints > 0 && (
                <label className="flex items-center justify-between gap-3 text-slate-300 font-bold">
                  <span>Kullanılacak puan (bakiye {formatNumber(loyaltyPoints)}, 1 puan = {DEFAULT_LOYALTY_POLICY.redeemRate} ₺)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-invalid={unreadableTender('points')}
                    value={pointsInput}
                    onChange={(e) => setPointsInput(e.target.value)}
                    className={`w-32 bg-slate-900 border rounded-lg px-3 py-1.5 text-right text-white font-bold ${unreadableTender('points') ? 'border-rose-500' : 'border-slate-700'}`}
                  />
                </label>
              )}
              {giftTender + pointsTender > 0 && (
                <div className="flex justify-between border-t border-slate-800 pt-2 font-extrabold text-sm text-amber-300">
                  <span>Kalan ödeme</span>
                  <span>{amountDue.toFixed(2)} ₺</span>
                </div>
              )}
            </div>

            {/* Cash Received & Change Calculation */}
            {paymentType === 'MIXED' && amountDue > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-bold text-slate-400 uppercase">
                  Nakit kısmı
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-invalid={unreadableTender('mixedCash')}
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    className={`w-full mt-1 bg-slate-950 border rounded-xl px-3 py-2 text-lg font-black text-white ${unreadableTender('mixedCash') ? 'border-rose-500' : 'border-slate-800'}`}
                  />
                </label>
                <label className="text-xs font-bold text-slate-400 uppercase">
                  Kart kısmı
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-invalid={unreadableTender('mixedCard')}
                    value={cardAmount}
                    onChange={(e) => setCardAmount(e.target.value)}
                    className={`w-full mt-1 bg-slate-950 border rounded-xl px-3 py-2 text-lg font-black text-white ${unreadableTender('mixedCard') ? 'border-rose-500' : 'border-slate-800'}`}
                  />
                </label>
              </div>
            )}

            {unreadableTenders.map((tender) => (
              <p key={tender.box} role="alert" className="text-sm font-bold text-amber-400">
                {tender.label} anlaşılmadı. {tender.hint}
              </p>
            ))}

            {paymentType === 'CASH' && amountDue > 0 && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Alınan Nakit Tutar</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Alınan Nakit Tutar"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={amountDue.toFixed(2)}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-2xl font-black text-white focus:border-emerald-500 focus:outline-none"
                    autoFocus
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setCashReceived(amountDue.toString())}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-400 border border-slate-700"
                  >
                    Tam Tutar ({amountDue.toFixed(2)} ₺)
                  </button>
                  {[50, 100, 200, 500, 1000, 2000].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setCashReceived(preset.toString())}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700"
                    >
                      {preset} ₺
                    </button>
                  ))}
                </div>

                {/* Change Calculation */}
                {cashGiven !== null && cashGiven >= amountDue && (
                  <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 flex justify-between items-center text-emerald-400 font-bold text-lg">
                    <span>Para Üstü:</span>
                    <span>{(cashGiven - amountDue).toFixed(2)} ₺</span>
                  </div>
                )}
                {cashGiven === null && cashReceived.trim() !== '' && (
                  <p role="alert" className="text-sm font-bold text-amber-400">Alınan nakit anlaşılmadı. {MONEY_INPUT_HINT}</p>
                )}
              </div>
            )}

            {paymentType === 'CREDIT_CARD' && amountDue > 0 && (
              <div className="bg-sky-500/10 border border-sky-500/30 rounded-2xl p-4 text-sky-300 text-xs font-semibold leading-relaxed">
                <CreditCard className="w-6 h-6 mb-2 text-sky-400" />
                Ödeme banka POS cihazından tahsil edildikten sonra &quot;Onayla ve Satışı Tamamla&quot; butonuna basınız. Sistem otomatik stok düşümü yapacaktır.
              </div>
            )}

            {hasFiscalDevice && (
              <div className="space-y-3">
                {canSkipDevice && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-200">
                      <input
                        type="checkbox"
                        checked={skipDevice}
                        onChange={(e) => {
                          setSkipDevice(e.target.checked);
                          if (e.target.checked) setWantsInvoice(false);
                        }}
                      />
                      Yazar kasaya göndermeden kaydet
                    </label>
                    {skipDevice && (
                      <label className="block text-xs text-slate-400">
                        Belge no (isteğe bağlı)
                        <input
                          value={externalDocumentNo}
                          maxLength={64}
                          onChange={(e) => setExternalDocumentNo(e.target.value)}
                          className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                        />
                        <span className="block mt-1 text-slate-500">
                          Fiş ya da faturası başka yerde kesildiyse numarasını yazın. Satış yazar kasa fişi olmadan kaydedilir.
                        </span>
                      </label>
                    )}
                  </div>
                )}
                <label className={`flex items-center gap-2 text-sm font-bold ${skipDevice ? 'text-slate-500' : 'text-slate-200'}`}>
                  <input
                    type="checkbox"
                    disabled={skipDevice}
                    checked={wantsInvoice}
                    onChange={(e) => {
                      setWantsInvoice(e.target.checked);
                      if (e.target.checked && selectedCustomer) {
                        setInvoiceCustomer({
                          taxNumber: selectedCustomer.taxNo ?? '',
                          name: `${selectedCustomer.firstName ?? ''} ${selectedCustomer.lastName ?? ''}`.trim(),
                          taxOffice: selectedCustomer.taxOffice ?? '',
                          address: selectedCustomer.address ?? '',
                          district: '',
                          city: '',
                          email: selectedCustomer.email ?? '',
                        });
                      }
                    }}
                  />
                  Fatura istiyor (e-Arşiv)
                </label>
                {wantsInvoice && (
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['taxNumber', 'VKN / TCKN'],
                        ['name', 'Ad soyad / unvan'],
                        ['taxOffice', 'Vergi dairesi (VKN için)'],
                        ['email', 'E-posta'],
                        ['address', 'Adres'],
                        ['district', 'İlçe'],
                        ['city', 'İl'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="text-xs text-slate-400">
                        {label}
                        <input
                          value={invoiceCustomer[key]}
                          onChange={(e) => setInvoiceCustomer({ ...invoiceCustomer, [key]: e.target.value })}
                          className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 flex justify-end gap-3 border-t border-slate-800">
              <button
                onClick={() => setShowPaymentModal(false)}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
              >
                Vazgeç (Esc)
              </button>

              <button
                disabled={isCompletingSale || awaitingPrices}
                onClick={() => handleFinalizeSale()}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/30 flex items-center gap-2"
              >
                {(isCompletingSale || awaitingPrices) && <RefreshCw className="w-4 h-4 animate-spin" />}
                Onayla ve Satışı Tamamla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEARCH PRODUCT MODAL (F2) */}
      {showSearchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-4 flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <Search className="w-5 h-5 text-sky-400" /> HIZLI ÜRÜN ARAMA
              </h3>
              <button onClick={() => setShowSearchModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-6 h-6" />
              </button>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleProductSearch(e.target.value)}
              placeholder="Ürün adı, SKU veya beden girin..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm font-bold text-white focus:border-sky-500 focus:outline-none"
              autoFocus
            />

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
              {isSearching ? (
                <div className="p-8 text-center text-slate-500 font-bold">Aranıyor...</div>
              ) : searchResults.length === 0 ? (
                <div className="p-8 text-center text-slate-500 font-semibold">Arama yapmak için yazın...</div>
              ) : (
                searchResults.map((item) => (
                  <div
                    key={item.variantId}
                    onClick={() => addSearchedProductToCart(item)}
                    className="p-3 hover:bg-slate-800 flex items-center justify-between transition-colors cursor-pointer rounded-xl"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{item.productName}</div>
                      <div className="text-xs text-slate-400">
                        {item.variantSku} • Beden: {item.size} / Renk: {item.color}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-emerald-400">{item.unitPrice.toFixed(2)} ₺</div>
                      <div className="text-[11px] text-slate-500 font-semibold">
                        Stok: {item.activeLocationStock} Adet
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: HELD SALES MODAL (F9) */}
      {showHeldSalesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-400" /> BEKLEYEN SATIŞLAR
              </h3>
              <button onClick={() => setShowHeldSalesModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-2">
              {heldSales.length === 0 ? (
                <div className="p-8 text-center text-slate-500 font-semibold">Bekleyen satış bulunmamaktadır.</div>
              ) : (
                heldSales.map((sale) => (
                  <div
                    key={sale.id}
                    className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-white text-sm">{sale.saleNumber}</div>
                      <div className="text-xs text-slate-400">
                        {sale.items.length} Kalem Ürün • {new Date(sale.createdAt).toLocaleTimeString('tr-TR')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-emerald-400 text-sm">{Number(sale.finalAmount).toFixed(2)} ₺</span>
                      <button
                        onClick={() => resumeHeldSale(sale)}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1"
                      >
                        <PlayCircle className="w-4 h-4" /> Çağır
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: SESSION OPEN / CLOSE MODAL */}
      {showSessionModal && (
        <div
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setShowSessionModal(false);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (activeSession) handleCloseSession();
              else handleOpenSession();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-sky-400" /> {activeSession ? 'KASA OTURUMUNU KAPAT VE MUTABAKAT YAP' : 'KASA OTURUMUNU AÇ'}
              </h3>
              <button onClick={() => setShowSessionModal(false)} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                <X className="w-6 h-6" />
              </button>
            </div>

            {!activeSession ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor="opening-cash" className="text-xs font-bold text-slate-400 uppercase">Açılış Nakit Parası (₺)</label>
                  <input
                    id="opening-cash"
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    aria-invalid={openingCashUnreadable}
                    value={openingCashInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value.replace(',', '.');
                      if (/^[0-9.]*$/.test(val)) setOpeningCashInput(val);
                    }}
                    placeholder="Açılış kasa parası (örn: 500)..."
                    className={`w-full mt-1 bg-slate-950 border-2 ${openingCashUnreadable ? 'border-rose-500' : 'border-emerald-500/60 focus:border-emerald-400'} rounded-xl px-4 py-3 text-2xl font-black text-emerald-400 focus:outline-none text-center shadow-inner tracking-wider`}
                  />
                  {openingCashUnreadable && (
                    <p role="alert" className="mt-1 text-sm font-bold text-amber-400">
                      Açılış nakdi anlaşılmadı. {MONEY_INPUT_HINT}
                    </p>
                  )}

                  {/* Quick Presets for Opening */}
                  <div className="grid grid-cols-5 gap-1.5 mt-2">
                    {['0', '250', '500', '1000', '2000'].map((amt) => (
                      <button
                        key={amt}
                        onClick={() => setOpeningCashInput(amt)}
                        className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg border border-slate-700 transition-all cursor-pointer"
                      >
                        {amt === '0' ? 'Sıfırla' : `${amt} ₺`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase">Not / Açıklama</label>
                  <input
                    type="text"
                    value={sessionNotesInput}
                    onChange={(e) => setSessionNotesInput(e.target.value)}
                    placeholder="Opsiyonel vardiya notu..."
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <button
                  onClick={handleOpenSession}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-emerald-600/30 cursor-pointer"
                >
                  Kasa Oturumunu Başlat
                </button>
              </div>
            ) : (
              (() => {
                const liveExpectedCash = Number(activeSession.expectedCash ?? activeSession.openingCash ?? 0);
                const countUnreadable = unreadableAmount(closingCashInput);
                const liveCountedCash = parseMoneyInput(closingCashInput) ?? 0;
                const liveDiff = Math.round((liveCountedCash - liveExpectedCash) * 100) / 100;
                const absLiveDiff = Math.abs(liveDiff);
                // The store's threshold as the close itself reads it; until the session answer brings it, no warning is drawn.
                const approvalThreshold = Number(activeSession.managerApprovalThreshold);
                // A count that is not an amount has no difference to approve; the close is refused until it is fixed.
                const requiresManagerOverride = !countUnreadable && absLiveDiff > approvalThreshold;

                // Dynamic closing presets around expectedCash
                const presets = [
                  { label: 'Tam Tutar', val: liveExpectedCash.toString() },
                  { label: Math.max(0, Math.floor(liveExpectedCash / 100) * 100 - 100).toString(), val: Math.max(0, Math.floor(liveExpectedCash / 100) * 100 - 100).toString() },
                  { label: (Math.floor(liveExpectedCash / 100) * 100).toString(), val: (Math.floor(liveExpectedCash / 100) * 100).toString() },
                  { label: (Math.ceil(liveExpectedCash / 100) * 100 + 100).toString(), val: (Math.ceil(liveExpectedCash / 100) * 100 + 100).toString() },
                ];

                return (
                  <div className="space-y-4">
                    {/* LIVE DIFFERENCE DISPLAY & STATUS BADGE */}
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400">Açılış Nakit:</span>
                        <span className="font-bold text-slate-200">{formatCurrency(Number(activeSession.openingCash || 0))}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400">Beklenen Nakit:</span>
                        <span className="font-extrabold text-indigo-400">{formatCurrency(liveExpectedCash)}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400">Sayılan Nakit:</span>
                        <span className="font-extrabold text-amber-300">{countUnreadable ? '—' : formatCurrency(liveCountedCash)}</span>
                      </div>

                      <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                        <span className="text-xs font-bold text-slate-300">Canlı Kasa Farkı:</span>
                        <div className="flex items-center gap-2">
                          {countUnreadable ? (
                            <span className="text-base font-black text-slate-400">—</span>
                          ) : (
                            <>
                              <span className={`text-base font-black ${liveDiff === 0 ? 'text-emerald-400' : liveDiff > 0 ? 'text-amber-400' : 'text-rose-400'}`}>
                                {liveDiff > 0 ? `+${formatCurrency(liveDiff)}` : formatCurrency(liveDiff)}
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                liveDiff === 0
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : liveDiff > 0
                                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}>
                                {liveDiff === 0 ? 'DENK KASA' : liveDiff > 0 ? 'FAZLA' : 'EKSİK'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* SAYIN KASA NAKİT INPUT */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label htmlFor="closing-cash-count" className="text-xs font-bold text-amber-400 uppercase">Sayın Kasa Nakit Tutarı (₺)</label>
                        <span className="text-[10px] text-slate-400">Klavyeden veya Butonlarla Yazabilirsiniz</span>
                      </div>

                      <input
                        id="closing-cash-count"
                        type="text"
                        inputMode="decimal"
                        autoFocus
                        aria-invalid={countUnreadable}
                        value={closingCashInput}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const val = e.target.value.replace(',', '.');
                          if (/^[0-9.]*$/.test(val)) setClosingCashInput(val);
                        }}
                        placeholder="Kasada fiziki sayılan tutarı yazın..."
                        className={`w-full bg-slate-950 border-2 ${countUnreadable ? 'border-rose-500' : 'border-amber-500/80 focus:border-amber-400'} rounded-xl px-4 py-3 text-2xl font-black text-amber-300 focus:outline-none text-center shadow-inner tracking-wider`}
                      />
                      {countUnreadable && (
                        <p role="alert" className="mt-1 text-sm font-bold text-amber-400">
                          Sayılan nakit anlaşılmadı. {MONEY_INPUT_HINT}
                        </p>
                      )}

                      {/* DYNAMIC QUICK PRESET CHIPS */}
                      <div className="grid grid-cols-6 gap-1 mt-2">
                        {presets.map((p, idx) => (
                          <button
                            key={idx}
                            onClick={() => setClosingCashInput(p.val)}
                            className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold rounded-lg border border-slate-700 transition-all cursor-pointer truncate px-1"
                          >
                            {p.label}
                          </button>
                        ))}
                        <button
                          onClick={() => setClosingCashInput((prev) => addToCount(prev, 500))}
                          className="py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[10px] font-bold rounded-lg border border-slate-700 transition-all cursor-pointer"
                        >
                          +500 ₺
                        </button>
                        <button
                          onClick={() => setClosingCashInput((prev) => addToCount(prev, 1000))}
                          className="py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-400 text-[10px] font-bold rounded-lg border border-slate-700 transition-all cursor-pointer"
                        >
                          +1.000 ₺
                        </button>
                      </div>

                      {/* TOUCH NUMPAD GRID */}
                      <div className="grid grid-cols-4 gap-1.5 mt-3 bg-slate-950 p-2.5 rounded-2xl border border-slate-800">
                        {['7', '8', '9', '+500'].map((btn) => (
                          <button
                            key={btn}
                            onClick={() => {
                              if (btn === '+500') setClosingCashInput((prev) => addToCount(prev, 500));
                              else setClosingCashInput((prev) => sanitizeTypingInput(prev, btn));
                            }}
                            className="py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl border border-slate-800 active:scale-95 transition-all cursor-pointer"
                          >
                            {btn === '+500' ? '+500 ₺' : btn}
                          </button>
                        ))}

                        {['4', '5', '6', '+1000'].map((btn) => (
                          <button
                            key={btn}
                            onClick={() => {
                              if (btn === '+1000') setClosingCashInput((prev) => addToCount(prev, 1000));
                              else setClosingCashInput((prev) => sanitizeTypingInput(prev, btn));
                            }}
                            className="py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl border border-slate-800 active:scale-95 transition-all cursor-pointer"
                          >
                            {btn === '+1000' ? '+1000 ₺' : btn}
                          </button>
                        ))}

                        {['1', '2', '3', '00'].map((btn) => (
                          <button
                            key={btn}
                            onClick={() => setClosingCashInput((prev) => sanitizeTypingInput(prev, btn))}
                            className="py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl border border-slate-800 active:scale-95 transition-all cursor-pointer"
                          >
                            {btn}
                          </button>
                        ))}

                        {['.', '0', '⌫', 'C'].map((btn) => (
                          <button
                            key={btn}
                            onClick={() => setClosingCashInput((prev) => sanitizeTypingInput(prev, btn))}
                            className={`py-2 text-sm font-extrabold rounded-xl border active:scale-95 transition-all cursor-pointer ${
                              btn === 'C'
                                ? 'bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 border-rose-800/60'
                                : btn === '⌫'
                                ? 'bg-amber-900/40 hover:bg-amber-800/60 text-amber-300 border-amber-800/60'
                                : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-800'
                            }`}
                          >
                            {btn}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* MANAGER OVERRIDE THRESHOLD WARNING & INPUTS */}
                    {requiresManagerOverride && (
                      <div className="bg-rose-950/60 border border-rose-800 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center gap-2 text-rose-300 text-xs font-bold">
                          <AlertTriangle className="w-5 h-5 text-rose-400 animate-bounce" />
                          <span>Kasa Farkı ({formatCurrency(absLiveDiff)}) {formatCurrency(approvalThreshold)} Eşiğini Aştı — YÖNETİCİ ONAYI GEREKLİDİR</span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Yönetici E-Posta</label>
                            <input
                              type="email"
                              value={managerEmailInput}
                              onChange={(e) => setManagerEmailInput(e.target.value)}
                              className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-xs"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Yönetici Şifresi</label>
                            <input
                              type="password"
                              value={managerPasswordInput}
                              onChange={(e) => setManagerPasswordInput(e.target.value)}
                              placeholder="Yönetici hesabının şifresi..."
                              className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-xs"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold text-rose-400 uppercase">Onay Açıklaması / Sebep (Zorunlu)</label>
                            <input
                              type="text"
                              value={managerReasonInput}
                              onChange={(e) => setManagerReasonInput(e.target.value)}
                              placeholder="Kasa farkının sebebi ve onay açıklaması..."
                              className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={handleCloseSession}
                      className="w-full py-3.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-rose-600/30 cursor-pointer transition-all"
                    >
                      Oturumu Kapat ve Mutabakat Yap
                    </button>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {showCustomerModal && (
        <CustomerPickerModal
          onClose={() => setShowCustomerModal(false)}
          onSelect={(customer) => {
            setSelectedCustomer(customer);
            setShowCustomerModal(false);
          }}
        />
      )}

      {showCashMovementModal && activeSession && (
        <CashMovementModal
          sessionId={activeSession.id}
          onClose={() => setShowCashMovementModal(false)}
          onSaved={(message) => showToast(message, 'success')}
        />
      )}

      {approvalPercent !== null && (
        <ManagerPinModal
          discountPercent={approvalPercent}
          onClose={() => setApprovalPercent(null)}
          onApproved={(approvalId) => {
            setApprovalPercent(null);
            handleFinalizeSale(approvalId);
          }}
        />
      )}

      {/* MODAL 5: RECEIPT PREVIEW / PRINT MODAL */}
      <ReceiptPreviewModal
        isOpen={showReceiptModal}
        saleData={completedSaleData}
        onClose={() => setShowReceiptModal(false)}
        onPrint={handlePrintReceipt}
      />

      {/* MODAL 5.1: SESSION CLOSURE & RECONCILIATION SUMMARY MODAL */}
      <SessionClosureModal
        isOpen={showClosureModal}
        closureData={closureData}
        onClose={() => setShowClosureModal(false)}
      />

      {showFiscalDialog && fiscalSale && (
        <FiscalSaleDialog
          state={fiscalSale}
          onChange={(next) => {
            setFiscalSale(next);
            if (next.saleStatus === 'COMPLETED' && dialogOwnsCart.current) {
              clearCart();
              setSelectedCustomer(null);
            }
          }}
          onClose={() => {
            // Set aside, the sale is already recorded: its items must not be rung up a second time.
            if (fiscalSale.saleStatus === 'AWAITING_FISCAL' && dialogOwnsCart.current) {
              clearCart();
              setSelectedCustomer(null);
            }
            // Reopened from the banner, it no longer speaks for whatever is in the cart by then.
            dialogOwnsCart.current = false;
            setShowFiscalDialog(false);
          }}
        />
      )}

      {returnOutcome && (
        <div role="dialog" aria-label="Yazar kasa iadesi" className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3 text-sm">
            <h2 className="text-lg font-black">İade alındı ({returnOutcome.returnNumber})</h2>
            {returnOutcome.buyerInvoiceNo ? (
              <p>Alıcının {returnOutcome.buyerInvoiceNo} numaralı iade faturası kaydedildi; gider pusulası düzenlenmez.</p>
            ) : (
              <p>Yazar kasada iade fişi kesilmez. Gider pusulasını yazdırın, {returnOutcome.saleDocument} ekleyin ve imzalatın.</p>
            )}
            {returnOutcome.refund && <p className="text-amber-300">{returnOutcome.refund}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={() => setReturnOutcome(null)} className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800">
                Kapat
              </button>
              {!returnOutcome.buyerInvoiceNo && (
                <a
                  href={`/api/v1/fiscal/returns/${returnOutcome.returnId}/voucher`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-600"
                >
                  Gider pusulasını aç
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: RETURN MODAL */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-4 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-sky-400" /> SATIŞ İADE MODÜLÜ
              </h3>
              <button onClick={() => setShowReturnModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={returnSaleNumber}
                onChange={(e) => setReturnSaleNumber(e.target.value)}
                placeholder="Satış Numarası Girin (örn: SAL-20260817-000001)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-sky-500 focus:outline-none font-bold"
              />
              <button
                onClick={handleSearchSaleToReturn}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl"
              >
                Satış Bul
              </button>
            </div>

            {foundSaleToReturn && (
              <div className="flex-1 overflow-y-auto space-y-3 pt-2">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 flex justify-between">
                  <span>Satış: <strong className="text-white">{foundSaleToReturn.saleNumber}</strong></span>
                  <span>Tarih: <strong className="text-white">{new Date(foundSaleToReturn.createdAt).toLocaleDateString('tr-TR')}</strong></span>
                  <span>Tutar: <strong className="text-emerald-400">{Number(foundSaleToReturn.finalAmount).toFixed(2)} ₺</strong></span>
                </div>

                <div className="space-y-2">
                  {foundSaleToReturn.items.map((item: any) => (
                    <div key={item.id} className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-white">{item.productNameSnapshot}</div>
                        <div className="text-slate-400">Satılan: {item.quantity} Adet • Birim: {Number(item.unitPrice).toFixed(2)} ₺</div>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1 text-slate-400 font-bold">
                          <input
                            type="checkbox"
                            checked={returnItemsSelection[item.id]?.isDamaged || false}
                            onChange={(e) =>
                              setReturnItemsSelection((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], isDamaged: e.target.checked },
                              }))
                            }
                            className="rounded bg-slate-800"
                          />
                          Hasarlı (Karantinaya)
                        </label>

                        <div className="flex items-center gap-1">
                          <span className="text-slate-400 font-bold">İade Adedi:</span>
                          <input
                            type="number"
                            min="0"
                            max={item.quantity}
                            value={returnItemsSelection[item.id]?.qty || 0}
                            onChange={(e) =>
                              setReturnItemsSelection((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], qty: parseInt(e.target.value, 10) || 0 },
                              }))
                            }
                            className="w-16 bg-slate-900 border border-slate-700 text-center text-white font-bold rounded-lg py-1"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <ReturnRefundSummary
                  refund={returnRefund?.refund ?? null}
                  error={returnRefund?.error ?? ''}
                  loading={returnRefund?.loading ?? false}
                />

                {foundSaleToReturn.buyerIssuesReturnInvoice && (
                  <label className="block text-xs text-slate-300 font-bold space-y-1">
                    <span>Alıcının iade faturası numarası (VKN’li işletme; gider pusulası düzenlenmez)</span>
                    <input
                      value={buyerInvoiceNo}
                      onChange={(e) => setBuyerInvoiceNo(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                    />
                  </label>
                )}

                <button
                  disabled={isProcessingReturn}
                  onClick={handleSubmitReturn}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-rose-600/30 flex items-center justify-center gap-2"
                >
                  {isProcessingReturn && <RefreshCw className="w-4 h-4 animate-spin" />}
                  İadeyi Tamamla ve Stok Artır
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import type { LocaleContractDto, WidgetLocale } from '../common/contracts';

const LOCALE_REGISTRY: Record<WidgetLocale, LocaleContractDto> = {
  en: {
    locale: 'en',
    bcp47: 'en-US',
    direction: 'ltr',
    fallback: 'en',
    messages: {
      estimateTitle: 'Estimated quote',
      totalLabel: 'Total',
      subtotalLabel: 'Subtotal',
      requiredError: 'This field is required.',
      stalePriceWarning: 'Pricing has been updated. Please review the latest estimate.',
      receiptConfirmed: 'Your quotation request has been received.',
      whatsappCta: 'Send inquiry on WhatsApp',
      addonRecommendedLabel: 'Recommended add-on',
      addonDeclinedLabel: 'Declined',
    },
  },
  ur: {
    locale: 'ur',
    bcp47: 'ur-PK',
    direction: 'rtl',
    fallback: 'en',
    messages: {
      estimateTitle: 'متوقع تخمینہ',
      totalLabel: 'کل رقم',
      subtotalLabel: 'ذیلی کل',
      requiredError: 'یہ خانہ پُر کرنا ضروری ہے۔',
      stalePriceWarning: 'قیمتوں میں تبدیلی کی گئی ہے۔ براہ کرم نیا تخمینہ دیکھیں۔',
      receiptConfirmed: 'آپ کی کوٹیشن کی درخواست موصول ہو گئی ہے۔',
      whatsappCta: 'واٹس ایپ پر رابطہ کریں',
      addonRecommendedLabel: 'تجویز کردہ اضافہ',
      addonDeclinedLabel: 'مسترد کر دیا گیا',
    },
  },
  ar: {
    locale: 'ar',
    bcp47: 'ar-SA',
    direction: 'rtl',
    fallback: 'en',
    messages: {
      estimateTitle: 'التقدير المتوقع',
      totalLabel: 'الإجمالي',
      subtotalLabel: 'المجموع الفرعي',
      requiredError: 'هذا الحقل مطلوب.',
      stalePriceWarning: 'تم تحديث الأسعار. يرجى مراجعة أحدث تقدير.',
      receiptConfirmed: 'تم استلام طلب عرض السعر الخاص بك.',
      whatsappCta: 'إرسال عبر واتساب',
      addonRecommendedLabel: 'إضافة مقترحة',
      addonDeclinedLabel: 'مرفوض',
    },
  },
  es: {
    locale: 'es',
    bcp47: 'es-ES',
    direction: 'ltr',
    fallback: 'en',
    messages: {
      estimateTitle: 'Presupuesto estimado',
      totalLabel: 'Total',
      subtotalLabel: 'Subtotal',
      requiredError: 'Este campo es obligatorio.',
      stalePriceWarning: 'Los precios se han actualizado. Revisa el cálculo más reciente.',
      receiptConfirmed: 'Tu solicitud de presupuesto ha sido recibida.',
      whatsappCta: 'Enviar consulta por WhatsApp',
      addonRecommendedLabel: 'Complemento recomendado',
      addonDeclinedLabel: 'Rechazado',
    },
  },
  nl: {
    locale: 'nl',
    bcp47: 'nl-NL',
    direction: 'ltr',
    fallback: 'en',
    messages: {
      estimateTitle: 'Geschatte offerte',
      totalLabel: 'Totaal',
      subtotalLabel: 'Subtotaal',
      requiredError: 'Dit veld is verplicht.',
      stalePriceWarning: 'De prijzen zijn bijgewerkt. Bekijk de nieuwste schatting.',
      receiptConfirmed: 'Uw offerteaanvraag is ontvangen.',
      whatsappCta: 'Verstuur via WhatsApp',
      addonRecommendedLabel: 'Aanbevolen uitbreiding',
      addonDeclinedLabel: 'Afgewezen',
    },
  },
};

export function getLocaleContract(locale?: string | null): LocaleContractDto {
  if (locale && Object.prototype.hasOwnProperty.call(LOCALE_REGISTRY, locale)) {
    return LOCALE_REGISTRY[locale as WidgetLocale];
  }
  return LOCALE_REGISTRY.en;
}

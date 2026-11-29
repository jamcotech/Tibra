import type {
  AttributionSourceGroup,
  AttributionSourceSubgroup,
  TouchPoint,
  MarketingAttribution
} from '../types/ecommerce';

const STORAGE_KEYS = {
  FIRST_TOUCH: 'tibra_attr_first_touch',
  LAST_NON_DIRECT: 'tibra_attr_last_nondirect',
  SESSION_TOUCH: 'tibra_attr_session_touch',
  INITIAL_LANDING: 'tibra_attr_initial_landing',
} as const;

export interface AttributionInputParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  gclid?: string;
  referrer?: string;
  landingPage?: string;
}

export interface ClassifiedAttribution {
  sourceGroup: AttributionSourceGroup;
  sourceSubgroup: AttributionSourceSubgroup;
  isPaid: boolean;
  captureMethod: 'utm_parameters' | 'click_id' | 'referrer' | 'direct' | 'unattributed';
  confidence: 'high' | 'medium' | 'low';
}

/**
 * Classifies traffic source, medium, campaign and click IDs into standard marketing groups.
 */
export function classifyTrafficSource(params: AttributionInputParams): ClassifiedAttribution {
  const utmSource = (params.utm_source || '').toLowerCase().trim();
  const utmMedium = (params.utm_medium || '').toLowerCase().trim();
  const utmCampaign = (params.utm_campaign || '').toLowerCase().trim();
  const utmContent = (params.utm_content || '').toLowerCase().trim();
  const rawReferrer = (params.referrer || '').toLowerCase().trim();
  const hasFbclid = Boolean(params.fbclid && params.fbclid.trim());
  const hasGclid = Boolean(params.gclid && params.gclid.trim());

  // Helper to extract clean domain from referrer URL
  let referrerDomain = '';
  if (rawReferrer && (rawReferrer.startsWith('http://') || rawReferrer.startsWith('https://'))) {
    try {
      const url = new URL(rawReferrer);
      if (url.hostname.includes('.') || url.hostname === 'localhost') {
        referrerDomain = url.hostname.replace(/^www\./, '');
      }
    } catch {
      referrerDomain = '';
    }
  }

  const isInternalReferrer =
    referrerDomain === 'tibranaturals.com' ||
    referrerDomain.endsWith('.tibranaturals.com') ||
    referrerDomain === 'localhost' ||
    referrerDomain === '127.0.0.1';

  // 1. Google Ads (Click ID gclid or paid search parameters)
  if (hasGclid) {
    return {
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Ads',
      isPaid: true,
      captureMethod: 'click_id',
      confidence: 'high'
    };
  }

  // 2. Facebook / Meta Ads (Click ID fbclid)
  if (hasFbclid) {
    return {
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Ads',
      isPaid: true,
      captureMethod: 'click_id',
      confidence: 'high'
    };
  }

  const paidMediums = ['cpc', 'ppc', 'paid', 'paidsocial', 'paidsearch', 'ad', 'ads', 'cpm', 'cpv', 'meta_ads'];
  const isPaidMedium = paidMediums.includes(utmMedium) || utmMedium.includes('paid') || utmCampaign.includes('paid');

  // 3. Instagram
  const isInstagramSource =
    utmSource === 'instagram' ||
    utmSource === 'ig' ||
    referrerDomain.includes('instagram.com');

  if (isInstagramSource) {
    if (isPaidMedium || utmMedium === 'cpc' || utmMedium === 'ads') {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    if (utmContent.includes('story') || utmContent.includes('stories') || utmMedium.includes('story') || utmCampaign.includes('story')) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Stories',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    if (utmContent.includes('reel') || utmContent.includes('reels') || utmMedium.includes('reel') || utmCampaign.includes('reel')) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Reels',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    if (
      utmMedium.includes('bio') ||
      utmContent.includes('bio') ||
      utmCampaign.includes('bio') ||
      utmMedium.includes('profile')
    ) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Bio',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Instagram',
      sourceSubgroup: 'Instagram Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 4. Facebook
  const isFacebookSource =
    utmSource === 'facebook' ||
    utmSource === 'fb' ||
    utmSource === 'meta' ||
    referrerDomain.includes('facebook.com');

  if (isFacebookSource) {
    if (isPaidMedium) {
      return {
        sourceGroup: 'Facebook',
        sourceSubgroup: 'Facebook Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 5. Google
  const isGoogleSource =
    utmSource === 'google' ||
    utmSource === 'adwords' ||
    referrerDomain.includes('google.');

  if (isGoogleSource) {
    if (isPaidMedium || utmMedium === 'cpc' || utmMedium === 'ppc' || utmMedium === 'paidsearch') {
      return {
        sourceGroup: 'Google',
        sourceSubgroup: 'Google Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 6. WhatsApp
  const isWhatsAppSource =
    utmSource === 'whatsapp' ||
    utmSource === 'wa' ||
    referrerDomain.includes('whatsapp.com') ||
    referrerDomain.includes('wa.me');

  if (isWhatsAppSource) {
    return {
      sourceGroup: 'WhatsApp',
      sourceSubgroup: 'WhatsApp',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: 'high'
    };
  }

  // 7. Generic UTM source provided
  if (utmSource) {
    return {
      sourceGroup: 'Referral',
      sourceSubgroup: 'Other Referral',
      isPaid: isPaidMedium,
      captureMethod: 'utm_parameters',
      confidence: 'medium'
    };
  }

  // 8. Other external referral (blogs, news, directories)
  if (referrerDomain && !isInternalReferrer) {
    return {
      sourceGroup: 'Referral',
      sourceSubgroup: 'Other Referral',
      isPaid: false,
      captureMethod: 'referrer',
      confidence: 'medium'
    };
  }

  // 9. Pure Direct Traffic (empty or internal referrer, zero UTMs, zero click IDs)
  const isDirect =
    !utmSource &&
    !utmMedium &&
    !utmCampaign &&
    !hasFbclid &&
    !hasGclid &&
    (!rawReferrer || isInternalReferrer);

  if (isDirect) {
    return {
      sourceGroup: 'Direct',
      sourceSubgroup: 'Direct Traffic',
      isPaid: false,
      captureMethod: 'direct',
      confidence: 'high'
    };
  }

  // 10. Unknown / Unattributed
  return {
    sourceGroup: 'Unknown',
    sourceSubgroup: 'Unknown / Unattributed',
    isPaid: false,
    captureMethod: 'unattributed',
    confidence: 'low'
  };
}

class AttributionService {
  private initialized = false;

  /**
   * Initializes attribution tracking on page load.
   * Safe to call multiple times (e.g. on SPA route changes).
   */
  init(): void {
    if (typeof window === 'undefined') return;
    this.capture();
    this.initialized = true;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Captures the current visit's URL parameters, landing page, and referrer.
   * Updates first-touch and last-non-direct touchpoints according to attribution policy.
   */
  capture(): void {
    if (typeof window === 'undefined') return;

    try {
      const url = new URL(window.location.href);
      const searchParams = url.searchParams;

      const utm_source = searchParams.get('utm_source') || undefined;
      const utm_medium = searchParams.get('utm_medium') || undefined;
      const utm_campaign = searchParams.get('utm_campaign') || undefined;
      const utm_content = searchParams.get('utm_content') || undefined;
      const utm_term = searchParams.get('utm_term') || undefined;
      const fbclid = searchParams.get('fbclid') || undefined;
      const gclid = searchParams.get('gclid') || undefined;

      const currentPath = window.location.pathname + window.location.search;
      const referrer = document.referrer || '';

      const hasCampaignParams = Boolean(
        utm_source || utm_medium || utm_campaign || utm_content || utm_term || fbclid || gclid
      );

      // Check if referrer is external
      let isExternalReferrer = false;
      if (referrer) {
        try {
          const refUrl = new URL(referrer.startsWith('http') ? referrer : `https://${referrer}`);
          const refHost = refUrl.hostname.replace(/^www\./, '');
          isExternalReferrer =
            refHost !== 'tibranaturals.com' &&
            !refHost.endsWith('.tibranaturals.com') &&
            refHost !== 'localhost' &&
            refHost !== '127.0.0.1';
        } catch {
          isExternalReferrer = false;
        }
      }

      const isNonDirect = hasCampaignParams || isExternalReferrer;

      const classified = classifyTrafficSource({
        utm_source,
        utm_medium,
        utm_campaign,
        utm_content,
        utm_term,
        fbclid,
        gclid,
        referrer,
        landingPage: currentPath
      });

      const nowIso = new Date().toISOString();

      const touchPoint: TouchPoint = {
        source: utm_source || (isExternalReferrer ? this.extractDomain(referrer) : 'direct'),
        medium: utm_medium,
        campaign: utm_campaign,
        content: utm_content,
        term: utm_term,
        landingPage: currentPath,
        referrer: referrer || undefined,
        timestamp: nowIso
      };

      // 1. Record First Landing Page if not already recorded
      if (!localStorage.getItem(STORAGE_KEYS.INITIAL_LANDING)) {
        localStorage.setItem(STORAGE_KEYS.INITIAL_LANDING, currentPath);
      }

      // 2. First-Touch Attribution: saved only once on user's first recorded visit
      const existingFirstTouch = localStorage.getItem(STORAGE_KEYS.FIRST_TOUCH);
      if (!existingFirstTouch) {
        localStorage.setItem(STORAGE_KEYS.FIRST_TOUCH, JSON.stringify(touchPoint));
        this.setCookie('tibra_attr_ft', JSON.stringify(touchPoint), 365);
      }

      // 3. Last Non-Direct Attribution:
      // If this session has campaign parameters or an external referrer, update last non-direct touch.
      // If this is a direct visit, do NOT overwrite an existing non-direct touchpoint!
      if (isNonDirect) {
        localStorage.setItem(STORAGE_KEYS.LAST_NON_DIRECT, JSON.stringify(touchPoint));
        this.setCookie('tibra_attr_lnd', JSON.stringify(touchPoint), 30);
      }

      // 4. Session Touch: keep track of current session touch
      localStorage.setItem(STORAGE_KEYS.SESSION_TOUCH, JSON.stringify({
        ...touchPoint,
        fbclid,
        gclid,
        classified
      }));
    } catch (err) {
      console.warn('[AttributionService] Error capturing attribution:', err);
    }
  }

  /**
   * Retrieves the comprehensive MarketingAttribution object to attach to a new Order.
   */
  getOrderAttribution(): MarketingAttribution {
    const nowIso = new Date().toISOString();

    let firstTouch: TouchPoint | null = null;
    let lastNonDirect: TouchPoint | null = null;
    let sessionData: any = null;

    try {
      const ftRaw = localStorage.getItem(STORAGE_KEYS.FIRST_TOUCH) || this.getCookie('tibra_attr_ft');
      if (ftRaw) firstTouch = JSON.parse(ftRaw);

      const lndRaw = localStorage.getItem(STORAGE_KEYS.LAST_NON_DIRECT) || this.getCookie('tibra_attr_lnd');
      if (lndRaw) lastNonDirect = JSON.parse(lndRaw);

      const sessRaw = localStorage.getItem(STORAGE_KEYS.SESSION_TOUCH);
      if (sessRaw) sessionData = JSON.parse(sessRaw);
    } catch {
      // Storage parsing fallback
    }

    // Fallback touchpoint if storage is completely empty
    const defaultTouch: TouchPoint = {
      source: 'direct',
      landingPage: '/',
      timestamp: nowIso
    };

    const effectiveFirstTouch: TouchPoint = firstTouch || defaultTouch;

    // Last Non-Direct attribution model:
    // If the customer arrived via non-direct earlier, attribute to that last non-direct source.
    // Otherwise fallback to first-touch.
    const effectiveTouch: TouchPoint = lastNonDirect || effectiveFirstTouch;

    // Check for click IDs in session data or touchpoints
    const fbclid = sessionData?.fbclid || undefined;
    const gclid = sessionData?.gclid || undefined;

    // Classify using the effective touch
    const classified = classifyTrafficSource({
      utm_source: effectiveTouch.source !== 'direct' ? effectiveTouch.source : undefined,
      utm_medium: effectiveTouch.medium,
      utm_campaign: effectiveTouch.campaign,
      utm_content: effectiveTouch.content,
      utm_term: effectiveTouch.term,
      fbclid,
      gclid,
      referrer: effectiveTouch.referrer,
      landingPage: effectiveTouch.landingPage
    });

    return {
      firstTouch: effectiveFirstTouch,
      lastNonDirectTouch: effectiveTouch,
      sourceGroup: classified.sourceGroup,
      sourceSubgroup: classified.sourceSubgroup,
      isPaid: classified.isPaid,
      fbclid,
      gclid,
      campaignName: effectiveTouch.campaign,
      utmSource: effectiveTouch.source !== 'direct' ? effectiveTouch.source : undefined,
      utmMedium: effectiveTouch.medium,
      utmCampaign: effectiveTouch.campaign,
      utmContent: effectiveTouch.content,
      utmTerm: effectiveTouch.term,
      landingPage: effectiveTouch.landingPage || '/',
      referrer: effectiveTouch.referrer || '',
      captureMethod: classified.captureMethod,
      confidence: classified.confidence,
      capturedAt: nowIso
    };
  }

  /**
   * Helper to set cookie
   */
  private setCookie(name: string, value: string, days: number): void {
    if (typeof document === 'undefined') return;
    try {
      const expires = new Date(Date.now() + days * 864e5).toUTCString();
      document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
    } catch {
      // Ignore cookie errors in restricted contexts
    }
  }

  /**
   * Helper to read cookie
   */
  private getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    try {
      const match = document.cookie.match(new RegExp('(^|;\\s*)(' + encodeURIComponent(name) + ')=([^;]*)'));
      return match ? decodeURIComponent(match[3]) : null;
    } catch {
      return null;
    }
  }

  /**
   * Extracts hostname from a referrer string
   */
  private extractDomain(urlStr: string): string {
    try {
      const url = new URL(urlStr.startsWith('http') ? urlStr : `https://${urlStr}`);
      return url.hostname.replace(/^www\./, '');
    } catch {
      return urlStr.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] || urlStr;
    }
  }

  /**
   * Clears attribution storage (primarily for testing and QA reset)
   */
  clearAttributionForTesting(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.FIRST_TOUCH);
      localStorage.removeItem(STORAGE_KEYS.LAST_NON_DIRECT);
      localStorage.removeItem(STORAGE_KEYS.SESSION_TOUCH);
      localStorage.removeItem(STORAGE_KEYS.INITIAL_LANDING);
    }
    if (typeof document !== 'undefined') {
      document.cookie = 'tibra_attr_ft=; Max-Age=-99999999; path=/;';
      document.cookie = 'tibra_attr_lnd=; Max-Age=-99999999; path=/;';
    }
  }
}

export const attributionService = new AttributionService();

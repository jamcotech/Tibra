import React, { useState, useEffect } from 'react';
import { Cookie, Settings, Check, X } from 'lucide-react';
import { metaPixelService } from '../services/metaPixelService';

export interface ConsentPreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
}

const STORAGE_KEY = 'tibra_consent_state';

export const CookieConsentBanner: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  useEffect(() => {
    // Check if user has already set preferences
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: ConsentPreferences = JSON.parse(stored);
        setAnalyticsConsent(parsed.analytics);
        setMarketingConsent(parsed.marketing);
      } else {
        // Show banner cleanly without artificial delay
        const timer = setTimeout(() => setIsVisible(true), 100);
        return () => clearTimeout(timer);
      }
    } catch {
      setIsVisible(true);
    }

    // Listen for custom event to re-open preferences from footer
    const handleReopen = () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed: ConsentPreferences = JSON.parse(stored);
          setAnalyticsConsent(parsed.analytics);
          setMarketingConsent(parsed.marketing);
        }
      } catch {}
      setIsCustomizeOpen(true);
      setIsVisible(true);
    };

    window.addEventListener('tibra_open_cookie_preferences', handleReopen);
    return () => window.removeEventListener('tibra_open_cookie_preferences', handleReopen);
  }, []);

  useEffect(() => {
    // Dispatch visibility event to prevent collision with mobile FloatingBottomBar
    window.dispatchEvent(
      new CustomEvent('tibra_consent_banner_visibility', {
        detail: { isVisible },
      })
    );
  }, [isVisible]);

  const applyConsent = (analytics: boolean, marketing: boolean) => {
    const preferences: ConsentPreferences = {
      necessary: true,
      analytics,
      marketing,
      timestamp: new Date().toISOString(),
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // LocalStorage restricted fallback
    }

    // Update Google Consent Mode v2 via gtag
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('consent', 'update', {
        analytics_storage: analytics ? 'granted' : 'denied',
        ad_storage: marketing ? 'granted' : 'denied',
        ad_user_data: marketing ? 'granted' : 'denied',
        ad_personalization: marketing ? 'granted' : 'denied',
      });
    }

    // Push consent state event to GTM dataLayer
    if (typeof window !== 'undefined') {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: 'consent_update',
        consent_analytics: analytics,
        consent_marketing: marketing,
      });
    }

    // Update Meta Pixel consent state
    if (marketing) {
      metaPixelService.grantConsent();
    } else {
      metaPixelService.revokeConsent();
    }

    setAnalyticsConsent(analytics);
    setMarketingConsent(marketing);
    setIsVisible(false);
    setIsCustomizeOpen(false);
  };

  const handleAcceptAll = () => applyConsent(true, true);
  const handleRejectAll = () => applyConsent(false, false);
  const handleSaveCustom = () => applyConsent(analyticsConsent, marketingConsent);

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 p-2 sm:p-5 pointer-events-none pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="max-w-2xl mx-auto bg-white/95 backdrop-blur-md rounded-2xl border border-cream-300 shadow-xl p-3 sm:p-5 pointer-events-auto text-[#252E15] transition-all duration-300">
        
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-cream-200">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#748C48]/15 text-[#748C48] flex items-center justify-center shrink-0">
              <Cookie className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif font-bold text-sm sm:text-base text-[#252E15] truncate">
                Cookie &amp; Privacy Preferences
              </h3>
            </div>
          </div>

          <button
            onClick={() => setIsVisible(false)}
            className="text-stone-500 hover:text-stone-800 p-1 rounded-full transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss cookie banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {!isCustomizeOpen ? (
          <div className="py-2.5 sm:py-3 text-[11px] sm:text-xs leading-relaxed text-[#252E15]/85">
            <p>
              We use essential cookies for cart &amp; secure checkout, plus optional analytics to improve our site.{' '}
              <a href="/privacy-policy/" className="text-[#506326] underline font-semibold hover:text-[#3A4A1B]">
                Privacy Policy
              </a>
            </p>
          </div>
        ) : (
          <div className="py-4 space-y-3.5 text-xs">
            {/* Essential Category */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF8F5] border border-cream-200">
              <div className="pr-4">
                <span className="font-bold block text-sm text-[#252E15]">Strictly Necessary</span>
                <span className="text-[11px] text-[#252E15]/70">
                  Required for site navigation, security, and cart checkout. Cannot be disabled.
                </span>
              </div>
              <span className="text-[11px] font-mono font-bold text-[#748C48] bg-white px-2.5 py-1 rounded-lg border border-cream-300">
                Always Active
              </span>
            </div>

            {/* Analytics Category */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF8F5] border border-cream-200">
              <div className="pr-4">
                <span className="font-bold block text-sm text-[#252E15]">Analytics &amp; Performance</span>
                <span className="text-[11px] text-[#252E15]/70">
                  Helps us understand reader journeys and optimize store performance via anonymized metrics.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={analyticsConsent}
                  onChange={(e) => setAnalyticsConsent(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#748C48]"></div>
              </label>
            </div>

            {/* Marketing Category */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF8F5] border border-cream-200">
              <div className="pr-4">
                <span className="font-bold block text-sm text-[#252E15]">Marketing &amp; Personalization</span>
                <span className="text-[11px] text-[#252E15]/70">
                  Enables marketing attribution and campaign measurement (e.g. Meta Pixel) without transmitting sensitive health information.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#748C48]"></div>
              </label>
            </div>
          </div>
        )}

        {/* Buttons / Actions */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          {!isCustomizeOpen ? (
            <>
              <button
                type="button"
                onClick={() => setIsCustomizeOpen(true)}
                className="w-full sm:w-auto text-xs font-semibold text-[#252E15]/75 hover:text-[#252E15] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl hover:bg-cream-100 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Customize Choices</span>
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-full text-xs font-bold border border-cream-300 text-[#252E15]/80 hover:bg-cream-100 transition-colors cursor-pointer"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="flex-1 sm:flex-none px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider bg-[#748C48] hover:bg-[#5F7339] text-white shadow-md transition-all cursor-pointer"
                >
                  Accept All
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsCustomizeOpen(false)}
                className="w-full sm:w-auto text-xs font-semibold text-[#252E15]/75 hover:text-[#252E15] py-2 px-3 rounded-xl hover:bg-cream-100 transition-colors cursor-pointer"
              >
                &larr; Back
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-full text-xs font-bold border border-cream-300 text-[#252E15]/80 hover:bg-cream-100 transition-colors cursor-pointer"
                >
                  Reject All Optional
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="flex-1 sm:flex-none px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider bg-[#748C48] hover:bg-[#5F7339] text-white shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Choices</span>
                </button>
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
};

export default CookieConsentBanner;

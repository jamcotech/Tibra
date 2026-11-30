import React, { useState, useEffect, useRef } from 'react';
import {
  Star,
  ShieldCheck,
  Sparkles,
  Edit3,
  Calendar
} from 'lucide-react';
import type { CustomerReview, ReviewStats } from '../types/ecommerce';
import { reviewService } from '../services/reviewService';

interface CustomerReviewsSectionProps {
  onOpenWriteReviewModal: () => void;
}

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({
  onOpenWriteReviewModal
}) => {
  const [reviews, setReviews] = useState<CustomerReview[]>(() => reviewService.getCachedReviews());
  const [stats, setStats] = useState<ReviewStats>(() => reviewService.getCachedStats());
  const [isPaused, setIsPaused] = useState(false);

  const marqueeRef = useRef<HTMLDivElement>(null);

  const loadApprovedReviews = async () => {
    try {
      const res = await reviewService.fetchPublicReviews();
      if (res.success) {
        setReviews(res.reviews);
        setStats(res.stats);
      }
    } catch (err) {
      console.warn('Could not load reviews:', err);
    }
  };

  useEffect(() => {
    loadApprovedReviews();

    const handleUpdate = () => loadApprovedReviews();
    window.addEventListener('tibra_reviews_updated', handleUpdate);
    window.addEventListener('tibra_admin_reviews_updated', handleUpdate);

    return () => {
      window.removeEventListener('tibra_reviews_updated', handleUpdate);
      window.removeEventListener('tibra_admin_reviews_updated', handleUpdate);
    };
  }, []);

  // Inject Schema.org AggregateRating & Review structured data for Google rich snippets
  useEffect(() => {
    if (!reviews || reviews.length === 0 || stats.approvedCount === 0) return;

    const schemaId = 'tibra-reviews-schema';
    let script = document.getElementById(schemaId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = schemaId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const structuredData = {
      '@context': 'https://schema.org/',
      '@type': 'Product',
      name: 'TIBRA NATURALS Pain Relief Oil',
      image: 'https://www.tibranaturals.com/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp',
      description: '100% natural botanical pain relief massage oil for joint comfort and mobility.',
      brand: {
        '@type': 'Brand',
        name: 'TIBRA NATURALS'
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'PKR',
        price: '1500',
        availability: 'https://schema.org/InStock',
        url: 'https://www.tibranaturals.com/'
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: stats.averageRating.toFixed(1),
        reviewCount: stats.approvedCount.toString(),
        bestRating: '5',
        worstRating: '1'
      },
      review: reviews.slice(0, 10).map((rev) => ({
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: rev.customerName
        },
        datePublished: rev.createdAt ? rev.createdAt.split('T')[0] : new Date().toISOString().split('T')[0],
        reviewBody: rev.reviewDescription,
        name: rev.reviewTitle || 'Customer Review',
        reviewRating: {
          '@type': 'Rating',
          bestRating: '5',
          ratingValue: rev.rating.toString(),
          worstRating: '1'
        }
      }))
    };

    script.textContent = JSON.stringify(structuredData, null, 2);

    return () => {
      const existing = document.getElementById(schemaId);
      if (existing) existing.remove();
    };
  }, [reviews, stats]);

  // Ensure safe fallbacks for reviews and stats to prevent any runtime rendering crashes
  const safeReviews = Array.isArray(reviews) ? reviews : [];
  const safeStats = stats && typeof stats.approvedCount === 'number'
    ? stats
    : {
        averageRating: 5,
        totalReviews: 0,
        approvedCount: 0,
        pendingCount: 0,
        rejectedCount: 0,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      };

  // For seamless infinite loop, duplicate reviews array if we have reviews
  const duplicatedReviews = safeReviews.length > 0
    ? [...safeReviews, ...safeReviews, ...safeReviews, ...safeReviews]
    : [];

  return (
    <section id="reviews" className="py-20 sm:py-28 bg-[#FAF8F5] relative overflow-hidden border-t border-cream-200/80">
      {/* Background ambient accents */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-gold/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-[#748C48]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cream-100/90 border border-cream-300/80 text-[11px] font-mono uppercase tracking-widest text-[#506326] font-bold">
              <Sparkles className="w-3.5 h-3.5 text-[#748C48]" />
              <span>Real Customer Stories</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-botanical-950 font-serif leading-tight">
              Verified Feedback & Experiences
            </h2>

            <p className="text-sm sm:text-base text-botanical-700 leading-relaxed">
              Every drop is created with reverence for botanical authenticity. Read unedited reviews from customers across Pakistan who integrate TIBRA NATURALS into their daily mobility rituals.
            </p>
          </div>

          {/* Rating Summary Card & Write Review Action */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-white/90 backdrop-blur-md p-4 sm:p-5 rounded-3xl border border-cream-300 shadow-sm">
            <div className="flex items-center gap-3 pr-4 border-b sm:border-b-0 sm:border-r border-cream-200 pb-3 sm:pb-0 w-full sm:w-auto">
              <div className="text-3xl sm:text-4xl font-bold text-botanical-950 font-serif font-mono">
                {safeStats.approvedCount > 0 ? (Number(safeStats.averageRating) || 5).toFixed(1) : '5.0'}
              </div>
              <div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(st => (
                    <Star
                      key={st}
                      className={`w-4 h-4 ${
                        st <= Math.round(safeStats.approvedCount > 0 ? (Number(safeStats.averageRating) || 5) : 5)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-stone-300'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-[11px] text-botanical-600 font-medium mt-0.5">
                  Based on <strong>{safeStats.approvedCount}</strong> verified review{safeStats.approvedCount !== 1 ? 's' : ''}
                </div>
              </div>
            </div>

            <button
              onClick={onOpenWriteReviewModal}
              className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#748C48]/25 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Write a Review</span>
            </button>
          </div>
        </div>

        {/* Empty State when no approved reviews yet */}
        {safeReviews.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white/70 backdrop-blur-sm rounded-3xl border border-dashed border-cream-300 max-w-2xl mx-auto space-y-4">
            <div className="w-16 h-16 rounded-full bg-cream-100 text-[#748C48] flex items-center justify-center mx-auto">
              <Star className="w-8 h-8 fill-amber-400/40 text-[#748C48]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-bold text-botanical-950 font-serif">
                Zero Fabricated Reviews Policy
              </h3>
              <p className="text-xs sm:text-sm text-botanical-600 max-w-md mx-auto leading-relaxed">
                TIBRA NATURALS never uses fake, bot-generated, or bought reviews. Every review published here is written by genuine customers in Pakistan.
              </p>
            </div>
            <button
              onClick={onOpenWriteReviewModal}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition shadow-sm cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Share the First Review</span>
            </button>
          </div>
        ) : (
          /* Marquee Container with continuous Left-to-Right motion */
          <div className="relative">
            {/* Fade Gradients for visual smoothness on edges */}
            <div className="absolute top-0 bottom-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-[#FAF8F5] to-transparent z-10 pointer-events-none" />
            <div className="absolute top-0 bottom-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-[#FAF8F5] to-transparent z-10 pointer-events-none" />

            {/* Marquee Track: Moving from LEFT TO RIGHT continuously */}
            <div
              ref={marqueeRef}
              className="overflow-hidden py-4 -mx-4 sm:-mx-6 lg:-mx-8"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onTouchStart={() => setIsPaused(true)}
              onTouchEnd={() => setIsPaused(false)}
            >
              <div
                className={`flex gap-4 sm:gap-6 w-max ${
                  isPaused ? 'marquee-paused' : 'marquee-ltr-continuous'
                }`}
              >
                {duplicatedReviews.map((rev, idx) => (
                  <div
                    key={`${rev.id}-${idx}`}
                    className="w-72 sm:w-84 md:w-96 bg-white p-5 sm:p-6 rounded-3xl border border-cream-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between shrink-0 select-none group"
                  >
                    <div className="space-y-3">
                      {/* Top: Stars & Verified Badge */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map(st => (
                            <Star
                              key={st}
                              className={`w-3.5 h-3.5 ${
                                st <= rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-stone-200'
                              }`}
                            />
                          ))}
                        </div>

                        {rev.isVerified && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            <span>Verified Buyer</span>
                          </div>
                        )}
                      </div>

                      {/* Review Title & Content */}
                      {rev.reviewTitle && rev.reviewTitle !== rev.reviewDescription && !rev.reviewDescription.startsWith(rev.reviewTitle) && (
                        <h4 className="text-sm sm:text-base font-bold text-botanical-950 font-serif leading-snug line-clamp-2">
                          "{rev.reviewTitle}"
                        </h4>
                      )}

                      {/* Review Description */}
                      <p className="text-xs sm:text-[13px] text-botanical-700 leading-relaxed line-clamp-4 italic">
                        "{rev.reviewDescription}"
                      </p>
                    </div>

                    {/* Bottom: Customer Name & Date */}
                    <div className="pt-4 border-t border-cream-100 flex items-center justify-between mt-4 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#748C48]/15 text-[#748C48] font-bold flex items-center justify-center text-xs">
                          {rev.customerName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-bold text-botanical-950 block">
                            {rev.customerName}
                          </span>
                          <span className="text-[10px] text-botanical-500 block">
                            {rev.productName || 'Pain Relief Oil (30 ML)'}
                          </span>
                        </div>
                      </div>

                      <div className="text-[10px] text-botanical-400 font-mono flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-stone-400" />
                        <span>
                          {rev.createdAt
                            ? new Date(rev.createdAt).toLocaleDateString('en-GB', {
                                month: 'short',
                                year: 'numeric'
                              })
                            : 'Verified'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Instruction tooltip */}
            <div className="text-center mt-4">
              <span className="text-[11px] text-botanical-500 font-medium">
                Tip: Hover over or tap any review to pause the slider.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Marquee Animation Styles */}
      <style>{`
        @keyframes marquee-ltr {
          0% {
            transform: translateX(-50%);
          }
          100% {
            transform: translateX(0%);
          }
        }

        .marquee-ltr-continuous {
          animation: marquee-ltr 45s linear infinite;
          will-change: transform;
        }

        .marquee-paused {
          animation: marquee-ltr 45s linear infinite;
          animation-play-state: paused !important;
        }

        @media (prefers-reduced-motion: reduce) {
          .marquee-ltr-continuous {
            animation: none !important;
            transform: none !important;
            overflow-x: auto !important;
          }
        }
      `}</style>
    </section>
  );
};

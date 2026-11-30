import React, { useState } from 'react';
import {
  X,
  Star,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  Send,
  Lock,
  Sparkles
} from 'lucide-react';
import { reviewService } from '../services/reviewService';

interface WriteReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProductId?: string;
  defaultProductName?: string;
}

export const WriteReviewModal: React.FC<WriteReviewModalProps> = ({
  isOpen,
  onClose,
  defaultProductId = 'tibra-natural-joint-oil-30ml',
  defaultProductName = 'TIBRA NATURALS Pain Relief Oil (30 ML)'
}) => {
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewDescription, setReviewDescription] = useState('');
  const [productId] = useState(defaultProductId);
  const [productName] = useState(defaultProductName);

  // Honeypot for bot detection
  const [honeypot, setHoneypot] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  if (!isOpen) return null;

  const ratingLabels: Record<number, string> = {
    5: '5 Stars — Outstanding Relief & Experience',
    4: '4 Stars — Very Good & Effective',
    3: '3 Stars — Good / Satisfactory Results',
    2: '2 Stars — Fair / Average',
    1: '1 Star — Needs Improvement'
  };

  const activeRating = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!customerName.trim() || customerName.trim().length < 2) {
      setErrorMessage('Please enter your full name (minimum 2 characters).');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!rating || rating < 1 || rating > 5) {
      setErrorMessage('Please select a star rating from 1 to 5.');
      return;
    }

    if (!reviewTitle.trim() || reviewTitle.trim().length < 3) {
      setErrorMessage('Please enter a short headline for your review.');
      return;
    }

    if (!reviewDescription.trim() || reviewDescription.trim().length < 10) {
      setErrorMessage('Please share a few words about your experience (minimum 10 characters).');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await reviewService.submitReview({
        customerName: customerName.trim(),
        email: email.trim().toLowerCase(),
        rating,
        reviewTitle: reviewTitle.trim(),
        reviewDescription: reviewDescription.trim(),
        productId,
        productName,
        honeypot
      });

      if (res.success) {
        setIsSubmitted(true);
      } else {
        setErrorMessage(res.message || 'Could not submit your review. Please try again.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setCustomerName('');
    setEmail('');
    setRating(5);
    setReviewTitle('');
    setReviewDescription('');
    setIsSubmitted(false);
    setErrorMessage(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-botanical-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-[#FAF8F5] w-full max-w-lg rounded-3xl p-5 sm:p-7 shadow-2xl border border-cream-200/80 relative max-h-[92vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={handleResetAndClose}
          className="absolute top-4 right-4 sm:top-5 sm:right-5 w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-botanical-800 flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {isSubmitted ? (
          /* Success Screen */
          <div className="text-center py-6 sm:py-8 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                Review Received
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-botanical-950 font-serif">
                Thank You, {customerName}!
              </h3>
              <p className="text-xs sm:text-sm text-botanical-700 max-w-sm mx-auto leading-relaxed">
                Your authentic feedback means the world to our herbal formulation team. To prevent spam and maintain transparency, all customer reviews are approved before appearing publicly on our homepage.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-cream-100/70 border border-cream-300/80 text-left space-y-1 max-w-sm mx-auto text-xs">
              <div className="flex items-center gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map(s => (
                  <Star key={s} className={`w-3.5 h-3.5 ${s <= rating ? 'fill-amber-400' : 'text-stone-300'}`} />
                ))}
                <span className="text-botanical-900 font-bold ml-1">"{reviewTitle}"</span>
              </div>
              <p className="text-[11px] text-botanical-600 line-clamp-2 italic">
                "{reviewDescription}"
              </p>
            </div>

            <button
              onClick={handleResetAndClose}
              className="w-full sm:w-auto px-8 py-3 rounded-full bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#748C48]/25 cursor-pointer"
            >
              Back to Store
            </button>
          </div>
        ) : (
          /* Submission Form */
          <div className="space-y-4">
            {/* Header */}
            <div className="space-y-1 pr-6">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#748C48] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Customer Experience</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-botanical-950 font-serif">
                Write an Honest Review
              </h2>
              <p className="text-xs text-botanical-600 leading-relaxed">
                Share your authentic results with TIBRA NATURALS herbal formulas to help other active individuals and families make informed decisions.
              </p>
            </div>

            {/* Error message */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Hidden Bot Honeypot */}
              <input
                type="text"
                name="website_url_hp"
                value={honeypot}
                onChange={e => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden pointer-events-none opacity-0 h-0 w-0 absolute"
                aria-hidden="true"
              />

              {/* Star Rating Selector */}
              <div className="p-3.5 rounded-2xl bg-white border border-cream-200 text-center space-y-1.5 shadow-2xs">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-botanical-900">
                  Overall Rating <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center justify-center gap-1.5">
                  {[1, 2, 3, 4, 5].map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRating(st)}
                      onMouseEnter={() => setHoverRating(st)}
                      onMouseLeave={() => setHoverRating(null)}
                      className="p-1 text-zinc-300 hover:scale-110 transition-transform cursor-pointer focus:outline-none"
                      aria-label={`${st} stars`}
                    >
                      <Star
                        className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors ${
                          st <= activeRating
                            ? 'fill-amber-400 text-amber-400 drop-shadow-xs'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <div className="text-[11px] font-semibold text-[#506326] min-h-[16px]">
                  {ratingLabels[activeRating]}
                </div>
              </div>

              {/* Customer Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-1">
                    Your Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tariq Mehmood"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-cream-300 focus:border-[#748C48] focus:ring-1.5 focus:ring-[#748C48]/30 text-xs bg-white outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-1">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. tariq@gmail.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-cream-300 focus:border-[#748C48] focus:ring-1.5 focus:ring-[#748C48]/30 text-xs bg-white outline-none transition"
                  />
                </div>
              </div>

              {/* Privacy Notice */}
              <div className="flex items-center gap-1.5 text-[10px] text-botanical-500">
                <Lock className="w-3 h-3 text-[#748C48] shrink-0" />
                <span>Your email address will remain strictly confidential and will never be published.</span>
              </div>

              {/* Review Title */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-1">
                  Headline / Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Noticeable comfort in knee stiffness after 5 days"
                  value={reviewTitle}
                  onChange={e => setReviewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-cream-300 focus:border-[#748C48] focus:ring-1.5 focus:ring-[#748C48]/30 text-xs bg-white outline-none transition"
                />
              </div>

              {/* Review Description */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-1">
                  Detailed Experience <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe how you use the oil, sensation upon massage, and how it supported your joints or active lifestyle..."
                  value={reviewDescription}
                  onChange={e => setReviewDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-cream-300 focus:border-[#748C48] focus:ring-1.5 focus:ring-[#748C48]/30 text-xs bg-white outline-none transition resize-none"
                />
              </div>

              {/* Verified Buyer Note */}
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 flex items-center gap-2 text-[10px] text-emerald-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Reviews matched with delivered website orders receive an automatic <strong>Verified Buyer</strong> badge.</span>
              </div>

              {/* Submit Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-6 rounded-full bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#748C48]/25 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Submitting for Moderation...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Review for Moderation</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

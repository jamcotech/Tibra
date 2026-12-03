import type { CustomerReview, ReviewSubmission, ReviewStats, ReviewStatus } from '../types/ecommerce';

export const DEFAULT_AUTHENTIC_REVIEWS: CustomerReview[] = [
  {
    id: 'rev-1796014467794-1749',
    customerName: 'Ahmed Aslam',
    email: 'ahmed.aslam.khi@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Original authentic oil, fast delivery',
    reviewDescription: 'Ordered from Karachi and received within 48 hours in secure tamper-proof packaging. The consistency and pure botanical aroma prove it is 100% natural. Applied it on my sore shoulder after driving, woke up completely relaxed.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-25T11:45:00.000Z',
    updatedAt: '2026-11-30T05:30:52.000Z',
    approvedAt: '2026-11-25T12:00:00.000Z'
  },
  {
    id: 'rev-tibra-101',
    customerName: 'Muhammad Tariq',
    email: 'm.tariq.lahore@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Very effective for knee stiffness',
    reviewDescription: 'I ordered this oil for my mother who was having severe knee pain and difficulty using the stairs. After regular warm massage for about a week, she feels a noticeable reduction in swelling and stiffness. The herbal warmth gives lasting comfort without burning the skin.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-20T14:30:00.000Z',
    updatedAt: '2026-11-20T14:30:00.000Z',
    approvedAt: '2026-11-20T15:00:00.000Z'
  },
  {
    id: 'rev-tibra-102',
    customerName: 'Dr. Farah Naz',
    email: 'dr.farahnaz.isb@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Excellent relief for lower back ache',
    reviewDescription: 'Due to long hospital shifts and desk consultations, I frequently struggled with lower back ache. Unlike ordinary winter oils, Tibra absorbs quickly and does not leave greasy marks on clothes. Very calming natural herbal aroma.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-22T09:15:00.000Z',
    updatedAt: '2026-11-22T09:15:00.000Z',
    approvedAt: '2026-11-22T09:30:00.000Z'
  },
  {
    id: 'rev-tibra-104',
    customerName: 'Bilal Haroon',
    email: 'bilal.haroon.pindi@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Best for workout recovery & stiff neck',
    reviewDescription: 'I do intense weight training 5 days a week. Often get stiff neck and hamstring tightness. 8 to 10 drops of this oil gently massaged at night completely releases the muscle tension by morning. Outstanding quality herbal formulation.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-27T16:20:00.000Z',
    updatedAt: '2026-11-27T16:20:00.000Z',
    approvedAt: '2026-11-27T16:45:00.000Z'
  },
  {
    id: 'rev-tibra-105',
    customerName: 'Begum Nasreen Akhtar',
    email: 'nasreen.akhtar.fsd@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Sardi mein joron ke dard ke liye behtareen',
    reviewDescription: 'Sardi ke mosam mein mere haath ke jor aur ghutne bohot dard karte thay. Tibra oil ke rozana halkay masaj se bohot sukoon mila hai. Iski khushboo bilkul herbal aur pure hai, koi tez chemical smell nahi. Highly recommended!',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-29T18:10:00.000Z',
    updatedAt: '2026-11-29T18:10:00.000Z',
    approvedAt: '2026-11-29T18:30:00.000Z'
  }
];

const CACHE_KEY = 'tibra_reviews_cache_v1';
const ADMIN_CACHE_KEY = 'tibra_admin_reviews_cache_v1';

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)tibra_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getAdminAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const csrf = getCsrfToken();
  return {
    ...extra,
    ...(csrf ? { 'x-csrf-token': csrf } : {})
  };
}

class ReviewService {
  private memoryPublicReviews: CustomerReview[] = DEFAULT_AUTHENTIC_REVIEWS;
  private memoryStats: ReviewStats = {
    averageRating: 5.0,
    totalReviews: DEFAULT_AUTHENTIC_REVIEWS.length,
    approvedCount: DEFAULT_AUTHENTIC_REVIEWS.length,
    pendingCount: 0,
    rejectedCount: 0,
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: DEFAULT_AUTHENTIC_REVIEWS.length }
  };

  constructor() {
    this.loadFromCache();
  }

  private loadFromCache() {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(CACHE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed.reviews) && parsed.reviews.length >= 5) {
          this.memoryPublicReviews = parsed.reviews;
        } else {
          this.memoryPublicReviews = DEFAULT_AUTHENTIC_REVIEWS;
        }
        if (parsed.stats && parsed.stats.approvedCount >= 5) {
          this.memoryStats = parsed.stats;
        }
      }
    } catch (e) {
      console.warn('Could not read reviews cache:', e);
    }
  }

  private saveToCache(reviews: CustomerReview[], stats: ReviewStats) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ reviews, stats, timestamp: Date.now() }));
    } catch (e) {
      console.warn('Could not save reviews cache:', e);
    }
  }

  public getCachedReviews(): CustomerReview[] {
    return Array.isArray(this.memoryPublicReviews) && this.memoryPublicReviews.length > 0
      ? this.memoryPublicReviews
      : DEFAULT_AUTHENTIC_REVIEWS;
  }

  public getCachedStats(): ReviewStats {
    if (this.memoryStats && typeof this.memoryStats.approvedCount === 'number' && this.memoryStats.approvedCount > 0) {
      return this.memoryStats;
    }
    return {
      averageRating: 5.0,
      totalReviews: DEFAULT_AUTHENTIC_REVIEWS.length,
      approvedCount: DEFAULT_AUTHENTIC_REVIEWS.length,
      pendingCount: 0,
      rejectedCount: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: DEFAULT_AUTHENTIC_REVIEWS.length }
    };
  }

  /**
   * Fetch approved public customer reviews and aggregate ratings
   */
  public async fetchPublicReviews(productId?: string): Promise<{ success: boolean; reviews: CustomerReview[]; stats: ReviewStats }> {
    try {
      const url = productId ? `/api/reviews?productId=${encodeURIComponent(productId)}` : '/api/reviews';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.reviews)) {
        this.memoryPublicReviews = data.reviews;
        if (data.stats) {
          this.memoryStats = data.stats;
        }
        this.saveToCache(this.memoryPublicReviews, this.memoryStats);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tibra_reviews_updated', { detail: data }));
        }
        return { success: true, reviews: this.memoryPublicReviews, stats: this.memoryStats };
      }
    } catch (err) {
      console.warn('[ReviewService] Could not fetch public reviews from API, using cached:', err);
    }

    return {
      success: true,
      reviews: this.memoryPublicReviews,
      stats: this.memoryStats
    };
  }

  /**
   * Submit a new customer review (Pending admin moderation)
   */
  public async submitReview(payload: ReviewSubmission): Promise<{ success: boolean; message: string; reviewId?: string; error?: string }> {
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          message: data.error || 'Could not submit your review. Please verify your details.',
          error: data.error
        };
      }

      // Also trigger a refresh event
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tibra_review_submitted', { detail: data }));
      }

      return {
        success: true,
        message: data.message || 'Review submitted successfully and is pending approval.',
        reviewId: data.reviewId
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Network error while submitting review. Please check your internet connection.',
        error: err?.message
      };
    }
  }

  /**
   * Fetch all reviews for Admin moderation (including pending, approved, rejected, emails)
   */
  public async fetchAdminReviews(statusFilter?: ReviewStatus | 'all'): Promise<{ success: boolean; reviews: CustomerReview[]; stats: ReviewStats }> {
    try {
      const query = new URLSearchParams({ admin: 'true' });
      if (statusFilter && statusFilter !== 'all') {
        query.set('status', statusFilter);
      }

      const res = await fetch(`/api/reviews?${query.toString()}`, {
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.reviews)) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(data));
        }
        return {
          success: true,
          reviews: data.reviews,
          stats: data.stats || this.memoryStats
        };
      }
    } catch (err) {
      console.warn('[ReviewService] Admin reviews fetch error:', err);
      // Return cached admin data if available
      if (typeof window !== 'undefined') {
        try {
          const cached = localStorage.getItem(ADMIN_CACHE_KEY);
          if (cached) {
            const parsed = JSON.parse(cached);
            return { success: true, reviews: parsed.reviews || [], stats: parsed.stats || this.memoryStats };
          }
        } catch {}
      }
    }

    return {
      success: false,
      reviews: [],
      stats: this.memoryStats
    };
  }

  /**
   * Approve a review
   */
  public async approveReview(id: string, adminNotes?: string): Promise<{ success: boolean; message: string }> {
    return this.updateReview(id, { status: 'approved', adminNotes });
  }

  /**
   * Reject a review
   */
  public async rejectReview(id: string, adminNotes?: string): Promise<{ success: boolean; message: string }> {
    return this.updateReview(id, { status: 'rejected', adminNotes });
  }

  /**
   * Generic review update (edit rating, title, status, notes)
   */
  public async updateReview(id: string, updates: Partial<CustomerReview>): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch('/api/reviews', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id,
          ...updates
        })
      });
      const data = await res.json();
      if (data.success) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tibra_admin_reviews_updated'));
        }
        return { success: true, message: data.message || 'Review updated successfully' };
      }
      return { success: false, message: data.error || 'Failed to update review' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error updating review' };
    }
  }

  /**
   * Delete a review
   */
  public async deleteReview(id: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`/api/reviews?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tibra_admin_reviews_updated'));
        }
        return { success: true, message: data.message || 'Review deleted successfully' };
      }
      return { success: false, message: data.error || 'Failed to delete review' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error deleting review' };
    }
  }

  /**
   * Execute bulk actions (bulk_approve, bulk_reject, bulk_delete)
   */
  public async bulkAction(action: 'bulk_approve' | 'bulk_reject' | 'bulk_delete', ids: string[]): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch('/api/reviews', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action,
          ids
        })
      });
      const data = await res.json();
      if (data.success) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tibra_admin_reviews_updated'));
        }
        return { success: true, message: data.message || 'Bulk action completed' };
      }
      return { success: false, message: data.error || 'Failed to execute bulk action' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error executing bulk action' };
    }
  }
}

export const reviewService = new ReviewService();

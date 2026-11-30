import type { CustomerReview, ReviewSubmission, ReviewStats, ReviewStatus } from '../types/ecommerce';

const CACHE_KEY = 'tibra_reviews_cache_v1';
const ADMIN_CACHE_KEY = 'tibra_admin_reviews_cache_v1';

class ReviewService {
  private memoryPublicReviews: CustomerReview[] = [];
  private memoryStats: ReviewStats = {
    averageRating: 0,
    totalReviews: 0,
    approvedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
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
        if (Array.isArray(parsed.reviews)) {
          this.memoryPublicReviews = parsed.reviews;
        }
        if (parsed.stats) {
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
    return Array.isArray(this.memoryPublicReviews) ? this.memoryPublicReviews : [];
  }

  public getCachedStats(): ReviewStats {
    if (this.memoryStats && typeof this.memoryStats.approvedCount === 'number') {
      return this.memoryStats;
    }
    return {
      averageRating: 5,
      totalReviews: 0,
      approvedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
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
        headers: {
          'x-admin-token': 'purefix_admin_2026'
        }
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
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': 'purefix_admin_2026'
        },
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
        headers: {
          'x-admin-token': 'purefix_admin_2026'
        }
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
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': 'purefix_admin_2026'
        },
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

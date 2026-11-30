import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Star,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  Edit3,
  Eye,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  MessageSquare,
  X,
  Mail,
  Calendar
} from 'lucide-react';
import type { CustomerReview, ReviewStats, ReviewStatus } from '../../types/ecommerce';
import { reviewService } from '../../services/reviewService';

interface ReviewsPageProps {
  onRefresh?: () => void;
}

export const ReviewsPage: React.FC<ReviewsPageProps> = () => {
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [stats, setStats] = useState<ReviewStats>({
    averageRating: 0,
    totalReviews: 0,
    approvedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewStatus>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);

  // Modals
  const [selectedReviewForModal, setSelectedReviewForModal] = useState<CustomerReview | null>(null);
  const [editReviewData, setEditReviewData] = useState<{
    id: string;
    reviewTitle: string;
    reviewDescription: string;
    rating: number;
    adminNotes: string;
    status: ReviewStatus;
    isVerified: boolean;
  } | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadReviews = async (isBackground = false) => {
    if (!isBackground) setIsLoading(true);
    setError(null);
    try {
      const res = await reviewService.fetchAdminReviews(statusFilter);
      if (res.success) {
        setReviews(res.reviews);
        setStats(res.stats);
      } else {
        setError('Failed to fetch reviews from database. Please verify your connection.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error communicating with review service');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadReviews();

    const handleUpdate = () => loadReviews(true);
    window.addEventListener('tibra_admin_reviews_updated', handleUpdate);
    window.addEventListener('tibra_review_submitted', handleUpdate);

    return () => {
      window.removeEventListener('tibra_admin_reviews_updated', handleUpdate);
      window.removeEventListener('tibra_review_submitted', handleUpdate);
    };
  }, [statusFilter]);

  // Handle single action
  const handleApprove = async (id: string) => {
    const res = await reviewService.approveReview(id);
    if (res.success) {
      showToast('Review approved successfully! It is now live on the storefront.');
      loadReviews(true);
      if (selectedReviewForModal?.id === id) {
        setSelectedReviewForModal(prev => prev ? { ...prev, status: 'approved' } : null);
      }
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleReject = async (id: string) => {
    const res = await reviewService.rejectReview(id);
    if (res.success) {
      showToast('Review marked as rejected.');
      loadReviews(true);
      if (selectedReviewForModal?.id === id) {
        setSelectedReviewForModal(prev => prev ? { ...prev, status: 'rejected' } : null);
      }
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to permanently delete this customer review?')) return;
    const res = await reviewService.deleteReview(id);
    if (res.success) {
      showToast('Review deleted permanently.');
      loadReviews(true);
      if (selectedReviewForModal?.id === id) setSelectedReviewForModal(null);
    } else {
      showToast(res.message, 'error');
    }
  };

  // Bulk actions
  const handleBulkAction = async (action: 'bulk_approve' | 'bulk_reject' | 'bulk_delete') => {
    if (selectedReviewIds.length === 0) return;
    const actionLabel = action === 'bulk_approve' ? 'approve' : action === 'bulk_reject' ? 'reject' : 'delete';
    if (action === 'bulk_delete' && !window.confirm(`Are you sure you want to permanently delete ${selectedReviewIds.length} review(s)?`)) return;

    const res = await reviewService.bulkAction(action, selectedReviewIds);
    if (res.success) {
      showToast(`Successfully completed bulk ${actionLabel} on ${selectedReviewIds.length} review(s).`);
      setSelectedReviewIds([]);
      loadReviews(true);
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editReviewData) return;
    const res = await reviewService.updateReview(editReviewData.id, {
      reviewTitle: editReviewData.reviewTitle,
      reviewDescription: editReviewData.reviewDescription,
      rating: editReviewData.rating,
      adminNotes: editReviewData.adminNotes,
      status: editReviewData.status,
      isVerified: editReviewData.isVerified
    });

    if (res.success) {
      showToast('Review changes saved successfully.');
      setEditReviewData(null);
      loadReviews(true);
    } else {
      showToast(res.message, 'error');
    }
  };

  // Filtered reviews
  const filteredReviews = useMemo(() => {
    return reviews.filter(rev => {
      // Status filter
      if (statusFilter !== 'all' && rev.status !== statusFilter) return false;

      // Rating filter
      if (ratingFilter !== 'all' && rev.rating !== Number(ratingFilter)) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = rev.customerName?.toLowerCase().includes(q);
        const matchEmail = rev.email?.toLowerCase().includes(q);
        const matchTitle = rev.reviewTitle?.toLowerCase().includes(q);
        const matchDesc = rev.reviewDescription?.toLowerCase().includes(q);
        const matchProduct = rev.productName?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchTitle && !matchDesc && !matchProduct) return false;
      }

      return true;
    });
  }, [reviews, statusFilter, ratingFilter, searchQuery]);

  const toggleSelectAll = () => {
    if (selectedReviewIds.length === filteredReviews.length) {
      setSelectedReviewIds([]);
    } else {
      setSelectedReviewIds(filteredReviews.map(r => r.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedReviewIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const tableContainerRef = useRef<HTMLDivElement>(null);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-800 text-white border border-emerald-700'
              : 'bg-rose-800 text-white border border-rose-700'
          }`}
        >
          {toastMessage.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-300" /> : <AlertCircle className="w-4 h-4 text-rose-300" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Global Error Banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-zinc-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#252E15] font-serif">Customer Reviews & Ratings</h1>
              <p className="text-xs text-zinc-500">
                Live moderation workflow: Review submissions remain private until approved by an administrator.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <button
            onClick={() => {
              setIsRefreshing(true);
              loadReviews(true);
            }}
            disabled={isRefreshing}
            className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-600' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Pending Reviews Alert Banner */}
      {stats.pendingCount > 0 && (
        <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-950">
                {stats.pendingCount} Review{stats.pendingCount > 1 ? 's' : ''} Awaiting Your Approval
              </h4>
              <p className="text-[11px] text-amber-800">
                New customer reviews are queued in Pending state. Approved reviews appear live on the website marquee immediately.
              </p>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter('pending')}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shrink-0 cursor-pointer"
          >
            Show Pending
          </button>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Total Reviews</span>
            <MessageSquare className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-[#252E15] font-mono">{stats.totalReviews}</div>
          <span className="text-[10px] text-zinc-500">Across all products</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
          <div className="flex items-center justify-between text-amber-500 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Average Rating</span>
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-amber-600 font-mono">
              {stats.approvedCount > 0 ? stats.averageRating.toFixed(1) : '5.0'}
            </span>
            <span className="text-xs text-zinc-400 font-medium">/ 5.0</span>
          </div>
          <span className="text-[10px] text-zinc-500">From approved reviews</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Approved (Live)</span>
            <CheckCircle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono">{stats.approvedCount}</div>
          <span className="text-[10px] text-emerald-600 font-medium">Visible on website</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
          <div className="flex items-center justify-between text-amber-600 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Pending Review</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-amber-600 font-mono">{stats.pendingCount}</div>
          <span className="text-[10px] text-amber-700 font-medium">Requires moderation</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-rose-500 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Rejected</span>
            <XCircle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-rose-600 font-mono">{stats.rejectedCount}</div>
          <span className="text-[10px] text-zinc-500">Spam or declined</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search by customer name, email, review title, or comments..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-zinc-50 border border-zinc-200 focus:outline-none focus:ring-1.5 focus:ring-[#748C48] focus:bg-white transition"
            />
          </div>

          {/* Status & Rating Filters */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Status tabs */}
            <div className="flex items-center p-1 bg-zinc-100 rounded-xl text-xs font-semibold text-zinc-600">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${statusFilter === 'all' ? 'bg-white text-zinc-900 shadow-2xs' : 'hover:text-zinc-900'}`}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer ${statusFilter === 'pending' ? 'bg-white text-amber-700 shadow-2xs font-bold' : 'hover:text-zinc-900'}`}
              >
                Pending
                {stats.pendingCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[9px]">
                    {stats.pendingCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setStatusFilter('approved')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${statusFilter === 'approved' ? 'bg-white text-emerald-700 shadow-2xs font-bold' : 'hover:text-zinc-900'}`}
              >
                Approved
              </button>
              <button
                onClick={() => setStatusFilter('rejected')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${statusFilter === 'rejected' ? 'bg-white text-rose-700 shadow-2xs font-bold' : 'hover:text-zinc-900'}`}
              >
                Rejected
              </button>
            </div>

            {/* Rating Dropdown */}
            <select
              value={ratingFilter}
              onChange={e => setRatingFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-700 focus:outline-none focus:ring-1.5 focus:ring-[#748C48] cursor-pointer"
            >
              <option value="all">All Ratings</option>
              <option value="5">5 Stars ★★★★★</option>
              <option value="4">4 Stars ★★★★☆</option>
              <option value="3">3 Stars ★★★☆☆</option>
              <option value="2">2 Stars ★★☆☆☆</option>
              <option value="1">1 Star ★☆☆☆☆</option>
            </select>
          </div>
        </div>

        {/* Bulk Action Controls */}
        {selectedReviewIds.length > 0 && (
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 text-white text-xs animate-in fade-in duration-150">
            <span className="font-medium">
              {selectedReviewIds.length} review{selectedReviewIds.length > 1 ? 's' : ''} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleBulkAction('bulk_approve')}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition cursor-pointer"
              >
                Approve All Selected
              </button>
              <button
                onClick={() => handleBulkAction('bulk_reject')}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold transition cursor-pointer"
              >
                Reject All Selected
              </button>
              <button
                onClick={() => handleBulkAction('bulk_delete')}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold transition cursor-pointer"
              >
                Delete Selected
              </button>
              <button
                onClick={() => setSelectedReviewIds([])}
                className="p-1 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Reviews Table */}
      <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div ref={tableContainerRef} className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[950px]">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/80">
                <th className="py-3 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredReviews.length > 0 && selectedReviewIds.length === filteredReviews.length}
                    onChange={toggleSelectAll}
                    className="rounded border-zinc-300 text-[#748C48] focus:ring-[#748C48] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Customer Details</th>
                <th className="py-3 px-4 w-28">Star Rating</th>
                <th className="py-3 px-4">Review Content</th>
                <th className="py-3 px-4 w-28">Submitted</th>
                <th className="py-3 px-4 w-28 text-center">Status</th>
                <th className="py-3 px-4 w-40 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-zinc-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-zinc-400" />
                    <span>Loading customer reviews...</span>
                  </td>
                </tr>
              ) : filteredReviews.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-16 text-zinc-400">
                    <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="font-semibold text-zinc-700 text-sm">No Customer Reviews Found</p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {statusFilter !== 'all' ? `No reviews in '${statusFilter}' status.` : 'When customers submit reviews on the website, they will appear here.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredReviews.map(rev => {
                  const isSelected = selectedReviewIds.includes(rev.id);
                  return (
                    <tr
                      key={rev.id}
                      className={`hover:bg-zinc-50/70 transition-colors ${
                        rev.status === 'pending' ? 'bg-amber-50/30' : ''
                      } ${isSelected ? 'bg-zinc-50' : ''}`}
                    >
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(rev.id)}
                          className="rounded border-zinc-300 text-[#748C48] focus:ring-[#748C48] cursor-pointer"
                        />
                      </td>

                      {/* Customer Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-[#748C48]/15 text-[#748C48] font-bold flex items-center justify-center shrink-0 text-xs">
                            {rev.customerName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-zinc-900">
                              <span>{rev.customerName}</span>
                              {rev.isVerified && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                                  Verified
                                </span>
                              )}
                            </div>
                            {rev.email && (
                              <div className="text-[11px] text-zinc-500 font-mono mt-0.5 flex items-center gap-1">
                                <Mail className="w-3 h-3 text-zinc-400" />
                                <span>{rev.email}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Star Rating */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map(star => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= rev.rating
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-zinc-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] text-zinc-400 font-mono mt-0.5 block">
                          {rev.rating} of 5 Stars
                        </span>
                      </td>

                      {/* Review Content */}
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="font-semibold text-zinc-900 line-clamp-1">{rev.reviewTitle}</div>
                        <p className="text-[11px] text-zinc-600 line-clamp-2 mt-0.5">
                          "{rev.reviewDescription}"
                        </p>
                        {rev.adminNotes && (
                          <div className="mt-1 text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60 inline-block">
                            Admin Note: {rev.adminNotes}
                          </div>
                        )}
                      </td>

                      {/* Submission Date */}
                      <td className="py-3.5 px-4 text-zinc-500 text-[11px] whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-zinc-400" />
                          <span>{rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-GB') : '—'}</span>
                        </div>
                        <span className="text-[10px] text-zinc-400 block mt-0.5">
                          {rev.createdAt ? new Date(rev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {rev.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle className="w-3 h-3" />
                            APPROVED
                          </span>
                        )}
                        {rev.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
                            <Clock className="w-3 h-3" />
                            PENDING
                          </span>
                        )}
                        {rev.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <XCircle className="w-3 h-3" />
                            REJECTED
                          </span>
                        )}
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {rev.status !== 'approved' && (
                            <button
                              onClick={() => handleApprove(rev.id)}
                              title="Approve Review (Publish Live)"
                              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {rev.status !== 'rejected' && (
                            <button
                              onClick={() => handleReject(rev.id)}
                              title="Reject Review"
                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 transition cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            onClick={() => setSelectedReviewForModal(rev)}
                            title="View Full Details"
                            className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => setEditReviewData({
                              id: rev.id,
                              reviewTitle: rev.reviewTitle,
                              reviewDescription: rev.reviewDescription,
                              rating: rev.rating,
                              adminNotes: rev.adminNotes || '',
                              status: rev.status,
                              isVerified: Boolean(rev.isVerified)
                            })}
                            title="Edit Review Content"
                            className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleDelete(rev.id)}
                            title="Delete Permanently"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Detail Modal */}
      {selectedReviewForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-zinc-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#748C48]/20 text-[#748C48] font-bold flex items-center justify-center text-xs">
                  {selectedReviewForModal.customerName.charAt(0)}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">{selectedReviewForModal.customerName}</h3>
                  <span className="text-[11px] text-zinc-500 font-mono">{selectedReviewForModal.email || 'Direct Website Customer'}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedReviewForModal(null)}
                className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(s => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= selectedReviewForModal.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'
                      }`}
                    />
                  ))}
                  <span className="font-bold text-zinc-900 ml-1.5">{selectedReviewForModal.rating} Stars</span>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                    selectedReviewForModal.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedReviewForModal.status === 'pending'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {selectedReviewForModal.status}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-0.5">Product</span>
                <span className="font-semibold text-zinc-800">{selectedReviewForModal.productName || 'TIBRA NATURALS Pain Relief Oil (30 ML)'}</span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-0.5">Review Title</span>
                <h4 className="text-sm font-bold text-zinc-900 font-serif">"{selectedReviewForModal.reviewTitle}"</h4>
              </div>

              <div>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-0.5">Review Message</span>
                <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200/80 text-zinc-700 leading-relaxed italic">
                  {selectedReviewForModal.reviewDescription}
                </div>
              </div>

              {selectedReviewForModal.adminNotes && (
                <div>
                  <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block mb-0.5">Internal Admin Notes</span>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                    {selectedReviewForModal.adminNotes}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-2 border-t border-zinc-100">
                <span>Submitted: {new Date(selectedReviewForModal.createdAt).toLocaleString()}</span>
                {selectedReviewForModal.approvedAt && (
                  <span>Approved: {new Date(selectedReviewForModal.approvedAt).toLocaleString()}</span>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
              {selectedReviewForModal.status !== 'approved' && (
                <button
                  onClick={() => handleApprove(selectedReviewForModal.id)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  Approve for Storefront
                </button>
              )}
              {selectedReviewForModal.status !== 'rejected' && (
                <button
                  onClick={() => handleReject(selectedReviewForModal.id)}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject Review
                </button>
              )}
              <button
                onClick={() => setSelectedReviewForModal(null)}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Review Modal */}
      {editReviewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-zinc-200 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-zinc-600" />
                Edit Customer Review
              </h3>
              <button
                onClick={() => setEditReviewData(null)}
                className="p-1 rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Star Rating</label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditReviewData({ ...editReviewData, rating: st })}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${st <= editReviewData.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'}`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 font-mono text-zinc-500 font-bold">{editReviewData.rating} Stars</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Review Title</label>
                <input
                  type="text"
                  value={editReviewData.reviewTitle}
                  onChange={e => setEditReviewData({ ...editReviewData, reviewTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs outline-none focus:border-[#748C48]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Review Description</label>
                <textarea
                  rows={4}
                  value={editReviewData.reviewDescription}
                  onChange={e => setEditReviewData({ ...editReviewData, reviewDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs outline-none focus:border-[#748C48] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Status</label>
                  <select
                    value={editReviewData.status}
                    onChange={e => setEditReviewData({ ...editReviewData, status: e.target.value as ReviewStatus })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs outline-none focus:border-[#748C48] cursor-pointer"
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Verified Buyer</label>
                  <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editReviewData.isVerified}
                      onChange={e => setEditReviewData({ ...editReviewData, isVerified: e.target.checked })}
                      className="rounded border-zinc-300 text-[#748C48] focus:ring-[#748C48]"
                    />
                    <span className="text-zinc-700">Verified Badge</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Admin Internal Notes</label>
                <input
                  type="text"
                  placeholder="Optional internal notes..."
                  value={editReviewData.adminNotes}
                  onChange={e => setEditReviewData({ ...editReviewData, adminNotes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs outline-none focus:border-[#748C48]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
              <button
                onClick={() => setEditReviewData(null)}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 rounded-xl bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs transition cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

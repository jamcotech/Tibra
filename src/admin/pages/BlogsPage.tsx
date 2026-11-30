import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Calendar,
  Clock,
  Sparkles,
  CheckCircle,
  AlertCircle,
  X,
  FileText,
  Tag,
  User,
  Eye
} from 'lucide-react';
import { blogService, type BlogPost } from '../../services/blogService';

interface BlogsPageProps {
  onRefresh?: () => void;
  onBackToStore?: () => void;
}

export const BlogsPage: React.FC<BlogsPageProps> = () => {
  const [posts, setPosts] = useState<BlogPost[]>(() => blogService.getPosts());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Herbal Education');
  const [customCategory, setCustomCategory] = useState('');
  const [author, setAuthor] = useState('TIBRA NATURALS Botanical Editorial Team');
  const [readingTime, setReadingTime] = useState('5 min read');
  const [publishDate, setPublishDate] = useState(new Date().toISOString().split('T')[0]);
  const [excerpt, setExcerpt] = useState('');
  const [contentRaw, setContentRaw] = useState('');
  const [keyTakeawaysRaw, setKeyTakeawaysRaw] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const refreshPosts = () => {
    setPosts(blogService.getPosts());
  };

  useEffect(() => {
    refreshPosts();
    blogService.fetchBlogsFromServer().then(() => refreshPosts()).catch(() => {});

    const handleBlogUpdates = () => refreshPosts();
    window.addEventListener('tibra_blogs_updated', handleBlogUpdates);
    return () => window.removeEventListener('tibra_blogs_updated', handleBlogUpdates);
  }, []);

  const categories = blogService.getCategories();

  const filteredPosts = posts.filter(post => {
    const matchesSearch =
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.author.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || post.category.toLowerCase() === selectedCategory.toLowerCase();
    return matchesSearch && matchesCategory;
  });

  const handleOpenCreateModal = () => {
    setEditingPost(null);
    setTitle('');
    setSlug('');
    setCategory(categories[0] || 'Botanical Wellness');
    setCustomCategory('');
    setAuthor('TIBRA NATURALS Botanical Editorial Team');
    setReadingTime('4 min read');
    setPublishDate(new Date().toISOString().split('T')[0]);
    setExcerpt('');
    setContentRaw('');
    setKeyTakeawaysRaw('');
    setImageUrl('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (post: BlogPost) => {
    setEditingPost(post);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setCustomCategory('');
    setAuthor(post.author);
    setReadingTime(post.readingTime);
    setPublishDate(post.publishDate);
    setExcerpt(post.excerpt);
    setContentRaw(Array.isArray(post.content) ? post.content.join('\n\n') : String(post.content || ''));
    setKeyTakeawaysRaw(Array.isArray(post.keyTakeaways) ? post.keyTakeaways.join('\n') : '');
    setImageUrl(post.imageUrl || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!editingPost) {
      setSlug(blogService.generateSlug(val));
    }
  };

  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please provide an article title.');
      return;
    }

    const finalCategory = customCategory.trim() ? customCategory.trim() : category;
    const finalSlug = slug.trim() || blogService.generateSlug(title);

    const paragraphs = contentRaw
      .split('\n\n')
      .map(p => p.trim())
      .filter(p => p.length > 0);

    const takeaways = keyTakeawaysRaw
      .split('\n')
      .map(t => t.trim().replace(/^[-*•]\s*/, ''))
      .filter(t => t.length > 0);

    const payload: BlogPost = {
      slug: finalSlug,
      title: title.trim(),
      seoTitle: `${title.trim()} | TIBRA NATURALS`,
      metaDescription: excerpt.trim() || title.trim(),
      publishDate,
      modifiedDate: new Date().toISOString().split('T')[0],
      author: author.trim() || 'TIBRA NATURALS Botanical Editorial Team',
      readingTime: readingTime.trim() || '4 min read',
      category: finalCategory,
      excerpt: excerpt.trim(),
      content: paragraphs.length > 0 ? paragraphs : [contentRaw.trim()],
      keyTakeaways: takeaways,
      imageUrl: imageUrl.trim() || undefined
    };

    const res = blogService.savePost(payload);
    if (res.success) {
      setIsModalOpen(false);
      refreshPosts();
      showToast(editingPost ? 'Article updated successfully!' : 'New blog published successfully!');
    } else {
      setFormError(res.error || 'Failed to save blog post.');
    }
  };

  const handleDeletePost = (post: BlogPost) => {
    if (window.confirm(`Are you sure you want to delete the blog article "${post.title}"?`)) {
      blogService.deletePost(post.slug);
      refreshPosts();
      showToast('Article deleted successfully.');
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#252E15] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200 border border-[#748C48]/40">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header & Stats Banner */}
      <div className="bg-white rounded-2xl p-6 border border-zinc-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#748C48] uppercase tracking-wider mb-1">
            <BookOpen className="w-4 h-4" />
            <span>Content & Journal Management</span>
          </div>
          <h1 className="text-2xl font-bold font-serif text-zinc-900">
            Blog Articles & Botanical Guides
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Author and publish evidence-based herbal wellness articles. Published articles automatically sync to the homepage and dedicated Blog hub.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#748C48]/20 cursor-pointer self-start md:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Write New Article</span>
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-botanical-100 text-[#748C48] flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-bold font-mono text-zinc-900 block">{posts.length}</span>
            <span className="text-xs text-zinc-500">Total Published Articles</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Tag className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-bold font-mono text-zinc-900 block">{categories.length}</span>
            <span className="text-xs text-zinc-500">Distinct Categories</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <span className="text-sm font-bold font-mono text-zinc-900 block truncate">
              {posts[0]?.publishDate || 'Today'}
            </span>
            <span className="text-xs text-zinc-500">Latest Article Published</span>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-2xl border border-zinc-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search articles by title, excerpt, author..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-[#748C48] transition"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#748C48] text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            All Categories
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedCategory.toLowerCase() === cat.toLowerCase()
                  ? 'bg-[#748C48] text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Articles Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50/75 border-b border-zinc-200 text-zinc-600 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Article Details</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Author</th>
                <th className="px-4 py-3.5">Publish Date</th>
                <th className="px-4 py-3.5">Read Time</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredPosts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-zinc-400">
                    <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="font-medium">No articles match your criteria.</p>
                  </td>
                </tr>
              ) : (
                filteredPosts.map(post => (
                  <tr key={post.slug} className="hover:bg-zinc-50/60 transition-colors">
                    <td className="px-5 py-4 max-w-sm">
                      <div className="font-bold text-zinc-900 font-serif text-sm line-clamp-1">
                        {post.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono mt-0.5">
                        /blog/{post.slug}/
                      </div>
                      <div className="text-[11px] text-zinc-500 line-clamp-1 mt-1 italic">
                        "{post.excerpt}"
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-botanical-100 text-[#748C48] border border-botanical-200">
                        {post.category}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-zinc-600">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-zinc-400" />
                        <span className="line-clamp-1 max-w-[150px]">{post.author}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap font-mono text-zinc-600">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                        <span>{post.publishDate}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-zinc-500">
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <Clock className="w-3 h-3 text-zinc-400" />
                        <span>{post.readingTime}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/blog/${post.slug}/`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
                          title="View on site"
                        >
                          <Eye className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => handleOpenEditModal(post)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-[#748C48] hover:bg-botanical-50 transition cursor-pointer"
                          title="Edit article"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeletePost(post)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Delete article"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Write / Edit Article Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="bg-white w-full max-w-3xl rounded-3xl p-6 sm:p-7 shadow-2xl border border-zinc-200 relative max-h-[92vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="mb-6 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#748C48] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{editingPost ? 'Edit Blog Article' : 'Author New Blog'}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold font-serif text-zinc-900">
                {editingPost ? `Editing: ${editingPost.title}` : 'Write a New Botanical Blog Article'}
              </h2>
              <p className="text-xs text-zinc-500">
                Articles published here automatically appear on the live website under the chosen category and on the homepage.
              </p>
            </div>

            {/* Form Error */}
            {formError && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSavePost} className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                  Article Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Understanding Herbal Synergy in Traditional Pain Relief Oils"
                  value={title}
                  onChange={e => handleTitleChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-[#748C48] focus:ring-1 focus:ring-[#748C48] text-xs outline-none transition"
                />
              </div>

              {/* Slug & Category Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                    URL Slug <span className="text-zinc-400 font-normal">(/blog/{slug}/)</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="herbal-synergy-pain-relief"
                    value={slug}
                    onChange={e => setSlug(blogService.generateSlug(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs font-mono outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <div className="space-y-1.5">
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition bg-white"
                    >
                      {categories.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                      <option value="custom">+ Create New Category...</option>
                    </select>
                    {category === 'custom' && (
                      <input
                        type="text"
                        required
                        placeholder="Enter new category name..."
                        value={customCategory}
                        onChange={e => setCustomCategory(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#748C48] text-xs outline-none transition"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Author & Publish Date Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                    Author
                  </label>
                  <input
                    type="text"
                    value={author}
                    onChange={e => setAuthor(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                    Reading Time
                  </label>
                  <input
                    type="text"
                    value={readingTime}
                    onChange={e => setReadingTime(e.target.value)}
                    placeholder="e.g. 5 min read"
                    className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                    Publish Date
                  </label>
                  <input
                    type="date"
                    value={publishDate}
                    onChange={e => setPublishDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs font-mono outline-none transition"
                  />
                </div>
              </div>

              {/* Excerpt */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                  Summary / Excerpt <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="A concise 1-2 sentence overview of the article shown on the homepage and blog listing cards..."
                  value={excerpt}
                  onChange={e => setExcerpt(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition resize-none"
                />
              </div>

              {/* Full Article Content */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                  Full Article Body <span className="text-rose-500">*</span>
                  <span className="text-[10px] text-zinc-400 font-normal ml-2">
                    (Separate paragraphs with a blank line)
                  </span>
                </label>
                <textarea
                  required
                  rows={8}
                  placeholder="Write the full content of your article here. Each paragraph separated by double line-breaks will render as a distinct styled paragraph on the article page..."
                  value={contentRaw}
                  onChange={e => setContentRaw(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition leading-relaxed font-sans"
                />
              </div>

              {/* Key Takeaways */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                  Key Takeaways (Optional)
                  <span className="text-[10px] text-zinc-400 font-normal ml-2">
                    (One bullet point per line)
                  </span>
                </label>
                <textarea
                  rows={3}
                  placeholder="• Gentle topical massage stimulates microcirculation in joint tissues.&#10;• Amber glass shields natural aromatic terpenes from photo-oxidation."
                  value={keyTakeawaysRaw}
                  onChange={e => setKeyTakeawaysRaw(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition resize-none font-mono text-[11px]"
                />
              </div>

              {/* Image URL */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                  Featured Image URL (Optional)
                </label>
                <input
                  type="text"
                  placeholder="https://... or /assets/blog-cover.webp"
                  value={imageUrl}
                  onChange={e => setImageUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 focus:border-[#748C48] text-xs outline-none transition"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition shadow-md shadow-[#748C48]/20 cursor-pointer"
                >
                  {editingPost ? 'Save Changes' : 'Publish Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

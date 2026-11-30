import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Calendar,
  Clock,
  ArrowRight,
  ChevronRight,
  Search,
  Filter,
  Sparkles,
  ChevronDown
} from 'lucide-react';
import { SeoHead } from '../SeoHead';
import { blogService, type BlogPost } from '../../services/blogService';

interface BlogHubPageProps {
  onSelectPost: (slug: string) => void;
}

export const BlogHubPage: React.FC<BlogHubPageProps> = ({ onSelectPost }) => {
  const [posts, setPosts] = useState<BlogPost[]>(() => blogService.getPosts());
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(4);

  useEffect(() => {
    const handleUpdate = () => {
      setPosts(blogService.getPosts());
    };
    window.addEventListener('tibra_blogs_updated', handleUpdate);
    blogService.fetchBlogsFromServer().then(() => setPosts(blogService.getPosts())).catch(() => {});
    return () => window.removeEventListener('tibra_blogs_updated', handleUpdate);
  }, []);

  const categories = blogService.getCategories();

  const filteredPosts = posts.filter(post => {
    const matchesCategory =
      selectedCategory === 'all' ||
      post.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchesSearch =
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.author.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const displayedPosts = filteredPosts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredPosts.length;

  const handleLoadMore = () => {
    setVisibleCount(prev => prev + 4);
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.tibranaturals.com/' },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://www.tibranaturals.com/blog/' }
    ]
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] pt-24 sm:pt-28 pb-20">
      <SeoHead
        title="Herbal Wellness & Joint Care Blog | TIBRA NATURALS"
        description="Explore evidence-aware guides, botanical research, and practical advice on herbal massage oils, joint comfort, and active living from TIBRA NATURALS."
        canonicalPath="/blog/"
        schema={breadcrumbSchema}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-2 text-xs text-botanical-600 mb-6 font-medium" aria-label="Breadcrumb">
          <a href="/" className="hover:text-botanical-950 transition-colors">Home</a>
          <ChevronRight className="w-3.5 h-3.5 text-botanical-400" />
          <span className="text-botanical-950 font-bold" aria-current="page">Blog</span>
        </nav>

        {/* Hero Header */}
        <div className="max-w-3xl mb-10 space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-botanical-100 text-[#748C48] text-[11px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Botanical Wellness Journal</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif font-bold text-botanical-950 tracking-tight leading-tight">
            Herbal Wisdom &amp; Physical Mobility.
          </h1>
          <p className="text-xs sm:text-sm text-botanical-700 leading-relaxed">
            Educational articles and wellness guides authored by the <strong>TIBRA NATURALS</strong> botanical team on joint ease, topical oil massage rituals, and active living across Pakistan.
          </p>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-cream-200/90 shadow-sm mb-10 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <Filter className="w-4 h-4 text-botanical-500 shrink-0" />
            <button
              onClick={() => {
                setSelectedCategory('all');
                setVisibleCount(4);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'bg-[#748C48] text-white shadow-sm'
                  : 'bg-cream-100 text-botanical-800 hover:bg-cream-200'
              }`}
            >
              All Articles ({posts.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(4);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  selectedCategory.toLowerCase() === cat.toLowerCase()
                    ? 'bg-[#748C48] text-white shadow-sm'
                    : 'bg-cream-100 text-botanical-800 hover:bg-cream-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-botanical-400" />
            <input
              type="text"
              placeholder="Search articles..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setVisibleCount(4);
              }}
              className="w-full pl-9 pr-4 py-2 rounded-full border border-cream-200 text-xs focus:outline-none focus:border-[#748C48] bg-cream-50/50 transition"
            />
          </div>
        </div>

        {/* Blog Posts Grid */}
        {displayedPosts.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white rounded-3xl border border-dashed border-cream-300 max-w-xl mx-auto space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-botanical-400" />
            <h3 className="font-serif text-lg font-bold text-botanical-950">No articles found</h3>
            <p className="text-xs text-botanical-600">
              No published articles match "{searchQuery}" under {selectedCategory === 'all' ? 'any category' : selectedCategory}.
            </p>
            <button
              onClick={() => {
                setSelectedCategory('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-full bg-[#748C48] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#5F7339] transition cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {displayedPosts.map(post => (
              <article
                key={post.slug}
                className="bg-white rounded-3xl p-6 sm:p-8 border border-cream-200/90 shadow-luxury flex flex-col justify-between space-y-5 hover:-translate-y-1 transition-all duration-300 group"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-[11px] text-botanical-600">
                    <span className="px-2.5 py-0.5 rounded-full bg-botanical-100 text-[#748C48] font-bold uppercase tracking-wider">
                      {post.category}
                    </span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-botanical-400" />
                        {post.publishDate}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-botanical-400" />
                        {post.readingTime}
                      </span>
                    </div>
                  </div>

                  <h2 className="font-serif font-bold text-lg sm:text-xl text-botanical-950 group-hover:text-[#748C48] transition-colors leading-snug">
                    <a
                      href={`/blog/${post.slug}/`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectPost(post.slug);
                      }}
                    >
                      {post.title}
                    </a>
                  </h2>

                  <p className="text-xs sm:text-sm text-botanical-700 leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>

                <div className="pt-4 border-t border-cream-100 flex items-center justify-between">
                  <span className="text-[11px] text-botanical-500 font-medium">
                    By {post.author}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPost(post.slug)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#748C48]/10 hover:bg-[#748C48] text-[#748C48] hover:text-white text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer group-hover:bg-[#748C48] group-hover:text-white"
                  >
                    <span>Read More</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Load More Blogs / Read More Section */}
        {hasMore && (
          <div className="text-center mt-12 sm:mt-16">
            <button
              onClick={handleLoadMore}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-[#748C48] hover:bg-[#5F7339] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#748C48]/25 hover:-translate-y-0.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>More Blogs ({filteredPosts.length - visibleCount} more available)</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}

        {!hasMore && filteredPosts.length > 4 && (
          <div className="text-center mt-12 text-xs text-botanical-500 font-medium italic">
            You have explored all {filteredPosts.length} published wellness articles.
          </div>
        )}
      </div>
    </div>
  );
};

export default BlogHubPage;

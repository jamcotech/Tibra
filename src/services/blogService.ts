import { BLOG_POSTS, type BlogPost } from '../data/blogArticles';

export type { BlogPost };

const STORAGE_KEYS = {
  BLOGS: 'tibra_blogs_v1',
};

class BlogService {
  private initialPosts: BlogPost[] = BLOG_POSTS;

  /**
   * Get all blogs (combining built-in articles with customized/newly added articles)
   */
  getPosts(): BlogPost[] {
    if (typeof window === 'undefined') {
      return this.initialPosts;
    }

    try {
      const stored = localStorage.getItem(STORAGE_KEYS.BLOGS);
      if (stored) {
        const parsed: BlogPost[] = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Sort by publishDate descending
          return [...parsed].sort((a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime());
        }
      }
    } catch (e) {
      console.warn('Error reading stored blogs:', e);
    }

    // First time: seed localStorage with initial static posts
    try {
      localStorage.setItem(STORAGE_KEYS.BLOGS, JSON.stringify(this.initialPosts));
    } catch (e) {
      console.warn('Could not seed blogs to localStorage:', e);
    }

    return [...this.initialPosts].sort((a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime());
  }

  /**
   * Get single blog post by slug
   */
  getPostBySlug(slug: string): BlogPost | undefined {
    const cleanSlug = slug.toLowerCase().trim().replace(/\/+$/, '');
    const posts = this.getPosts();
    return posts.find(p => p.slug.toLowerCase().trim() === cleanSlug);
  }

  /**
   * Get list of unique categories
   */
  getCategories(): string[] {
    const posts = this.getPosts();
    const set = new Set<string>();
    posts.forEach(p => {
      if (p.category) set.add(p.category.trim());
    });
    return Array.from(set);
  }

  /**
   * Save (create or update) a blog post
   */
  savePost(post: BlogPost): { success: boolean; post?: BlogPost; error?: string } {
    if (!post.title || !post.title.trim()) {
      return { success: false, error: 'Blog title is required.' };
    }

    const slug = post.slug ? post.slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : this.generateSlug(post.title);
    if (!slug) {
      return { success: false, error: 'A valid slug could not be generated from the title.' };
    }

    const currentPosts = this.getPosts();
    const existingIndex = currentPosts.findIndex(p => p.slug === slug);

    // Format content into string array if passed as string
    let formattedContent: string[] = [];
    if (Array.isArray(post.content)) {
      formattedContent = post.content.filter(c => c && c.trim().length > 0);
    } else if (typeof post.content === 'string') {
      formattedContent = (post.content as string)
        .split('\n\n')
        .map(p => p.trim())
        .filter(p => p.length > 0);
    }

    // Default reading time estimation if empty
    const wordCount = (formattedContent.join(' ') + ' ' + (post.excerpt || '')).split(/\s+/).length;
    const estimatedMinutes = Math.max(1, Math.ceil(wordCount / 180));
    const readingTime = post.readingTime || `${estimatedMinutes} min read`;

    const updatedPost: BlogPost = {
      ...post,
      slug,
      title: post.title.trim(),
      seoTitle: post.seoTitle?.trim() || `${post.title.trim()} | TIBRA NATURALS Blog`,
      metaDescription: post.metaDescription?.trim() || post.excerpt?.trim() || post.title.trim(),
      category: post.category?.trim() || 'Botanical Wellness',
      author: post.author?.trim() || 'TIBRA NATURALS Botanical Editorial Team',
      publishDate: post.publishDate || new Date().toISOString().split('T')[0],
      modifiedDate: new Date().toISOString().split('T')[0],
      readingTime,
      excerpt: post.excerpt?.trim() || (formattedContent[0] ? formattedContent[0].slice(0, 180) + '...' : ''),
      content: formattedContent.length > 0 ? formattedContent : ['Content coming soon.'],
      keyTakeaways: post.keyTakeaways || []
    };

    let updatedList: BlogPost[];
    if (existingIndex >= 0) {
      updatedList = [...currentPosts];
      updatedList[existingIndex] = updatedPost;
    } else {
      updatedList = [updatedPost, ...currentPosts];
    }

    try {
      localStorage.setItem(STORAGE_KEYS.BLOGS, JSON.stringify(updatedList));
      this.dispatchUpdateEvent();
      this.syncToServer(updatedPost, existingIndex >= 0 ? 'PUT' : 'POST').catch(() => {});
      return { success: true, post: updatedPost };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Could not save post to storage.' };
    }
  }

  /**
   * Delete a blog post by slug
   */
  deletePost(slug: string): boolean {
    const current = this.getPosts();
    const filtered = current.filter(p => p.slug !== slug);
    try {
      localStorage.setItem(STORAGE_KEYS.BLOGS, JSON.stringify(filtered));
      this.dispatchUpdateEvent();
      this.syncDeleteToServer(slug).catch(() => {});
      return true;
    } catch (e) {
      console.warn('Could not delete blog post:', e);
      return false;
    }
  }

  generateSlug(title: string): string {
    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private dispatchUpdateEvent() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tibra_blogs_updated'));
    }
  }

  /**
   * Sync single blog to server API (best-effort)
   */
  private getAdminCsrfHeaders(extra: Record<string, string> = {}): Record<string, string> {
    if (typeof document === 'undefined') return extra;
    const match = document.cookie.match(/(?:^|;\s*)tibra_csrf_token=([^;]+)/);
    const csrf = match ? decodeURIComponent(match[1]) : null;
    return {
      ...extra,
      ...(csrf ? { 'x-csrf-token': csrf } : {})
    };
  }

  private async syncToServer(post: BlogPost, method: 'POST' | 'PUT') {
    try {
      await fetch('/api/blogs', {
        method,
        credentials: 'include',
        headers: this.getAdminCsrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(post)
      });
    } catch (err) {
      // LocalStorage already has the authoritative local update
    }
  }

  private async syncDeleteToServer(slug: string) {
    try {
      await fetch(`/api/blogs?slug=${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: this.getAdminCsrfHeaders()
      });
    } catch (err) {
      // Fallback
    }
  }

  /**
   * Sync blogs from server API if connected to PostgreSQL
   */
  async fetchBlogsFromServer(): Promise<BlogPost[] | null> {
    try {
      const res = await fetch('/api/blogs');
      if (!res.ok) return null;
      const data = await res.json();
      if (data.success && Array.isArray(data.posts) && data.posts.length > 0) {
        // Merge with existing
        const local = this.getPosts();
        const mergedMap = new Map<string, BlogPost>();
        local.forEach(p => mergedMap.set(p.slug, p));
        data.posts.forEach((p: BlogPost) => mergedMap.set(p.slug, p));
        const merged = Array.from(mergedMap.values());
        localStorage.setItem(STORAGE_KEYS.BLOGS, JSON.stringify(merged));
        this.dispatchUpdateEvent();
        return merged;
      }
    } catch (e) {
      // Offline or local
    }
    return null;
  }
}

export const blogService = new BlogService();

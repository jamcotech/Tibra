import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ScreenHorizontalScrollbarProps {
  targetRef: React.RefObject<HTMLDivElement | null>;
  step?: number;
}

export const ScreenHorizontalScrollbar: React.FC<ScreenHorizontalScrollbarProps> = ({
  targetRef,
  step = 250
}) => {
  const proxyScrollRef = useRef<HTMLDivElement | null>(null);
  const isSyncingRef = useRef(false);
  const [scrollWidth, setScrollWidth] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    const measure = () => {
      const sw = el.scrollWidth;
      const cw = el.clientWidth;
      const overflow = sw > cw + 4;
      setScrollWidth(sw);
      setHasOverflow(overflow);
      setCanScrollLeft(el.scrollLeft > 2);
      setCanScrollRight(el.scrollLeft < sw - cw - 4);

      if (proxyScrollRef.current && !isSyncingRef.current) {
        proxyScrollRef.current.scrollLeft = el.scrollLeft;
      }
    };

    measure();

    const resizeObserver = new ResizeObserver(() => {
      measure();
    });
    resizeObserver.observe(el);

    const handleTargetScroll = () => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      if (proxyScrollRef.current) {
        proxyScrollRef.current.scrollLeft = el.scrollLeft;
      }
      setCanScrollLeft(el.scrollLeft > 2);
      setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
      requestAnimationFrame(() => {
        isSyncingRef.current = false;
      });
    };

    el.addEventListener('scroll', handleTargetScroll, { passive: true });
    window.addEventListener('resize', measure);

    const mutationObserver = new MutationObserver(() => {
      measure();
    });
    mutationObserver.observe(el, { childList: true, subtree: true });

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      el.removeEventListener('scroll', handleTargetScroll);
      window.removeEventListener('resize', measure);
    };
  }, [targetRef]);

  const handleProxyScroll = () => {
    if (isSyncingRef.current) return;
    const target = targetRef.current;
    const proxy = proxyScrollRef.current;
    if (!target || !proxy) return;

    isSyncingRef.current = true;
    target.scrollLeft = proxy.scrollLeft;
    setCanScrollLeft(target.scrollLeft > 2);
    setCanScrollRight(target.scrollLeft < target.scrollWidth - target.clientWidth - 4);
    requestAnimationFrame(() => {
      isSyncingRef.current = false;
    });
  };

  const scrollByAmount = (delta: number) => {
    const target = targetRef.current;
    if (!target) return;
    target.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (!hasOverflow) return null;

  return (
    <div
      className="fixed bottom-0 left-0 lg:left-64 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-zinc-200/90 px-3 py-1 flex items-center gap-2 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] select-none transition-all duration-150"
      role="region"
      aria-label="Screen Horizontal Scrollbar Navigation"
    >
      <button
        type="button"
        onClick={() => scrollByAmount(-step)}
        disabled={!canScrollLeft}
        className={`p-1 rounded-md border transition flex items-center justify-center shrink-0 ${
          canScrollLeft
            ? 'border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 cursor-pointer shadow-2xs hover:text-[#748C48]'
            : 'border-zinc-200 bg-zinc-100/60 text-zinc-300 cursor-not-allowed'
        }`}
        title="Scroll Left"
        aria-label="Scroll table left"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      <div
        ref={proxyScrollRef}
        onScroll={handleProxyScroll}
        className="flex-1 overflow-x-auto h-3 custom-horizontal-scrollbar cursor-pointer"
        title="Drag or click to scroll table horizontally"
      >
        <div style={{ width: `${scrollWidth}px`, height: '1px' }} />
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(step)}
        disabled={!canScrollRight}
        className={`p-1 rounded-md border transition flex items-center justify-center shrink-0 ${
          canScrollRight
            ? 'border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 cursor-pointer shadow-2xs hover:text-[#748C48]'
            : 'border-zinc-200 bg-zinc-100/60 text-zinc-300 cursor-not-allowed'
        }`}
        title="Scroll Right"
        aria-label="Scroll table right"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

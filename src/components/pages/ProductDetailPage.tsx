import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Droplets,
  Leaf,
  ChevronRight,
  ShoppingCart,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { storeService } from '../../services/storeService';
import BRAND_CONFIG from '../../config/brandConfig';
import { SeoHead } from '../SeoHead';
import { analyticsService } from '../../services/analyticsService';
import { metaPixelService } from '../../services/metaPixelService';

interface ProductDetailPageProps {
  onOpenOrderModal?: () => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = () => {
  const { addToCart, quickBuyNow } = useShop();
  const pricing = storeService.getPricingConfig();
  const [selectedTier, setSelectedTier] = useState<1 | 2 | 3>(1);
  const [quantity, setQuantity] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'overview' | 'ingredients' | 'usage' | 'faq'>('overview');

  const product = BRAND_CONFIG.mainProduct;
  const storeProd = storeService.getProducts().find(p => p.id === 'tibra-natural-joint-oil-30ml') || {
    id: 'tibra-natural-joint-oil-30ml',
    name: pricing.singleBottle.name || product.title,
    price: pricing.singleBottle.packagePrice || product.price,
    originalPrice: pricing.singleBottle.originalPrice || product.originalPrice,
    image: product.image,
  };

  const duoProd = storeService.getProducts().find(p => p.id === 'tibra-natural-joint-oil-bundle-2') || {
    id: 'tibra-natural-joint-oil-bundle-2',
    name: pricing.twoBottleCombo.name || 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
    price: pricing.twoBottleCombo.packagePrice || product.duoPrice,
    originalPrice: pricing.twoBottleCombo.originalPrice || product.duoOriginalPrice,
    image: product.boxImage,
  };

  const familyProd = storeService.getProducts().find(p => p.id === 'tibra-natural-joint-oil-family-pack') || {
    id: 'tibra-natural-joint-oil-family-pack',
    name: pricing.threeBottleFamily.name || 'TIBRA NATURALS Complete Family Care (Pack of 3)',
    price: pricing.threeBottleFamily.packagePrice || 3600,
    originalPrice: pricing.threeBottleFamily.originalPrice || 5970,
    image: product.boxImage,
  };

  const activePackage = selectedTier === 1 ? storeProd : selectedTier === 2 ? duoProd : familyProd;
  const currentBasePrice = selectedTier === 1
    ? pricing.singleBottle.packagePrice
    : selectedTier === 2
    ? pricing.twoBottleCombo.packagePrice
    : pricing.threeBottleFamily.packagePrice;
  const currentRegularBase = selectedTier === 1
    ? pricing.singleBottle.originalPrice
    : selectedTier === 2
    ? pricing.twoBottleCombo.originalPrice
    : pricing.threeBottleFamily.originalPrice;

  const currentPrice = currentBasePrice * quantity;
  const currentRegular = currentRegularBase * quantity;
  const currentDiscount = currentRegular - currentPrice;
  const currentPercent = Math.round((currentDiscount / currentRegular) * 100);

  useEffect(() => {
    analyticsService.trackViewItem({
      item_id: activePackage.id,
      item_name: activePackage.name,
      price: activePackage.price,
      quantity: 1,
      item_brand: BRAND_CONFIG.brandName,
      item_category: 'Herbal Massage Oils',
    });
    metaPixelService.trackViewContent({
      id: activePackage.id,
      name: activePackage.name,
      price: activePackage.price,
    });
  }, [activePackage.id]);

  const productSchema = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    image: [
      `https://www.tibranaturals.com${product.boxImage}`,
      `https://www.tibranaturals.com${product.image}`
    ],
    description: 'Authentic 100% natural herbal blend formulated with Turmeric, Ginger, Wintergreen, Eucalyptus and Boswellia for active mobility and soothing joint massage.',
    sku: product.sku,
    mpn: 'TN-30ML',
    brand: {
      '@type': 'Brand',
      name: BRAND_CONFIG.brandName
    },
    category: product.category,
    offers: [
      {
        '@type': 'Offer',
        priceCurrency: 'PKR',
        price: pricing.singleBottle.packagePrice.toString(),
        priceValidUntil: '2027-12-31',
        itemCondition: 'https://schema.org/NewCondition',
        availability: 'https://schema.org/InStock',
        name: 'Single Bottle (30ml)',
        url: 'https://www.tibranaturals.com/products/pain-relief-oil/',
        seller: {
          '@type': 'Organization',
          name: BRAND_CONFIG.brandName
        }
      },
      {
        '@type': 'Offer',
        priceCurrency: 'PKR',
        price: pricing.twoBottleCombo.packagePrice.toString(),
        priceValidUntil: '2027-12-31',
        itemCondition: 'https://schema.org/NewCondition',
        availability: 'https://schema.org/InStock',
        name: 'Duo Pack (2 Bottles - 60ml Total)',
        url: 'https://www.tibranaturals.com/products/pain-relief-oil/',
        seller: {
          '@type': 'Organization',
          name: BRAND_CONFIG.brandName
        }
      },
      {
        '@type': 'Offer',
        priceCurrency: 'PKR',
        price: pricing.threeBottleFamily.packagePrice.toString(),
        priceValidUntil: '2027-12-31',
        itemCondition: 'https://schema.org/NewCondition',
        availability: 'https://schema.org/InStock',
        name: 'Complete Family Care (3 Bottles - 90ml Total)',
        url: 'https://www.tibranaturals.com/products/pain-relief-oil/',
        seller: {
          '@type': 'Organization',
          name: BRAND_CONFIG.brandName
        }
      }
    ]
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://www.tibranaturals.com/'
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Products',
        item: 'https://www.tibranaturals.com/products/'
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Pain Relief Oil',
        item: 'https://www.tibranaturals.com/products/pain-relief-oil/'
      }
    ]
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] pt-24 sm:pt-28 pb-20">
      <SeoHead
        title="TIBRA NATURALS Pain Relief Oil | Herbal Massage Oil 30ml Pakistan"
        description="Buy authentic TIBRA NATURALS Pain Relief Oil (30ml). Offer Live: Buy 1 Get 1 Free at Rs. 2,600 with Free Cash on Delivery across Pakistan."
        canonicalPath="/products/pain-relief-oil/"
        ogType="product"
        schema={[productSchema, breadcrumbSchema]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-2 text-xs text-botanical-600 mb-6 font-medium" aria-label="Breadcrumb">
          <a href="/" className="hover:text-botanical-950 transition-colors">Home</a>
          <ChevronRight className="w-3.5 h-3.5 text-botanical-400" />
          <span className="text-botanical-400">Products</span>
          <ChevronRight className="w-3.5 h-3.5 text-botanical-400" />
          <span className="text-botanical-950 font-bold" aria-current="page">Pain Relief Oil</span>
        </nav>

        {/* Product Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-start">
          
          {/* Left Column: Visual Showcase */}
          <div className="lg:col-span-6 space-y-4">
            <div className="relative rounded-3xl overflow-hidden bg-cream-100/60 border border-cream-200 p-8 flex items-center justify-center shadow-luxury aspect-square min-h-[320px] sm:min-h-[384px]">
              <img
                src={selectedTier >= 2 ? product.boxImage : product.image}
                alt="TIBRA NATURALS Pain Relief Oil 30ml amber glass dropper bottle with green herbal label"
                width={384}
                height={384}
                className="w-full max-w-[384px] h-auto aspect-square object-contain drop-shadow-xl transition-all duration-300 hover:scale-105"
                fetchPriority="high"
              />
              <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#748C48] text-white text-[11px] font-bold uppercase tracking-wider shadow-xs">
                {selectedTier === 1
                  ? 'Offer Live: Buy 1 Get 1 Free'
                  : selectedTier === 2
                  ? 'Duo Pack (60 ML)'
                  : 'Family Pack (90 ML)'}
              </span>
            </div>

            {/* Package Selection */}
            <div className={`grid grid-cols-1 ${
              [
                pricing.singleBottle.enabled !== false,
                pricing.twoBottleCombo.enabled !== false,
                pricing.threeBottleFamily.enabled !== false,
              ].filter(Boolean).length >= 3
                ? 'sm:grid-cols-3'
                : [
                    pricing.singleBottle.enabled !== false,
                    pricing.twoBottleCombo.enabled !== false,
                    pricing.threeBottleFamily.enabled !== false,
                  ].filter(Boolean).length === 2
                ? 'sm:grid-cols-2'
                : 'sm:grid-cols-1'
            } gap-2.5`}>
              {/* Option 1: Single Bottle / Buy 1 Get 1 Free Offer */}
              {pricing.singleBottle.enabled !== false && (
              <button
                type="button"
                onClick={() => setSelectedTier(1)}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                  selectedTier === 1
                    ? 'border-[#748C48] bg-white ring-2 ring-[#748C48]/20 shadow-xs'
                    : 'border-cream-200 bg-white/50 hover:bg-white'
                }`}
              >
                <span className="absolute -top-2 right-2 bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase">
                  Offer Live • B1G1
                </span>
                <div className="flex items-center gap-2 mb-1.5">
                  <img src={product.image} alt="Buy 1 Get 1 Free 30ml" width={32} height={32} loading="lazy" className="w-8 h-8 object-contain" />
                  <div>
                    <p className="text-xs font-bold text-botanical-950">Buy 1 Get 1 Free</p>
                    <span className="text-[10px] text-botanical-500">30 ML + 30 ML Free</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#748C48] font-bold">Rs. {pricing.singleBottle.packagePrice.toLocaleString()}</p>
                  <p className="text-[10px] text-stone-400 line-through">Rs. {pricing.singleBottle.originalPrice.toLocaleString()}</p>
                </div>
              </button>
              )}

              {/* Option 2: Duo Pack (Hidden when deactivated in Admin) */}
              {pricing.twoBottleCombo.enabled !== false && (
              <button
                type="button"
                onClick={() => setSelectedTier(2)}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                  selectedTier === 2
                    ? 'border-[#748C48] bg-white ring-2 ring-[#748C48]/20 shadow-xs'
                    : 'border-cream-200 bg-white/50 hover:bg-white'
                }`}
              >
                <span className="absolute -top-2 right-2 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase">
                  Save 35%
                </span>
                <div className="flex items-center gap-2 mb-1.5">
                  <img src={product.boxImage} alt="Duo Pack Box" width={32} height={32} loading="lazy" className="w-8 h-8 object-contain" />
                  <div>
                    <p className="text-xs font-bold text-botanical-950">Duo Pack</p>
                    <span className="text-[10px] text-botanical-500">2 x 30 ML</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#748C48] font-bold">Rs. {pricing.twoBottleCombo.packagePrice.toLocaleString()}</p>
                  <p className="text-[10px] text-stone-400 line-through">Rs. {pricing.twoBottleCombo.originalPrice.toLocaleString()}</p>
                </div>
              </button>
              )}

              {/* Option 3: Family Pack */}
              {pricing.threeBottleFamily.enabled !== false && (
              <button
                type="button"
                onClick={() => setSelectedTier(3)}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                  selectedTier === 3
                    ? 'border-[#748C48] bg-white ring-2 ring-[#748C48]/20 shadow-xs'
                    : 'border-cream-200 bg-white/50 hover:bg-white'
                }`}
              >
                <span className="absolute -top-2 right-2 bg-[#748C48] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase">
                  Best Value
                </span>
                <div className="flex items-center gap-2 mb-1.5">
                  <img src={product.boxImage} alt="Family Pack Box" width={32} height={32} loading="lazy" className="w-8 h-8 object-contain" />
                  <div>
                    <p className="text-xs font-bold text-botanical-950">Family Pack</p>
                    <span className="text-[10px] text-botanical-500">3 x 30 ML</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#748C48] font-bold">Rs. {pricing.threeBottleFamily.packagePrice.toLocaleString()}</p>
                  <p className="text-[10px] text-stone-400 line-through">Rs. {pricing.threeBottleFamily.originalPrice.toLocaleString()}</p>
                </div>
              </button>
              )}
            </div>
          </div>

          {/* Right Column: Title, Formulation & Purchasing */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-botanical-100 text-botanical-800 text-[11px] font-semibold uppercase tracking-wider mb-2">
                <Leaf className="w-3.5 h-3.5 text-[#748C48]" />
                <span>Botanical Wellness Formula</span>
              </div>
              
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-serif font-bold text-botanical-950 tracking-tight leading-tight">
                TIBRA NATURALS Pain Relief Oil – 30ml
              </h1>
              
              <p className="text-xs sm:text-sm text-botanical-700 mt-2 leading-relaxed">
                A soothing, 100% natural botanical topical oil specially formulated with pure Turmeric, Ginger, Wintergreen, Eucalyptus and Frankincense to support everyday joint and muscle comfort during active living.
              </p>
            </div>

            {/* Live Pricing Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-cream-200 shadow-sm space-y-3">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-bold font-mono text-[#748C48]">
                  Rs. {currentPrice.toLocaleString()}
                </span>
                <span className="text-sm font-mono text-stone-400 line-through">
                  Rs. {currentRegular.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                  Save {currentPercent}% (Flat Rs. {currentDiscount.toLocaleString()} OFF)
                </span>
              </div>

              {selectedTier === 1 && (
                <p className="text-xs text-botanical-700 font-medium">
                  Standard delivery fee: <strong>Rs. {pricing.standardDeliveryFee}</strong>. Order 2 bottles or more for <strong>FREE Delivery</strong>!
                </p>
              )}
              {selectedTier === 2 && (
                <p className="text-xs text-emerald-800 font-medium">
                  🎉 Duo Pack Selected: <strong>Rs. {(pricing.twoBottleCombo.packagePrice / 2).toLocaleString()} per bottle</strong> + <strong>FREE Delivery Nationwide</strong>!
                </p>
              )}
              {selectedTier === 3 && (
                <p className="text-xs text-emerald-800 font-medium">
                  🌟 Family Pack Selected: <strong>Rs. {(pricing.threeBottleFamily.packagePrice / 3).toLocaleString()} per bottle</strong> + <strong>FREE Delivery Nationwide</strong>!
                </p>
              )}

              {/* Quantity Stepper */}
              <div className="flex items-center gap-4 pt-2 border-t border-cream-100">
                <span className="text-xs font-bold text-botanical-900">Package Quantity:</span>
                <div className="inline-flex items-center border border-cream-300 rounded-lg bg-[#FAF8F5] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="px-3 py-1.5 text-sm font-bold text-botanical-800 hover:bg-cream-200 transition-colors cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span className="px-4 py-1.5 text-xs font-bold text-botanical-950 font-mono">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity(quantity + 1)}
                    className="px-3 py-1.5 text-sm font-bold text-botanical-800 hover:bg-cream-200 transition-colors cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
                <span className="text-xs text-botanical-600">
                  Total Payable: <strong className="text-botanical-950 font-mono">Rs. {currentPrice.toLocaleString()}</strong>
                </span>
              </div>

              {/* Action Buttons: Unified Order Integration */}
              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => quickBuyNow(activePackage as any, quantity)}
                  className="flex-1 py-3 px-6 rounded-full text-xs font-bold tracking-wider uppercase bg-[#748C48] hover:bg-[#5F7339] text-white shadow-md shadow-[#748C48]/30 flex items-center justify-center gap-2 cursor-pointer transition-all hover:-translate-y-0.5"
                >
                  <ShoppingCart className="w-4 h-4 text-white" />
                  <span>Order Now (Cash on Delivery)</span>
                </button>
                <button
                  type="button"
                  onClick={() => addToCart(activePackage as any, quantity)}
                  className="py-3 px-6 rounded-full text-xs font-bold tracking-wider uppercase bg-white text-botanical-950 border border-[#748C48]/40 hover:border-[#748C48] hover:bg-cream-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 text-[#748C48]" />
                  <span>Add to Cart</span>
                </button>
              </div>
            </div>

            {/* Quick Guarantees Strip */}
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-botanical-800 font-medium pt-2">
              <div className="p-2.5 rounded-xl bg-white border border-cream-200 flex flex-col items-center gap-1">
                <Truck className="w-4 h-4 text-[#748C48]" />
                <span>Nationwide COD</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-cream-200 flex flex-col items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-[#748C48]" />
                <span>100% Authentic Blend</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-cream-200 flex flex-col items-center gap-1">
                <Droplets className="w-4 h-4 text-[#748C48]" />
                <span>30 ML Amber Dropper</span>
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Information Tabs */}
        <div className="mt-16 bg-white rounded-3xl border border-cream-200 shadow-luxury p-6 sm:p-10">
          <h2 className="sr-only">Detailed Product Overview, Ingredients, and Frequently Asked Questions</h2>
          <div className="flex items-center gap-4 border-b border-cream-200 pb-4 overflow-x-auto">
            {[
              { id: 'overview', label: 'Product Overview' },
              { id: 'ingredients', label: 'Verified Ingredients' },
              { id: 'usage', label: 'Directions & Ritual' },
              { id: 'faq', label: 'Questions & Answers' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`pb-2 px-1 text-xs sm:text-sm font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  activeTab === tab.id
                    ? 'border-[#748C48] text-[#748C48]'
                    : 'border-transparent text-botanical-600 hover:text-botanical-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="pt-6 text-xs sm:text-sm text-botanical-800 leading-relaxed space-y-4">
            {activeTab === 'overview' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="font-serif font-bold text-lg text-botanical-950">
                  Targeted Botanical Comfort for Joints and Muscles
                </h3>
                <p>
                  <strong>TIBRA NATURALS Pain Relief Oil</strong> is formulated for those who value natural mobility and plant-based physical care. Engineered through gentle cold-maceration of authentic rhizomes and pure foliage distillations, it delivers quick warmth and effortless glide across weight-bearing joints.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-[#FAF8F5] border border-cream-200">
                    <p className="font-bold text-botanical-950">Key Botanical Actives:</p>
                    <p className="text-xs text-botanical-700 mt-1">Turmeric Root, Ginger Extract, Wintergreen, Eucalyptus, Boswellia Serrata.</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FAF8F5] border border-cream-200">
                    <p className="font-bold text-botanical-950">Packaging Specification:</p>
                    <p className="text-xs text-botanical-700 mt-1">30 ML / 1.01 FL OZ pharmaceutical amber glass with sealed dropper collar.</p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'ingredients' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="font-serif font-bold text-lg text-botanical-950">
                  100% Herbal Ingredients Transparency
                </h3>
                <p>
                  We believe complete ingredient transparency is essential in wellness. Every bottle of TIBRA NATURALS Pain Relief Oil contains only authentic botanical extracts:
                </p>
                <ul className="space-y-2 list-disc pl-5">
                  <li><strong>Curcuma Longa (Turmeric Root):</strong> Traditional golden rhizome celebrated for its soothing properties.</li>
                  <li><strong>Zingiber Officinale (Ginger Root):</strong> Natural heating agent that stimulates topical microcirculation.</li>
                  <li><strong>Wintergreen (Gaultheria Procumbens):</strong> Contains natural methyl salicylate for deep cooling sensations.</li>
                  <li><strong>Eucalyptus Globulus Leaf Oil:</strong> Refreshing aromatic oil that relaxes tension.</li>
                  <li><strong>Boswellia Serrata (Frankincense Resin):</strong> Ancient tree resin supporting flexibility and joint cushion feel.</li>
                  <li><strong>Pure Botanical Carrier Base:</strong> Lightweight plant oils that absorb without stickiness.</li>
                </ul>
              </div>
            )}

            {activeTab === 'usage' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="font-serif font-bold text-lg text-botanical-950">
                  Directions for Daily Ritual
                </h3>
                <ol className="space-y-2 list-decimal pl-5">
                  <li><strong>Dispense:</strong> Place 3 to 5 warm drops directly onto the clean, dry skin of the targeted area (knees, shoulder, neck, or lower back).</li>
                  <li><strong>Massage:</strong> Gently massage in slow, firm circular motions for 2 to 3 minutes until completely absorbed.</li>
                  <li><strong>Frequency:</strong> Apply twice daily — once in the morning before activity and once at bedtime for overnight relaxation.</li>
                </ol>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  <strong>Precautions:</strong> For external topical use only. Avoid contact with eyes, broken skin, or mucous membranes. Perform a 24-hour patch test before first use.
                </div>
              </div>
            )}

            {activeTab === 'faq' && (
              <div className="space-y-4 max-w-3xl">
                <div className="space-y-2">
                  <h4 className="font-bold text-botanical-950">Is this suitable for everyday use?</h4>
                  <p className="text-xs text-botanical-700">Yes, it is designed for continuous daily mobility rituals for adults of all activity levels.</p>
                </div>
                <div className="space-y-2 border-t border-cream-100 pt-3">
                  <h4 className="font-bold text-botanical-950">How many days does one 30 ML bottle last?</h4>
                  <p className="text-xs text-botanical-700">With 3 to 5 drops used twice daily on a targeted joint or muscle area, one 30 ML bottle lasts approximately 30 days of continuous application.</p>
                </div>
                <div className="space-y-2 border-t border-cream-100 pt-3">
                  <h4 className="font-bold text-botanical-950">Can I use it on multiple joints (e.g. knees and lower back)?</h4>
                  <p className="text-xs text-botanical-700">Yes. Dispense 3 to 4 drops for each joint area. Customers managing multiple stiffness zones often select the Duo Pack (2 Bottles - 60 ML) to maintain a complete 60-day morning and evening routine.</p>
                </div>
                <div className="space-y-2 border-t border-cream-100 pt-3">
                  <h4 className="font-bold text-botanical-950">Does it leave clothes greasy or stained?</h4>
                  <p className="text-xs text-botanical-700">No. The lightweight cold-extracted carrier lipids absorb smoothly within 2 to 3 minutes of circular massage, leaving skin hydrated with a silky, non-sticky finish.</p>
                </div>
                <div className="space-y-2 border-t border-cream-100 pt-3">
                  <h4 className="font-bold text-botanical-950">How is delivery handled in Pakistan?</h4>
                  <p className="text-xs text-botanical-700">We ship via express courier with Cash on Delivery nationwide. Flat shipping is Rs. 200, typically arriving within 2 to 4 business days.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Quality & Trust Assurance Guarantee */}
        <section className="mt-12 p-8 rounded-3xl bg-white border border-cream-200 shadow-sm">
          <div className="text-center max-w-2xl mx-auto mb-8 space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#748C48] font-bold">Purity Commitment</span>
            <h2 className="font-serif font-bold text-xl sm:text-2xl text-botanical-950">
              The TIBRA NATURALS Quality Guarantee
            </h2>
            <p className="text-xs text-botanical-700">
              Every drop is created with reverence for botanical authenticity and physical well-being.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-1">
              <span className="font-serif font-bold text-sm text-botanical-950 block">100% Herbal Actives</span>
              <span className="text-[11px] text-botanical-600 block">Pure roots and essential foliage oils</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-1">
              <span className="font-serif font-bold text-sm text-botanical-950 block">Cold-Macerated</span>
              <span className="text-[11px] text-botanical-600 block">Preserves heat-sensitive phytonutrients</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-1">
              <span className="font-serif font-bold text-sm text-botanical-950 block">UV Amber Glass</span>
              <span className="text-[11px] text-botanical-600 block">Shields terpenes from light oxidation</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-1">
              <span className="font-serif font-bold text-sm text-botanical-950 block">Zero Synthetics</span>
              <span className="text-[11px] text-botanical-600 block">No mineral oils, parabens, or artificial dyes</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ProductDetailPage;

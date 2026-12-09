import React from 'react';
import {
  Package,
  ShieldCheck,
  Sparkles,
  Droplets,
  SunDim,
  Pipette,
  Leaf,
  Layers,
  HeartPulse
} from 'lucide-react';

export const PackagingShowcaseSection: React.FC = () => {

  const specs = [
    { label: 'Brand', value: 'TIBRA NATURALS — The Herbal Store', icon: ShieldCheck },
    { label: 'Product Name', value: 'TIBRA NATURALS Pain Relief Oil', icon: Package },
    { label: 'Net Volume', value: '30 ML (1.01 FL. OZ)', icon: Droplets },
    { label: 'Bottle Type', value: 'Amber Glass with UV Defense', icon: SunDim },
    { label: 'Closure Mechanism', value: 'Gold Collar + Rubber Pipette', icon: Pipette },
    { label: 'Secondary Packaging', value: 'Protective Unit Carton', icon: Layers },
    { label: 'Formulation Origin', value: '100% Natural Herbal Blend', icon: Leaf },
    { label: 'Application Mode', value: 'Topical Massage Oil', icon: HeartPulse },
  ];

  return (
    <section id="packaging" className="relative py-12 sm:py-16 md:py-20 lg:py-28 bg-[#FAF8F5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-14 space-y-2.5 sm:space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-botanical-100 text-botanical-800 text-[11px] font-semibold uppercase tracking-wider border border-botanical-200/80 shadow-xs">
            <Package className="w-3.5 h-3.5 text-botanical-600 stroke-[1.75]" />
            <span>Bottle & Packaging Showcase</span>
          </div>
          <h2 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-serif font-bold text-botanical-950">
            Uncompromising Presentation.
            <span className="block text-botanical-600 font-serif italic font-normal">
              Official Box & 30 ML Bottle.
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-botanical-800/80 leading-relaxed">
            Designed for durability, extract freshness, and effortless daily handling. Studio presentation of the genuine TIBRA NATURALS Pain Relief Oil set.
          </p>
        </div>

        {/* Dual Showcase Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          
          {/* Left Column: Authentic Studio Photography Mockup */}
          <div className="lg:col-span-7 relative">
            <div className="relative rounded-3xl overflow-hidden border border-cream-200 shadow-luxury bg-cream-100/50 group">
              <picture>
                <source srcSet="/assets/packaging-showcase-003.webp" type="image/webp" />
                <img
                  src="/assets/packaging-showcase-003.png"
                  alt="TIBRA NATURALS Pain Relief Oil Official Bottle and Box Packaging Showcase"
                  width={670}
                  height={500}
                  loading="lazy"
                  className="w-full h-auto object-cover group-hover:scale-102 transition-transform duration-700"
                />
              </picture>
              
              {/* Floating Verified Badge */}
              <div className="absolute top-4 left-4 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-botanical-950/85 text-cream-50 backdrop-blur-md border border-white/20 text-[11px] font-medium shadow-lg">
                <ShieldCheck className="w-4 h-4 text-gold-light" />
                <span>Genuine Brand Packaging</span>
              </div>

              {/* Bottom Caption Overlay */}
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-botanical-950/80 via-botanical-950/40 to-transparent p-6 text-cream-50">
                <p className="font-serif text-base font-bold">TIBRA NATURALS Pain Relief Oil (30 ML)</p>
                <p className="text-xs text-cream-200">Matching unit carton with comprehensive anatomical usage guides</p>
              </div>
            </div>
          </div>

          {/* Right Column: Packaging Details & Specifications */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-widest text-gold-dark font-semibold flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-gold" />
                Official Specifications
              </span>
              <h3 className="text-lg sm:text-xl md:text-2xl font-serif font-bold text-botanical-950">
                Crafted for Botanical Integrity
              </h3>
              <p className="text-xs sm:text-sm text-botanical-800/80 leading-relaxed">
                From the amber bottle wall thickness to the gold-anodized dropper finish, every specification serves to protect the natural herbal blend from degradation.
              </p>
            </div>

            {/* Spec Table with Dedicated Icons */}
            <div className="bg-white rounded-2xl border border-cream-200 shadow-sm overflow-hidden divide-y divide-cream-100">
              {specs.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div key={idx} className="flex items-center justify-between px-4 py-2.5 text-[11px] hover:bg-cream-50/70 transition-colors">
                    <span className="font-mono text-botanical-600 uppercase tracking-wider flex items-center gap-2.5">
                      <Icon className="w-3.5 h-3.5 text-botanical-500 shrink-0 stroke-[1.75]" />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-semibold text-botanical-950 text-right">
                      {item.value}
                    </span>
                  </div>
                );
              })}
            </div>

          </div>

        </div>

      </div>
    </section>
  );
};

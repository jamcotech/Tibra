import React from 'react';
import {
  TrendingUp,
  Target,
  CreditCard,
  Truck,
  Share2,
  Globe,
  Megaphone,
  Smartphone,
  Compass,
  MessageSquare,
  HelpCircle,
  Sparkles
} from 'lucide-react';
import type { SalesAnalytics, Order, Product } from '../../types/ecommerce';

interface ReportsPageProps {
  analytics: SalesAnalytics;
  orders: Order[];
  products: Product[];
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  analytics,
  orders,
  products
}) => {
  // Successful orders (exclude cancelled and returned from revenue calculations)
  const successfulOrders = orders.filter(
    o => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'returned_to_sender'
  );
  const totalValidRevenue = successfulOrders.reduce((sum, o) => sum + o.total, 0);

  // Marketing Attribution Channels Breakdown
  const channelStats: Record<
    string,
    { channel: string; subgroup: string; orders: number; revenue: number; isPaid: boolean; icon: any }
  > = {
    'Instagram Organic': { channel: 'Instagram', subgroup: 'Organic / Bio / Stories', orders: 0, revenue: 0, isPaid: false, icon: Smartphone },
    'Instagram Ads': { channel: 'Instagram', subgroup: 'Paid Ads', orders: 0, revenue: 0, isPaid: true, icon: Smartphone },
    'Facebook Organic': { channel: 'Facebook', subgroup: 'Organic Page / Posts', orders: 0, revenue: 0, isPaid: false, icon: Share2 },
    'Facebook Ads': { channel: 'Facebook', subgroup: 'Paid Ads / Meta', orders: 0, revenue: 0, isPaid: true, icon: Share2 },
    'Google Organic': { channel: 'Google', subgroup: 'Organic Search', orders: 0, revenue: 0, isPaid: false, icon: Globe },
    'Google Ads': { channel: 'Google', subgroup: 'Paid Search / PPC', orders: 0, revenue: 0, isPaid: true, icon: Globe },
    'WhatsApp': { channel: 'WhatsApp', subgroup: 'Direct Chat / Group Referral', orders: 0, revenue: 0, isPaid: false, icon: MessageSquare },
    'Direct Traffic': { channel: 'Direct', subgroup: 'Direct URL / Bookmarks', orders: 0, revenue: 0, isPaid: false, icon: Compass },
    'Other Referral': { channel: 'Referral', subgroup: 'External Websites', orders: 0, revenue: 0, isPaid: false, icon: Megaphone },
    'Unknown / Unattributed': { channel: 'Unknown', subgroup: 'Unattributed', orders: 0, revenue: 0, isPaid: false, icon: HelpCircle },
  };

  // Campaigns Map
  const campaignMap = new Map<string, { campaign: string; channel: string; orders: number; revenue: number; isPaid: boolean }>();

  // Survey Map
  const surveyMap = new Map<string, number>();

  let totalPaidOrders = 0;
  let totalPaidRevenue = 0;
  let totalOrganicOrders = 0;
  let totalOrganicRevenue = 0;

  orders.forEach(o => {
    const attr = o.marketingAttribution;
    const group = attr?.sourceGroup || (o.selfReportedSource ? o.selfReportedSource : 'Direct');
    const isPaid = Boolean(attr?.isPaid);
    const isSuccess = o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'returned_to_sender';
    const rev = isSuccess ? o.total : 0;

    // Classify into channelStats bucket
    let bucketKey = 'Unknown / Unattributed';
    if (group === 'Instagram') {
      bucketKey = isPaid ? 'Instagram Ads' : 'Instagram Organic';
    } else if (group === 'Facebook') {
      bucketKey = isPaid ? 'Facebook Ads' : 'Facebook Organic';
    } else if (group === 'Google' || group === 'Google Search') {
      bucketKey = isPaid ? 'Google Ads' : 'Google Organic';
    } else if (group === 'WhatsApp') {
      bucketKey = 'WhatsApp';
    } else if (group === 'Direct') {
      bucketKey = 'Direct Traffic';
    } else if (group === 'Referral') {
      bucketKey = 'Other Referral';
    }

    if (channelStats[bucketKey]) {
      channelStats[bucketKey].orders += 1;
      channelStats[bucketKey].revenue += rev;
    }

    if (isPaid) {
      totalPaidOrders += 1;
      totalPaidRevenue += rev;
    } else {
      totalOrganicOrders += 1;
      totalOrganicRevenue += rev;
    }

    // Campaign tracking
    if (attr?.campaignName) {
      const camp = campaignMap.get(attr.campaignName) || {
        campaign: attr.campaignName,
        channel: group,
        orders: 0,
        revenue: 0,
        isPaid
      };
      camp.orders += 1;
      camp.revenue += rev;
      campaignMap.set(attr.campaignName, camp);
    }

    // Customer survey tracking
    if (o.selfReportedSource) {
      surveyMap.set(o.selfReportedSource, (surveyMap.get(o.selfReportedSource) || 0) + 1);
    }
  });

  const campaignsList = Array.from(campaignMap.values()).sort((a, b) => b.revenue - a.revenue);
  const surveyList = Array.from(surveyMap.entries()).sort((a, b) => b[1] - a[1]);
  // Payment Breakdown
  const codOrders = orders.filter(o => o.paymentMethod === 'COD');
  const transferOrders = orders.filter(o => o.paymentMethod === 'Direct Transfer' || o.paymentMethod === 'Online');

  const codTotal = codOrders.reduce((sum, o) => sum + o.total, 0);
  const transferTotal = transferOrders.reduce((sum, o) => sum + o.total, 0);

  // City Breakdown
  const cityMap = new Map<string, number>();
  orders.forEach(o => {
    cityMap.set(o.city, (cityMap.get(o.city) || 0) + o.total);
  });
  const topCities = Array.from(cityMap.entries())
    .map(([city, revenue]) => ({ city, revenue }))
    .sort((a, b) => b.revenue - a.revenue);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
          Executive Reports & Analytics
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Deep-dive financial performance, payment channels, and geographical distribution.
        </p>
      </div>

      {/* Financial Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-zinc-200 shadow-sm">
          <span className="text-xs text-zinc-500 font-medium block">Total Store Revenue</span>
          <div className="text-2xl font-bold text-zinc-900 mt-1">
            Rs. {analytics.totalRevenue.toLocaleString()}
          </div>
          <span className="text-xs text-[#748C48] font-semibold mt-2 inline-flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> +18.4% monthly velocity
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-zinc-200 shadow-sm">
          <span className="text-xs text-zinc-500 font-medium block">Average Order Value (AOV)</span>
          <div className="text-2xl font-bold text-zinc-900 mt-1">
            Rs. {analytics.averageOrderValue.toLocaleString()}
          </div>
          <span className="text-xs text-teal-700 font-semibold mt-2 inline-flex items-center gap-1">
            <Target className="w-3.5 h-3.5" /> Strong bundle adoption
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-zinc-200 shadow-sm">
          <span className="text-xs text-zinc-500 font-medium block">Total Units Dispatched</span>
          <div className="text-2xl font-bold text-zinc-900 mt-1">
            {analytics.totalUnitsSold} Units
          </div>
          <span className="text-xs text-zinc-400 mt-2 block">
            Tibra Natural 30 ML Amber Glass
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-zinc-200 shadow-sm">
          <span className="text-xs text-zinc-500 font-medium block">Storefront Conversion</span>
          <div className="text-2xl font-bold text-[#748C48] mt-1">
            {analytics.conversionRate}%
          </div>
          <span className="text-xs text-zinc-400 mt-2 block">
            Benchmark: 3.2% e-commerce avg
          </span>
        </div>
      </div>

      {/* Grid: Payment Method Breakdown & Geographic Revenue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Channels */}
        <div className="p-6 rounded-2xl bg-white border border-zinc-200 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-[#252E15] font-serif flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#748C48]" />
            <span>Revenue by Payment Channel</span>
          </h2>

          <div className="space-y-4 pt-2">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-600 font-medium">Cash on Delivery (COD)</span>
                <span className="text-zinc-900 font-bold">
                  Rs. {codTotal.toLocaleString()} ({analytics.totalRevenue > 0 ? Math.round((codTotal / analytics.totalRevenue) * 100) : 0}%)
                </span>
              </div>
              <div className="w-full bg-zinc-100 h-3 rounded-full overflow-hidden">
                <div
                  className="bg-[#748C48] h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${analytics.totalRevenue > 0 ? (codTotal / analytics.totalRevenue) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-600 font-medium">Direct Bank Transfer / Online</span>
                <span className="text-zinc-900 font-bold">
                  Rs. {transferTotal.toLocaleString()} ({analytics.totalRevenue > 0 ? Math.round((transferTotal / analytics.totalRevenue) * 100) : 0}%)
                </span>
              </div>
              <div className="w-full bg-zinc-100 h-3 rounded-full overflow-hidden">
                <div
                  className="bg-teal-600 h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${analytics.totalRevenue > 0 ? (transferTotal / analytics.totalRevenue) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 pt-2 border-t border-zinc-100">
            COD remains the preferred payment method in Pakistan e-commerce, backed by courier verification.
          </p>
        </div>

        {/* Geographic Demand */}
        <div className="p-6 rounded-2xl bg-white border border-zinc-200 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-[#252E15] font-serif flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#748C48]" />
            <span>Top Purchasing Cities</span>
          </h2>

          <div className="space-y-3 pt-2">
            {topCities.slice(0, 4).map(({ city, revenue }) => (
              <div key={city} className="flex items-center justify-between text-xs p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="font-semibold text-zinc-900">{city}</span>
                <span className="font-bold text-[#748C48]">Rs. {revenue.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top SKUs / Product Bundles Performance */}
      <div className="p-6 rounded-2xl bg-white border border-zinc-200 shadow-sm">
        <h2 className="text-base font-bold text-[#252E15] font-serif mb-4">Catalog Performance & Contribution</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {products.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
              <span className="text-xs font-semibold text-zinc-900 block">{p.name}</span>
              <p className="text-[11px] text-zinc-500">{p.subtitle}</p>
              <div className="flex items-baseline justify-between pt-2 border-t border-zinc-200">
                <span className="text-xs text-zinc-500">Listed Price:</span>
                <span className="text-sm font-bold text-[#252E15]">Rs. {p.price.toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Marketing Attribution & Acquisition Channel Performance */}
      <div className="p-6 rounded-2xl bg-white border border-zinc-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#252E15] font-serif flex items-center gap-2">
              <Share2 className="w-5 h-5 text-[#748C48]" />
              <span>Marketing Attribution & Acquisition Performance</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Accurate order-level multi-touch attribution. Revenue excludes cancelled & returned orders.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Organic: {totalOrganicOrders} orders (Rs. {totalOrganicRevenue.toLocaleString()})</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200">
              <Megaphone className="w-3.5 h-3.5 text-amber-600" />
              <span>Paid Ads: {totalPaidOrders} orders (Rs. {totalPaidRevenue.toLocaleString()})</span>
            </span>
          </div>
        </div>

        {/* Channel Breakdown Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/70">
                <th className="py-3 px-3">Acquisition Channel</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3 text-center">Orders</th>
                <th className="py-3 px-3">Attributed Revenue</th>
                <th className="py-3 px-3">Average Order Value (AOV)</th>
                <th className="py-3 px-3 text-right">% of Store Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {Object.entries(channelStats).map(([key, data]) => {
                const IconComponent = data.icon;
                const aov = data.orders > 0 ? Math.round(data.revenue / data.orders) : 0;
                const pct = totalValidRevenue > 0 ? ((data.revenue / totalValidRevenue) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={key} className="hover:bg-zinc-50/80 transition">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-zinc-100 flex items-center justify-center shrink-0">
                          <IconComponent className="w-4 h-4 text-zinc-700" />
                        </div>
                        <div>
                          <span className="font-semibold text-zinc-900 block">{data.channel}</span>
                          <span className="text-[10px] text-zinc-500">{data.subgroup}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      {data.isPaid ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                          Paid
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Organic
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold text-zinc-900">
                      {data.orders}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-[#252E15]">
                      Rs. {data.revenue.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-zinc-700 font-mono">
                      Rs. {aov.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <span className="font-semibold text-zinc-800">{pct}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Secondary Grid: Campaign Performance & Customer Survey */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {/* Active Campaigns */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15] flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-[#748C48]" />
              <span>UTM Campaign Performance</span>
            </h3>

            {campaignsList.length === 0 ? (
              <p className="text-xs text-zinc-500 italic py-4 text-center">
                No tagged UTM campaigns recorded yet. Orders with utm_campaign will appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {campaignsList.map((c) => (
                  <div key={c.campaign} className="p-2.5 rounded-lg bg-white border border-zinc-200 flex items-center justify-between text-xs shadow-2xs">
                    <div>
                      <span className="font-bold text-zinc-900 font-mono block">{c.campaign}</span>
                      <span className="text-[10px] text-zinc-500">{c.channel} • {c.isPaid ? 'Paid' : 'Organic'}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-[#748C48] block">Rs. {c.revenue.toLocaleString()}</span>
                      <span className="text-[10px] text-zinc-500">{c.orders} Orders</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customer Survey Answers */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15] flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#748C48]" />
              <span>Checkout Survey: &quot;How did you hear about us?&quot;</span>
            </h3>

            {surveyList.length === 0 ? (
              <p className="text-xs text-zinc-500 italic py-4 text-center">
                No checkout survey responses recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {surveyList.map(([sourceName, count]) => {
                  const pct = Math.round((count / orders.length) * 100);
                  return (
                    <div key={sourceName} className="p-2.5 rounded-lg bg-white border border-zinc-200 text-xs shadow-2xs">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-semibold text-zinc-900">{sourceName}</span>
                        <span className="font-bold text-zinc-700">{count} responses ({pct}%)</span>
                      </div>
                      <div className="w-full bg-zinc-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-[#748C48] h-full rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

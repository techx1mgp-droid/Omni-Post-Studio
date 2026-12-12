import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import { PERFORMANCE_TREND_DATA } from '../data/demoWorkspace';
import {
  CHANNEL_META,
  type AdCampaign,
  type SocialChannel,
  type SocialPost,
  type WorkspaceTab,
} from '../types/studio';
import { MediaFrame } from './MediaFrame';

interface OverviewViewProps {
  posts: SocialPost[];
  campaigns: AdCampaign[];
  onNavigate: (tab: WorkspaceTab) => void;
  onSelectPost: (post: SocialPost) => void;
}

const CHANNEL_COLORS: Record<SocialChannel, string> = {
  instagram: '#E11D48',
  tiktok: '#0F172A',
  facebook: '#1D4ED8',
  youtube: '#DC2626',
};

export function OverviewView({
  posts,
  campaigns,
  onNavigate,
  onSelectPost,
}: OverviewViewProps) {
  const totalSpend = campaigns.reduce((sum, c) => sum + c.totalSpend, 0);
  const totalImpressions = campaigns.reduce((sum, c) => sum + c.impressions, 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + c.clicks, 0);
  const totalConversions = campaigns.reduce((sum, c) => sum + c.conversions, 0);
  const weightedRevenue = campaigns.reduce((sum, c) => sum + c.totalSpend * c.roas, 0);
  const blendedRoas = totalSpend > 0 ? weightedRevenue / totalSpend : 0;
  const blendedCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
  const activeCampaignCount = campaigns.filter((c) => c.status === 'active').length;

  const channelSummary = (['instagram', 'tiktok', 'facebook', 'youtube'] as SocialChannel[]).map(
    (ch) => {
      const matching = campaigns.filter((c) => c.channels.includes(ch));
      const spend = matching.reduce((sum, c) => sum + c.totalSpend / Math.max(1, c.channels.length), 0);
      const conv = matching.reduce(
        (sum, c) => sum + Math.round(c.conversions / Math.max(1, c.channels.length)),
        0,
      );
      const postCount = posts.filter((p) => p.channels.includes(ch)).length;
      return {
        channel: ch,
        spend,
        conversions: conv,
        postCount,
        activeCount: matching.filter((c) => c.status === 'active').length,
      };
    },
  );

  return (
    <div className="space-y-8">
      {/* KPI Strip — single flat container with vertical hairline dividers */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Total Ad Spend (30d)</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            ${totalSpend.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {activeCampaignCount} active campaigns · 4 channels
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Blended ROAS</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {blendedRoas.toFixed(2)}x
          </p>
          <p className="mt-1.5 text-xs text-emerald-700">
            +${Math.round(weightedRevenue).toLocaleString('en-US')} attributed revenue
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Impressions & CTR</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {(totalImpressions / 1000000).toFixed(2)}M
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {blendedCtr.toFixed(2)}% avg click-through rate
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Attributed Conversions</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {totalConversions.toLocaleString('en-US')}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            ${totalConversions > 0 ? (totalSpend / totalConversions).toFixed(2) : '0.00'} blended CPA
          </p>
        </div>
      </section>

      {/* Main Analytics Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Attributed Revenue by Channel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daily performance across Instagram, TikTok, Facebook, and YouTube (USD)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              {(['instagram', 'tiktok', 'facebook', 'youtube'] as SocialChannel[]).map((ch) => (
                <span key={ch} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2.5 h-2.5 rounded-xs"
                    style={{ backgroundColor: CHANNEL_COLORS[ch] }}
                  />
                  {CHANNEL_META[ch].label}
                </span>
              ))}
            </div>
          </div>

          <div className="h-72 mt-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={PERFORMANCE_TREND_DATA}
                margin={{ top: 6, right: 8, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="instagram"
                  name="Instagram"
                  stroke={CHANNEL_COLORS.instagram}
                  fill={CHANNEL_COLORS.instagram}
                  fillOpacity={0.08}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="tiktok"
                  name="TikTok"
                  stroke={CHANNEL_COLORS.tiktok}
                  fill={CHANNEL_COLORS.tiktok}
                  fillOpacity={0.06}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="facebook"
                  name="Facebook"
                  stroke={CHANNEL_COLORS.facebook}
                  fill={CHANNEL_COLORS.facebook}
                  fillOpacity={0.06}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="youtube"
                  name="YouTube"
                  stroke={CHANNEL_COLORS.youtube}
                  fill={CHANNEL_COLORS.youtube}
                  fillOpacity={0.05}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Channel Breakdown Table */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Channel Allocation</h2>
                <p className="text-xs text-slate-500 mt-0.5">Active distribution across 4 networks</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('integrations')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Channels
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {channelSummary.map((row) => (
                <div key={row.channel} className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {CHANNEL_META[row.channel].label}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {row.activeCount} active ads · {row.postCount} creatives
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-mono font-medium text-slate-900 tabular-nums">
                      ${Math.round(row.spend).toLocaleString('en-US')}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {row.conversions} conv.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="mt-4 w-full py-2.5 px-4 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Open Full Campaign Manager
          </button>
        </div>
      </section>

      {/* Recent Creatives Library */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Post Creatives</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any creative to edit copy, preview across networks, or dispatch
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('postmaker')}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            Open Postmaker Studio
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {posts.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No posts in this workspace yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Create your first multi-channel post or load starter studio campaigns.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('postmaker')}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
            >
              Create First Post
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-5">
            {posts.slice(0, 4).map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => {
                  onSelectPost(post);
                  onNavigate('postmaker');
                }}
                className="group text-left flex flex-col border border-slate-200 rounded-lg overflow-hidden hover:border-slate-300 transition-colors bg-white"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <MediaFrame
                    src={post.mediaUrl}
                    alt={post.title}
                    className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-500">
                      {post.status.charAt(0).toUpperCase() + post.status.slice(1)} ·{' '}
                      {post.channels.map((c) => CHANNEL_META[c].short).join(' / ')}
                    </p>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 line-clamp-1">
                      {post.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {post.hook || post.caption}
                    </p>
                  </div>
                  <p className="mt-3 text-xs font-medium text-blue-700">
                    Edit in Postmaker
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

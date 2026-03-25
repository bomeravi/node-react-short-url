import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy, ExternalLink, Monitor, Smartphone, Tablet, Globe } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { analyticsAPI } from '../api';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

type DeviceIconProps = {
  type: string;
};

type StatCardProps = {
  label: string;
  value: ReactNode;
  sub?: string;
};

const DeviceIcon = ({ type }: DeviceIconProps) => {
  if (type === 'mobile') return <Smartphone size={16} className="text-indigo-500" />;
  if (type === 'tablet') return <Tablet size={16} className="text-amber-500" />;
  return <Monitor size={16} className="text-gray-500" />;
};

const StatCard = ({ label, value, sub }: StatCardProps) => (
  <div className="card p-5">
    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</p>
    <p className="text-2xl font-bold text-gray-900">{value}</p>
    {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
  </div>
);

export default function AnalyticsPage() {
  const { linkId } = useParams();
  const [days, setDays] = useState(30);

  const { data, isLoading } = useQuery<any>({
    queryKey: ['analytics', linkId, days],
    queryFn: () => analyticsAPI.summary(linkId as string, days).then(r => r.data),
    enabled: Boolean(linkId),
  });

  const shortUrl = data ? `${BASE_URL}/r/${data.link.slug}` : '';

  const copyLink = () => {
    navigator.clipboard.writeText(shortUrl);
    toast.success('Copied!');
  };

  const chartData = (data?.summary?.by_day || []).map(d => ({
    date: format(new Date(d.date), 'MMM d'),
    clicks: parseInt(d.count),
  }));

  const deviceData = (data?.summary?.by_device || []).map(d => ({
    name: d.device_type || 'unknown',
    value: parseInt(d.count),
  }));

  if (!linkId) return <div className="text-center text-gray-500 py-20">Link not found</div>;

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!data) return <div className="text-center text-gray-500 py-20">Link not found</div>;

  const { link, summary } = data;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Link to="/links" className="p-2 hover:bg-gray-100 rounded-lg transition-colors mt-1">
          <ArrowLeft size={18} className="text-gray-500" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 truncate">/{link.slug}</h1>
          <p className="text-sm text-gray-400 truncate mt-0.5">{link.original_url}</p>
          <div className="flex items-center gap-3 mt-3">
            <code className="text-xs bg-gray-100 px-3 py-1.5 rounded-lg font-mono text-indigo-700">{shortUrl}</code>
            <button onClick={copyLink} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors text-gray-500">
              <Copy size={14} />
            </button>
            <a href={link.original_url} target="_blank" rel="noopener noreferrer"
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors text-gray-500">
              <ExternalLink size={14} />
            </a>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {[7, 30, 90].map(d => (
            <button key={d} onClick={() => setDays(d)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                days === d ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}>
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total clicks" value={summary.total_clicks.toLocaleString()} sub={`Last ${days} days`} />
        <StatCard label="All-time clicks" value={parseInt(link.click_count).toLocaleString()} />
        <StatCard label="Countries" value={summary.by_country.length} />
        <StatCard label="Browsers" value={summary.by_browser.length} />
      </div>

      {/* Click chart */}
      <div className="card p-6">
        <h2 className="font-semibold text-gray-900 mb-5">Clicks over time</h2>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: 'none', fontSize: 12 }} />
              <Line type="monotone" dataKey="clicks" stroke="#4f46e5" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-40 flex items-center justify-center text-gray-400 text-sm">No data for this period</div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Devices */}
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Devices</h2>
          {deviceData.length > 0 ? (
            <div className="flex items-center gap-6">
              <PieChart width={120} height={120}>
                <Pie data={deviceData} cx={55} cy={55} innerRadius={35} outerRadius={55} dataKey="value" paddingAngle={2}>
                  {deviceData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
              </PieChart>
              <div className="flex-1 space-y-2">
                {deviceData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      <div className="flex items-center gap-1.5">
                        <DeviceIcon type={d.name} />
                        <span className="text-sm text-gray-700 capitalize">{d.name}</span>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-gray-900">{d.value.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="text-gray-400 text-sm">No device data</p>}
        </div>

        {/* Countries */}
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Top countries</h2>
          {summary.by_country.length > 0 ? (
            <div className="space-y-3">
              {summary.by_country.slice(0, 6).map((c, i) => {
                const max = parseInt(summary.by_country[0].count);
                const pct = Math.round((parseInt(c.count) / max) * 100);
                return (
                  <div key={c.country_code}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <div className="flex items-center gap-2">
                        <Globe size={13} className="text-gray-400" />
                        <span className="text-gray-700">{c.country || c.country_code || 'Unknown'}</span>
                      </div>
                      <span className="font-medium text-gray-900">{parseInt(c.count).toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <p className="text-gray-400 text-sm">No country data</p>}
        </div>

        {/* Browsers */}
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Browsers</h2>
          {summary.by_browser.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={summary.by_browser.slice(0, 6).map(b => ({ name: b.browser, count: parseInt(b.count) }))}
                layout="vertical" margin={{ left: 0, right: 20 }}>
                <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={80} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }} />
                <Bar dataKey="count" fill="#4f46e5" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-gray-400 text-sm">No browser data</p>}
        </div>

        {/* OS */}
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Operating systems</h2>
          {summary.by_os.length > 0 ? (
            <div className="space-y-3">
              {summary.by_os.slice(0, 6).map((o) => {
                const max = parseInt(summary.by_os[0].count);
                const pct = Math.round((parseInt(o.count) / max) * 100);
                return (
                  <div key={o.os}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-700">{o.os || 'Unknown'}</span>
                      <span className="font-medium text-gray-900">{parseInt(o.count).toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <p className="text-gray-400 text-sm">No OS data</p>}
        </div>
      </div>

      {/* Recent clicks */}
      {summary.recent_clicks?.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Recent clicks</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-400 font-medium uppercase tracking-wide bg-gray-50">
                  <th className="text-left px-6 py-3">Time</th>
                  <th className="text-left px-6 py-3">Country</th>
                  <th className="text-left px-6 py-3">Device</th>
                  <th className="text-left px-6 py-3">Browser</th>
                  <th className="text-left px-6 py-3">OS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {summary.recent_clicks.map((click, i) => (
                  <tr key={i} className="hover:bg-gray-50/50">
                    <td className="px-6 py-3 text-gray-500 whitespace-nowrap">
                      {format(new Date(click.clicked_at), 'MMM d, HH:mm')}
                    </td>
                    <td className="px-6 py-3 text-gray-700">{click.country || '—'}</td>
                    <td className="px-6 py-3">
                      <span className="flex items-center gap-1.5 text-gray-700 capitalize">
                        <DeviceIcon type={click.device_type} />
                        {click.device_type || '—'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-gray-700">{click.browser || '—'} {click.browser_version?.split('.')[0]}</td>
                    <td className="px-6 py-3 text-gray-700">{click.os || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BarChart2, Link2, MousePointerClick, Globe, Monitor, Smartphone, Tablet } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import { analyticsAPI } from '../api';
import { useAuth } from '../context/AuthContext';

type DeviceIconProps = {
  type: string;
};

const DeviceIcon = ({ type }: DeviceIconProps) => {
  if (type === 'mobile') return <Smartphone size={14} />;
  if (type === 'tablet') return <Tablet size={14} />;
  return <Monitor size={14} />;
};

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<any>({
    queryKey: ['dashboard'],
    queryFn: () => analyticsAPI.dashboard(30).then(r => r.data),
  });

  const statCards = [
    { label: 'Total links', value: data?.total_links ?? '—', icon: Link2, color: 'indigo' },
    { label: 'Clicks (30d)', value: data?.total_clicks ?? '—', icon: MousePointerClick, color: 'green' },
  ];

  const chartData = (data?.clicks_by_day || []).map(d => ({
    date: format(new Date(d.date), 'MMM d'),
    clicks: parseInt(d.count),
  }));

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.display_name || user?.username || 'there'} 👋
        </h1>
        <p className="text-gray-500 text-sm mt-1">Here's what's happening with your links.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</span>
              <Icon size={16} className="text-indigo-500" />
            </div>
            <p className="text-2xl font-bold text-gray-900">{isLoading ? '…' : value.toLocaleString()}</p>
          </div>
        ))}

        {/* Device breakdown */}
        {(data?.device_breakdown || []).map(d => (
          <div key={d.device_type} className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{d.device_type}</span>
              <DeviceIcon type={d.device_type} />
            </div>
            <p className="text-2xl font-bold text-gray-900">{parseInt(d.count).toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Click chart */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-semibold text-gray-900">Clicks over time (30 days)</h2>
          <BarChart2 size={18} className="text-gray-400" />
        </div>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: 'none' }} />
              <Line type="monotone" dataKey="clicks" stroke="#4f46e5" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-48 flex items-center justify-center text-gray-400 text-sm">
            No click data yet. Share your links to see analytics here.
          </div>
        )}
      </div>

      {/* Top links */}
      {data?.top_links?.length > 0 && (
        <div className="card">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Top performing links</h2>
            <Link to="/links" className="text-sm text-indigo-600 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.top_links.map(link => (
              <div key={link.slug} className="px-6 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm text-gray-900 truncate">{link.title || link.slug}</p>
                  <p className="text-xs text-gray-400 truncate mt-0.5">{link.original_url}</p>
                </div>
                <div className="flex items-center gap-4 flex-shrink-0">
                  <span className="text-sm font-semibold text-indigo-600">{parseInt(link.recent_clicks).toLocaleString()} clicks</span>
                  <Link to={`/analytics/${link.id}`}
                    className="text-xs text-gray-500 hover:text-indigo-600 flex items-center gap-1">
                    <BarChart2 size={13} /> Analytics
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

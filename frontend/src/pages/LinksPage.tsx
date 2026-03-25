import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Copy, BarChart2, Trash2, ToggleLeft, ToggleRight, Search, ExternalLink, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { linksAPI } from '../api';
import CreateLinkModal from '../components/CreateLinkModal';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function LinksPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);

  const { data, isLoading } = useQuery<any>({
    queryKey: ['links', page, search],
    queryFn: () => linksAPI.list({ page, limit: 15, search }).then(r => r.data),
    placeholderData: keepPreviousData,
  });

  const deleteMut = useMutation<any, any, string | number>({
    mutationFn: (id) => linksAPI.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['links'] }); toast.success('Link deleted'); },
    onError: () => toast.error('Delete failed'),
  });

  const toggleMut = useMutation<any, any, { id: string | number; is_active: boolean }>({
    mutationFn: ({ id, is_active }) => linksAPI.update(id, { is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links'] }),
    onError: () => toast.error('Update failed'),
  });

  const copyLink = (slug: string) => {
    navigator.clipboard.writeText(`${BASE_URL}/r/${slug}`);
    toast.success('Link copied!');
  };

  const confirmDelete = (id: string | number, slug: string) => {
    if (confirm(`Delete /${slug}? This cannot be undone.`)) deleteMut.mutate(id);
  };

  const totalPages = data ? Math.ceil(data.total / 15) : 1;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Links</h1>
          <p className="text-gray-500 text-sm mt-1">{data?.total ?? 0} links total</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Link
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input className="input pl-9" placeholder="Search by URL, title, or slug…"
          value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
      </div>

      {/* Links list */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400 text-sm">Loading…</div>
        ) : data?.links?.length === 0 ? (
          <div className="py-16 text-center">
            <Link2 size={32} className="mx-auto text-gray-200 mb-4" />
            <p className="text-gray-500 text-sm font-medium">No links yet</p>
            <p className="text-gray-400 text-xs mt-1">Create your first short link to get started</p>
            <button onClick={() => setShowCreate(true)} className="btn-primary mt-4 text-sm">
              Create your first link
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-gray-50">
              {data.links.map(link => (
                <div key={link.id} className={`px-6 py-4 flex items-start gap-4 ${!link.is_active ? 'opacity-60' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-semibold text-indigo-700">
                        /{link.slug}
                      </span>
                      {link.title && <span className="text-sm text-gray-700">— {link.title}</span>}
                      {!link.is_active && (
                        <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">Disabled</span>
                      )}
                      {link.expires_at && new Date(link.expires_at) < new Date() && (
                        <span className="text-xs bg-amber-50 text-amber-600 px-2 py-0.5 rounded-full">Expired</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mt-1 truncate max-w-md">{link.original_url}</p>
                    <div className="flex items-center gap-4 mt-2">
                      <span className="text-xs text-gray-500 font-medium">
                        {parseInt(link.click_count).toLocaleString()} clicks
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(link.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button title="Copy link" onClick={() => copyLink(link.slug)}
                      className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                      <Copy size={15} />
                    </button>
                    <a href={link.original_url} target="_blank" rel="noopener noreferrer" title="Visit original"
                      className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                      <ExternalLink size={15} />
                    </a>
                    <Link to={`/analytics/${link.id}`} title="Analytics"
                      className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                      <BarChart2 size={15} />
                    </Link>
                    <button title={link.is_active ? 'Disable' : 'Enable'}
                      onClick={() => toggleMut.mutate({ id: link.id, is_active: !link.is_active })}
                      className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                      {link.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                    </button>
                    <button title="Delete" onClick={() => confirmDelete(link.id, link.slug)}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
                <button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="btn-secondary text-sm disabled:opacity-40">Previous</button>
                <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
                <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)} className="btn-secondary text-sm disabled:opacity-40">Next</button>
              </div>
            )}
          </>
        )}
      </div>

      {showCreate && <CreateLinkModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}

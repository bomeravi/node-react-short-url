import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Copy, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { linksAPI } from '../api';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

type LinkForm = {
  original_url: string;
  custom_slug: string;
  title: string;
  expires_at: string;
};

type CreatedLink = {
  slug: string;
  original_url: string;
  [key: string]: unknown;
};

type CreateLinkModalProps = {
  onClose: () => void;
};

export default function CreateLinkModal({ onClose }: CreateLinkModalProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<LinkForm>({ original_url: '', custom_slug: '', title: '', expires_at: '' });
  const [created, setCreated] = useState<CreatedLink | null>(null);

  const mut = useMutation<any, any, LinkForm>({
    mutationFn: (data) => linksAPI.create(data),
    onSuccess: (response) => {
      const { data } = response;
      qc.invalidateQueries({ queryKey: ['links'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setCreated(data);
      toast.success('Link created!');
    },
    onError: (err: any) => {
      const errs = err?.response?.data?.errors;
      if (errs?.length) toast.error(errs[0].msg);
      else toast.error(err?.response?.data?.error || 'Failed to create link');
    },
  });

  const set = (k: keyof LinkForm) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [k]: e.target.value });
  };

  const shortUrl = created ? `${BASE_URL}/r/${created.slug}` : '';

  const copyCreated = () => {
    navigator.clipboard.writeText(shortUrl);
    toast.success('Copied!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative card w-full max-w-md p-6 shadow-xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Create short link</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-500">
            <X size={18} />
          </button>
        </div>

        {created ? (
          <div className="space-y-4">
            <div className="bg-indigo-50 rounded-xl p-4 text-center">
              <p className="text-xs text-indigo-600 font-medium mb-2">Your short link is ready!</p>
              <code className="text-sm font-mono font-bold text-indigo-700 break-all">{shortUrl}</code>
            </div>
            <div className="flex gap-3">
              <button onClick={copyCreated} className="btn-primary flex-1 flex items-center justify-center gap-2">
                <Copy size={15} /> Copy link
              </button>
              <a href={created.original_url} target="_blank" rel="noopener noreferrer"
                className="btn-secondary flex items-center gap-2">
                <ExternalLink size={15} /> Visit
              </a>
            </div>
            <button onClick={() => { setCreated(null); setForm({ original_url: '', custom_slug: '', title: '', expires_at: '' }); }}
              className="w-full text-sm text-indigo-600 hover:underline py-1">
              Create another
            </button>
            <button onClick={onClose} className="w-full btn-secondary text-sm">Done</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); mut.mutate(form); }} className="space-y-4">
            <div>
              <label className="label">Destination URL <span className="text-red-500">*</span></label>
              <input className="input" type="url" placeholder="https://example.com/your-long-url"
                value={form.original_url} onChange={set('original_url')} required />
            </div>
            <div>
              <label className="label">Title <span className="text-gray-400 font-normal">(optional)</span></label>
              <input className="input" placeholder="My campaign link" value={form.title} onChange={set('title')} maxLength={255} />
            </div>
            <div>
              <label className="label">Custom slug <span className="text-gray-400 font-normal">(optional)</span></label>
              <div className="flex items-center gap-0">
                <span className="border border-r-0 border-gray-200 rounded-l-lg px-3 py-2 text-sm text-gray-400 bg-gray-50 whitespace-nowrap">
                  {BASE_URL}/r/
                </span>
                <input className="input rounded-l-none" placeholder="my-link" value={form.custom_slug} onChange={set('custom_slug')}
                  pattern="[a-zA-Z0-9_-]+" minLength={3} maxLength={20} />
              </div>
              <p className="text-xs text-gray-400 mt-1">Leave blank for a random slug</p>
            </div>
            <div>
              <label className="label">Expiry date <span className="text-gray-400 font-normal">(optional)</span></label>
              <input className="input" type="datetime-local" value={form.expires_at} onChange={set('expires_at')}
                min={new Date().toISOString().slice(0, 16)} />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
              <button type="submit" disabled={mut.isPending} className="btn-primary flex-1">
                {mut.isPending ? 'Creating…' : 'Create link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

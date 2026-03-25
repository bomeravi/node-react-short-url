import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authAPI } from '../api';
import { useAuth } from '../context/AuthContext';

const providerLabels = {
  google: 'Google',
  facebook: 'Facebook',
};

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const [providers, setProviders] = useState(user?.providers || []);
  const [linking, setLinking] = useState('');
  const [passwordForm, setPasswordForm] = useState({ password: '', confirm: '' });
  const [changeForm, setChangeForm] = useState({ current: '', next: '', confirm: '' });

  const [form, setForm] = useState({
    display_name: user?.display_name || '',
    username: user?.username || '',
  });

  const refreshProviders = async () => {
    try {
      const { data } = await authAPI.providers();
      setProviders(data.providers || []);
    } catch {
      // ignore
    }
  };

  const refreshMe = async () => {
    try {
      const { data } = await authAPI.me();
      setUser(data.user);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshProviders();
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm({
      display_name: user.display_name || '',
      username: user.username || '',
    });
  }, [user?.id]);

  useEffect(() => {
    const link = params.get('link');
    const status = params.get('status');
    const message = params.get('message');
    if (link && status) {
      if (status === 'success') {
        toast.success(`${providerLabels[link] || link} connected`);
        refreshProviders();
        refreshMe();
      } else {
        toast.error(message || 'Failed to link social account');
      }
      const next = new URLSearchParams(params);
      next.delete('link');
      next.delete('status');
      next.delete('message');
      setParams(next, { replace: true });
    }
  }, [params.toString(), setParams]);

  const mut = useMutation<any, any, Record<string, unknown>>({
    mutationFn: (data) => authAPI.updateProfile(data),
    onSuccess: (response) => {
      const { data } = response;
      setUser(data.user);
      toast.success('Profile updated');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Update failed'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mut.mutate(form);
  };

  const handleLink = async (provider) => {
    setLinking(provider);
    try {
      const { data } = await authAPI.linkProvider(provider);
      window.location.href = data.url;
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to start linking');
      setLinking('');
    }
  };

  const handleSetPassword = async (e) => {
    e.preventDefault();
    if (passwordForm.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (passwordForm.password !== passwordForm.confirm) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      const { data } = await authAPI.setPassword({ password: passwordForm.password });
      setUser(data.user);
      setPasswordForm({ password: '', confirm: '' });
      toast.success('Password added');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to set password');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!changeForm.current) {
      toast.error('Current password is required');
      return;
    }
    if (changeForm.next.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (changeForm.next !== changeForm.confirm) {
      toast.error('Passwords do not match');
      return;
    }
    if (changeForm.current === changeForm.next) {
      toast.error('New password must be different');
      return;
    }
    try {
      const { data } = await authAPI.changePassword({
        current_password: changeForm.current,
        new_password: changeForm.next,
      });
      setUser(data.user);
      setChangeForm({ current: '', next: '', confirm: '' });
      toast.success('Password updated');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to update password');
    }
  };

  const connectedProviders = useMemo(() => new Set(providers), [providers]);

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
        <p className="text-gray-500 text-sm mt-1">Manage your account details</p>
      </div>

      <div className="card p-6">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-gray-100">
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="" className="w-16 h-16 rounded-full object-cover" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-2xl">
              {(user?.display_name || user?.email)?.[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <p className="font-semibold text-gray-900">{user?.display_name || user?.username || 'User'}</p>
            <p className="text-sm text-gray-500">{user?.email}</p>
            <p className="text-xs text-gray-400 mt-1">
              Member since {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input className="input bg-gray-50 cursor-not-allowed" value={user?.email || ''} disabled />
            <p className="text-xs text-gray-400 mt-1">Email cannot be changed</p>
          </div>
          <div>
            <label className="label">Display name</label>
            <input className="input" value={form.display_name}
              onChange={e => setForm({ ...form, display_name: e.target.value })}
              placeholder="Your display name" maxLength={100} />
          </div>
          <div>
            <label className="label">Username</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">@</span>
              <input className="input pl-7" value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                placeholder="username" pattern="[a-zA-Z0-9_]+" minLength={3} maxLength={30} />
            </div>
            <p className="text-xs text-gray-400 mt-1">Letters, numbers and underscores only</p>
          </div>
          <button type="submit" disabled={mut.isPending} className="btn-primary w-full">
            {mut.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </div>

      <div className="card p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Security</h2>
          <p className="text-sm text-gray-500">Email verification and password</p>
        </div>

        <div className="flex items-center justify-between border border-gray-100 rounded-lg p-3">
          <div>
            <p className="text-sm font-medium text-gray-900">Email verification</p>
            <p className="text-xs text-gray-500">
              {user?.email_verified ? 'Verified' : 'Not verified'}
            </p>
          </div>
          <span className={`text-xs font-semibold px-2 py-1 rounded-full ${user?.email_verified ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
            {user?.email_verified ? 'Verified' : 'Pending'}
          </span>
        </div>

        {!user?.has_password ? (
          <form onSubmit={handleSetPassword} className="space-y-3">
            <div>
              <label className="label">Set a password</label>
              <input className="input" type="password" placeholder="Min. 6 characters" value={passwordForm.password}
                onChange={(e) => setPasswordForm({ ...passwordForm, password: e.target.value })} required minLength={6} />
            </div>
            <div>
              <label className="label">Confirm password</label>
              <input className="input" type="password" placeholder="Repeat password" value={passwordForm.confirm}
                onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })} required minLength={6} />
            </div>
            <button type="submit" className="btn-primary w-full">Add password</button>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="label">Current password</label>
              <input
                className="input"
                type="password"
                placeholder="Current password"
                value={changeForm.current}
                onChange={(e) => setChangeForm({ ...changeForm, current: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label">New password</label>
              <input
                className="input"
                type="password"
                placeholder="Min. 6 characters"
                value={changeForm.next}
                onChange={(e) => setChangeForm({ ...changeForm, next: e.target.value })}
                required
                minLength={6}
              />
            </div>
            <div>
              <label className="label">Confirm new password</label>
              <input
                className="input"
                type="password"
                placeholder="Repeat new password"
                value={changeForm.confirm}
                onChange={(e) => setChangeForm({ ...changeForm, confirm: e.target.value })}
                required
                minLength={6}
              />
            </div>
            <button type="submit" className="btn-primary w-full">Update password</button>
          </form>
        )}
      </div>

      <div className="card p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Connected accounts</h2>
          <p className="text-sm text-gray-500">Link social providers for faster sign in</p>
        </div>

        {['google', 'facebook'].map((provider) => (
          <div key={provider} className="flex items-center justify-between border border-gray-100 rounded-lg p-3">
            <div>
              <p className="text-sm font-medium text-gray-900">{providerLabels[provider]}</p>
              <p className="text-xs text-gray-500">
                {connectedProviders.has(provider) ? 'Connected' : 'Not connected'}
              </p>
            </div>
            {connectedProviders.has(provider) ? (
              <span className="text-xs font-semibold px-2 py-1 rounded-full bg-green-100 text-green-700">Connected</span>
            ) : (
              <button
                type="button"
                onClick={() => handleLink(provider)}
                disabled={linking === provider}
                className="btn-primary px-3 py-2 text-xs"
              >
                {linking === provider ? 'Connecting…' : `Connect ${providerLabels[provider]}`}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { authAPI } from '../api';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const verify = async () => {
      if (!token) {
        setStatus('error');
        setMessage('Missing verification token.');
        return;
      }
      try {
        const { data } = await authAPI.verifyEmail(token);
        setStatus('success');
        setMessage(data.message || 'Email verified. You can now sign in.');
      } catch (err) {
        setStatus('error');
        setMessage(err.response?.data?.error || 'Verification failed.');
      }
    };

    verify();
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center">
              <Globe size={18} className="text-white" />
            </div>
            <span className="font-bold text-xl">ShortUrl</span>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Verify your email</h1>
          <p className="text-gray-500 mt-1 text-sm">Activating your account</p>
        </div>

        <div className="card p-8 text-center">
          {status === 'loading' && (
            <div>
              <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-sm text-gray-500">Verifying...</p>
            </div>
          )}
          {status !== 'loading' && (
            <div>
              <p className={status === 'success' ? 'text-green-600' : 'text-red-600'}>{message}</p>
              <Link to="/login" className="inline-block mt-4 text-indigo-600 font-medium hover:underline">
                Go to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

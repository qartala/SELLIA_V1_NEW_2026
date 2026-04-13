import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import logoUrl from '../assets/logo.webp';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const dm = localStorage.getItem('theme') === 'dark';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) navigate('/login', { replace: true });
  }, [token, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return; }
    if (password !== confirm) { setError('Las contraseñas no coinciden.'); return; }
    setLoading(true);
    try {
      await api.request('POST', '/auth/reset-password', { token, password });
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err: any) {
      setError(err.message || 'El enlace es inválido o ya expiró.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('min-h-screen flex items-center justify-center px-4', dm ? 'bg-[#1a0538]' : 'bg-slate-50')}>
      <div className={cn(
        'w-full max-w-sm rounded-2xl border p-8 shadow-xl',
        dm ? 'bg-[#2d0e5a]/40 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
      )}>
        <div className="flex justify-center mb-6">
          <img src={logoUrl} alt="Sellia" className="h-10 w-auto object-contain" />
        </div>

        {done ? (
          <div className="text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/10 flex items-center justify-center">
              <svg className="w-7 h-7 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-lg font-bold">Contraseña actualizada</h2>
            <p className={cn('text-sm', dm ? 'text-white/60' : 'text-slate-500')}>
              Redirigiendo al inicio de sesión...
            </p>
          </div>
        ) : (
          <>
            <h2 className="text-xl font-bold mb-1">Nueva contraseña</h2>
            <p className={cn('text-sm mb-6', dm ? 'text-white/60' : 'text-slate-500')}>
              Elige una contraseña segura de al menos 6 caracteres.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 px-4 py-3 rounded-xl text-sm">
                  {error}
                </div>
              )}
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Nueva contraseña"
                required
                className={cn(
                  'w-full rounded-xl px-4 py-3 text-sm outline-none border-2 transition-all',
                  dm
                    ? 'bg-[#170530]/60 border-white/10 text-white placeholder-white/30 focus:border-indigo-400/50'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:bg-white'
                )}
              />
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="Confirmar contraseña"
                required
                className={cn(
                  'w-full rounded-xl px-4 py-3 text-sm outline-none border-2 transition-all',
                  dm
                    ? 'bg-[#170530]/60 border-white/10 text-white placeholder-white/30 focus:border-indigo-400/50'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:bg-white'
                )}
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {loading ? 'Guardando...' : 'Guardar nueva contraseña'}
              </button>
            </form>

            <Link to="/login" className={cn('block text-center text-xs mt-5 transition-colors', dm ? 'text-white/40 hover:text-white/70' : 'text-slate-400 hover:text-slate-600')}>
              ← Volver al inicio de sesión
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { authClient } from '../core/auth/client';
import { Mail, Lock, User, ArrowRight, Loader2, Eye, EyeOff, CheckCircle2 } from 'lucide-react';

export default function AuthForm() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isSignUp = mode === 'signup';

  const validateForm = (): string | null => {
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return 'Ingresa un correo electrónico válido.';
    }
    if (password.length < 8) {
      return 'La contraseña debe tener al menos 8 caracteres.';
    }
    if (isSignUp) {
      if (name.trim().length < 2) {
        return 'Ingresa un nombre de al menos 2 caracteres.';
      }
      if (password !== confirmPassword) {
        return 'Las contraseñas no coinciden.';
      }
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim(),
        });
        if (res.error) {
          setError(res.error.message || 'Este correo ya está registrado o los datos no son válidos.');
          setLoading(false);
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError('Correo o contraseña incorrectos.');
          setLoading(false);
          return;
        }
      }
      window.location.href = '/';
    } catch {
      setError('No se pudo conectar con el servidor. Intenta nuevamente.');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-4 animate-fade-up">
      <div className="card-surface rounded-2xl p-7 sm:p-8">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F2EDF5] border border-[#9E85AB]/25 mb-7">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              !isSignUp
                ? 'bg-[#20202E] text-[#F5F3F8] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[#20202E]'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              isSignUp
                ? 'bg-[#20202E] text-[#F5F3F8] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[#20202E]'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        <div className="mb-6">
          <h1 className="font-display text-3xl text-[#20202E] leading-tight">
            {isSignUp ? 'Abre tu archivo musical' : 'Tu colección te espera'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
            {isSignUp
              ? 'Crea tu perfil personal para calificar discos pista por pista y compartir tus fichas.'
              : 'Ingresa tus credenciales para acceder a tus reseñas y favoritos.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs leading-relaxed">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {isSignUp && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-semibold text-[#20202E] mb-1.5"
              >
                Nombre para mostrar
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Marcelo"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-sm text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-[#20202E] mb-1.5"
            >
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@correo.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-sm text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-[#20202E] mb-1.5"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-sm text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Mostrar u ocultar contraseña"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[#20202E] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {isSignUp && password.length > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    password.length >= 8 ? 'text-[#7B6189]' : 'text-[var(--text-muted)]/40'
                  }`}
                />
                <span>8 caracteres mínimo</span>
              </div>
            )}
          </div>

          {isSignUp && (
            <div>
              <label
                htmlFor="auth-confirm"
                className="block text-xs font-semibold text-[#20202E] mb-1.5"
              >
                Confirmar contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-sm text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 px-4 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#9E85AB]" />
            ) : (
              <>
                <span>{isSignUp ? 'Crear mi cuenta' : 'Entrar a BackMusic'}</span>
                <ArrowRight className="w-4 h-4 text-[#9E85AB]" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

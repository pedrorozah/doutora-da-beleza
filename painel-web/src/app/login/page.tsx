'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Mail, User, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [health, setHealth] = useState<{ ok: boolean; message: string } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      const supabase = createClient();
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        router.replace('/painel');
        router.refresh();
      } else {
        if (password.length < 8) {
          throw new Error('A senha deve ter pelo menos 8 caracteres.');
        }
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });
        if (signUpErr) throw signUpErr;

        if (data.session) {
          router.replace('/painel');
          router.refresh();
        } else {
          setInfo(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível autenticar. Confira os dados.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!email.trim()) {
      setError('Digite seu e-mail acima para receber o link de recuperação.');
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (resetErr) throw resetErr;
      setInfo('Enviamos um link de redefinição de senha para o seu e-mail.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar recuperação.');
    } finally {
      setLoading(false);
    }
  }

  async function checkConnection() {
    setCheckingHealth(true);
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setHealth({ ok: Boolean(data.ok), message: data.message || 'Verificação concluída.' });
    } catch {
      setHealth({ ok: false, message: 'Não foi possível consultar /api/health.' });
    } finally {
      setCheckingHealth(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-cream">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-1">
          <p className="text-xs uppercase tracking-[0.22em] text-gold font-semibold">
            Gestão Clínica
          </p>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            Doutora da Beleza
          </h1>
          <p className="text-sm text-muted">
            Acesso para a dona e equipe da clínica
          </p>
        </div>

        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                mode === 'login' ? 'bg-white text-ink shadow-card' : 'text-muted'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                mode === 'signup' ? 'bg-white text-ink shadow-card' : 'text-muted'
              }`}
            >
              Criar conta
            </button>
          </div>

          {error && <Alert tone="danger">{error}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <Field
                label="Nome completo"
                hint="O primeiro cadastro do sistema recebe automaticamente acesso total (Dona)."
              >
                <div className="relative">
                  <User className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex.: Dra. Ana"
                    className="pl-10"
                  />
                </div>
              </Field>
            )}

            <Field label="E-mail">
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@clinica.com.br"
                  className="pl-10"
                />
              </div>
            </Field>

            <Field label="Senha">
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10"
                />
              </div>
            </Field>

            <Button type="submit" fullWidth size="lg" disabled={loading}>
              {loading
                ? 'Aguarde...'
                : mode === 'login'
                ? 'Entrar no painel'
                : 'Criar conta'}
            </Button>

            {mode === 'login' && (
              <button
                type="button"
                onClick={handleResetPassword}
                className="w-full text-center text-xs text-muted hover:text-ink underline"
              >
                Esqueci minha senha
              </button>
            )}
          </form>
        </Card>

        <div className="flex flex-col items-center gap-3">
          <Link
            href="/agendar"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gold hover:text-gold-hover"
          >
            <ExternalLink className="w-4 h-4" />
            Ir para o autoagendamento de clientes (/agendar)
          </Link>

          <button
            type="button"
            onClick={checkConnection}
            disabled={checkingHealth}
            className="text-xs text-muted hover:text-ink underline"
          >
            {checkingHealth ? 'Testando conexão...' : 'Verificar conexão com o Supabase'}
          </button>

          {health && (
            <div
              className={`w-full rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                health.ok
                  ? 'bg-success-bg border-success/25 text-success'
                  : 'bg-danger-bg border-danger/25 text-danger'
              }`}
            >
              {health.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{health.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

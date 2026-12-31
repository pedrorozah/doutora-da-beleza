'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Mail, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [health, setHealth] = useState<{ ok: boolean; message: string } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        setRecovering(true);
        setError('');
        setInfo('');
      }
    });
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (params.has('error_code') || hash.has('error_code')) {
      setError('O link de recuperação expirou ou não é válido. Solicite outro e abra-o neste mesmo navegador.');
    }
    return () => subscription.unsubscribe();
  }, []);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError('A nova senha deve ter entre 8 e 128 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: sessionError } = await supabase.auth.getUser();
      if (sessionError || !user) throw new Error('Sessão de recuperação inválida. Solicite outro link.');
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      await supabase.auth.signOut();
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setRecovering(false);
      setInfo('Senha redefinida. Entre novamente com sua nova senha.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      const supabase = createClient();
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        const {data:{user}}=await supabase.auth.getUser();
        const {data:profile}=user?await supabase.from('profiles').select('role,active').eq('id',user.id).maybeSingle():{data:null};
        if(!profile?.active||!['owner','staff'].includes(profile.role)){await supabase.auth.signOut();throw new Error('Este acesso é reservado à equipe. Para agendar, use sua conta de cliente.');}
        router.replace('/painel');
        router.refresh();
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
      setInfo('Se o e-mail estiver cadastrado, você receberá um link de redefinição. Abra-o neste mesmo navegador.');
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

          {error && <Alert tone="danger">{error}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}

          {recovering ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <h2 className="font-serif text-xl font-semibold text-ink">Redefinir senha</h2>
              <p className="text-sm text-muted">Escolha uma nova senha para sua conta.</p>
              <Field label="Nova senha">
                <Input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </Field>
              <Field label="Confirmar nova senha">
                <Input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </Field>
              <Button type="submit" fullWidth size="lg" disabled={loading}>{loading ? 'Aguarde...' : 'Salvar nova senha'}</Button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">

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
              {loading?'Aguarde...':'Entrar no painel'}
            </Button>

              <button
                type="button"
                onClick={handleResetPassword}
                disabled={loading}
                className="w-full text-center text-xs text-muted hover:text-ink underline"
              >
                Esqueci minha senha
              </button>
          </form>
          )}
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

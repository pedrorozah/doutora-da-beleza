// URLs oficiais de produção (Vercel) com override via variáveis de ambiente
export const DEFAULT_PANEL_ORIGIN = 'https://doutora-da-beleza-painel.vercel.app';
export const DEFAULT_API_URL = `${DEFAULT_PANEL_ORIGIN}/api/public`;
export const DEFAULT_BOOKING_URL = `${DEFAULT_PANEL_ORIGIN}/agendar`;

// In a Vercel preview, never fall back to production booking/auth endpoints.
const preview = process.env.VERCEL_ENV === 'preview';
const previewConfigured = import.meta.env.PUBLIC_HOMOLOGATION_ENABLED === 'true'
  && import.meta.env.PUBLIC_API_URL && import.meta.env.PUBLIC_BOOKING_URL
  && !import.meta.env.PUBLIC_API_URL.startsWith(DEFAULT_PANEL_ORIGIN)
  && !import.meta.env.PUBLIC_BOOKING_URL.startsWith(DEFAULT_PANEL_ORIGIN);
export const BOOKING_URL = preview
  ? (previewConfigured ? import.meta.env.PUBLIC_BOOKING_URL : '/homologacao')
  : (import.meta.env.PUBLIC_BOOKING_URL || DEFAULT_BOOKING_URL);
export const API_URL = preview
  ? (previewConfigured ? import.meta.env.PUBLIC_API_URL : '/api/public')
  : (import.meta.env.PUBLIC_API_URL || DEFAULT_API_URL);

// URLs oficiais de produção (Vercel) com override via variáveis de ambiente
export const DEFAULT_PANEL_ORIGIN = 'https://doutora-da-beleza-painel.vercel.app';
export const DEFAULT_API_URL = `${DEFAULT_PANEL_ORIGIN}/api/public`;
export const DEFAULT_BOOKING_URL = `${DEFAULT_PANEL_ORIGIN}/agendar`;
export const DEFAULT_ADMIN_URL = `${DEFAULT_PANEL_ORIGIN}/painel`;

export const BOOKING_URL = import.meta.env.PUBLIC_BOOKING_URL || DEFAULT_BOOKING_URL;
export const API_URL = import.meta.env.PUBLIC_API_URL || DEFAULT_API_URL;
export const ADMIN_URL = import.meta.env.PUBLIC_ADMIN_URL || DEFAULT_ADMIN_URL;

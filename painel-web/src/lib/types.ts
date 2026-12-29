export type UserRole = 'owner' | 'staff' | 'customer';

export interface UserPermissions {
  agenda: boolean;
  clients: boolean;
  procedures: boolean;
  finance: boolean;
  packages: boolean;
  crm: boolean;
  testimonials: boolean;
  settings: boolean;
  team: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  permissions: UserPermissions;
  active: boolean;
}

export interface BreakInterval {
  start: string;
  end: string;
}

export interface DaySchedule {
  custom: boolean;
  start: string;
  end: string;
  break_start?: string;
  break_end?: string;
  breaks?: BreakInterval[];
}

export interface ClinicSettings {
  days: number[]; // 0=Seg .. 6=Dom (compatível com Python datetime.weekday)
  start: string;
  end: string;
  break_start: string;
  break_end: string;
  day_schedules: Record<string, DaySchedule>;
  profile: {
    name: string;
    tagline: string;
    phone: string;
    instagram: string;
    address: string;
    street: string;
    number: string;
    neighborhood: string;
    city: string;
    state: string;
    postal_code: string;
    maps_url: string;
  };
  banner: {
    active: boolean;
    message: string;
    type: 'info' | 'alerta' | 'promocao';
  };
  pix: {
    key: string;
    type: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
    receiver: string;
    bank: string;
    instructions: string;
  };
  card_fees: {
    debit_bps: number;
    credit_bps: number;
    installment_bps: number;
    fixed_fee: number;
    max_installments: number;
  };
  wpp_templates: {
    confirm_appt: string;
    cancel_appt: string;
    completed_appt: string;
    crm_return: string;
    crm_birthday: string;
    public_confirmation: string;
  };
}

export interface ProcedureCategory { id: number; name: string }

export interface ProcedurePhoto {
  stage?: 'before' | 'after' | null;
  id: number;
  procedure_id: number;
  name: string;
  mime: string;
  storage_path: string;
  public_url: string;
  position: number;
}

export interface Procedure {
  category_id?: number | null;
  procedure_categories?: ProcedureCategory | null;
  id: number;
  name: string;
  description: string;
  duration: number;
  price: number; // centavos
  promo_price: number; // centavos
  is_featured: boolean;
  active: boolean;
  return_days: number;
  deleted: boolean;
  photos?: ProcedurePhoto[];
}

export interface Client {
  id: number;
  name: string;
  phone: string;
  notes: string;
  birth_date: string;
}

export type AppointmentStatus = 'agendado' | 'concluido' | 'cancelado';

export interface Appointment {
  review_token?: string | null;
  id: number;
  client_id: number;
  client_name?: string;
  client_phone?: string;
  procedure_id: number;
  procedure_name: string;
  procedure_ids: number[];
  start_at: string; // YYYY-MM-DDTHH:MM
  end_at: string;   // YYYY-MM-DDTHH:MM
  duration: number;
  price: number;
  status: AppointmentStatus;
  received: number;
  notes: string;
}

export interface Block {
  id: number;
  start_at: string;
  end_at: string;
  reason: string;
}

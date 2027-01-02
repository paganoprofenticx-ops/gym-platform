import type { ZodIssue } from "zod";

/**
 * Tipado estricto del esquema de PostgreSQL.
 * Regenerar con `npm run db:types` cuando haya una instancia de Supabase activa,
 * reemplazando este archivo por `src/types/supabase.generated.ts`.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type MemberRole = "super_admin" | "admin" | "trainer" | "student";
export type EntityStatus = "active" | "inactive" | "suspended";
export type MembershipStatus = "active" | "expired" | "cancelled";
export type PaymentMethod = "cash" | "transfer" | "mercadopago" | "card" | "other";
export type PaymentStatus = "pending" | "confirmed" | "void" | "refunded";
export type PlatformSubscriptionStatus = "active" | "past_due" | "cancelled";
export type ExerciseType = "strength" | "cardio" | "mobility" | "bodyweight" | "functional";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type MediaType = "image" | "video";
export type RoutineSplitType =
  | "by_days"
  | "by_muscle_groups"
  | "full_body"
  | "push_pull_legs"
  | "custom";
export type RoutineStatus = "draft" | "published" | "archived";
export type ExecutionType = "normal" | "superset" | "drop_set" | "timed" | "circuit";
export type WorkoutStatus = "in_progress" | "completed" | "abandoned";
export type NotificationType =
  | "routine_assigned"
  | "routine_updated"
  | "membership_expiring"
  | "membership_expired"
  | "workout_reminder"
  | "gym_announcement";
export type AuditAction =
  | "insert"
  | "update"
  | "delete"
  | "publish"
  | "confirm_payment"
  | "role_change"
  | "sync"
  | "settings_change"
  | "login"
  | "logout"
  | "invite";

type Timestamps = { created_at: string; updated_at: string };
type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type GymRow = Timestamps & {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  timezone: string;
  currency: string;
  billing_cutoff_day: number;
  settings: Json;
  logo_path: string | null;
};

type ProfileRow = Timestamps & {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_path: string | null;
  last_sign_in_at: string | null;
};

type GymMemberRow = Timestamps & {
  id: string;
  gym_id: string;
  user_id: string;
  role: MemberRole;
  status: EntityStatus;
  joined_at: string;
};

type TrainerRow = Timestamps & {
  id: string;
  gym_id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  dni: string | null;
  phone: string | null;
  email: string | null;
  specialties: string[];
  bio: string | null;
  status: EntityStatus;
  avatar_path: string | null;
  hired_at: string;
};

type StudentRow = Timestamps & {
  id: string;
  gym_id: string;
  user_id: string | null;
  trainer_id: string | null;
  first_name: string;
  last_name: string;
  dni: string;
  birth_date: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  joined_at: string;
  status: EntityStatus;
  notes: string | null;
  avatar_path: string | null;
};

type MembershipPlanRow = Timestamps & {
  id: string;
  gym_id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  duration_days: number;
  training_frequency: number | null;
  benefits: string[];
  is_active: boolean;
};

type MembershipRow = Timestamps & {
  id: string;
  gym_id: string;
  student_id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  status: MembershipStatus;
  auto_renew: boolean;
  cancelled_at: string | null;
};

type PaymentRow = Timestamps & {
  id: string;
  gym_id: string;
  student_id: string;
  plan_id: string | null;
  membership_id: string | null;
  amount: number;
  currency: string;
  paid_at: string;
  method: PaymentMethod;
  period_start: string | null;
  period_end: string | null;
  status: PaymentStatus;
  notes: string | null;
  recorded_by: string | null;
  provider: string | null;
  external_reference: string | null;
  provider_payment_id: string | null;
};

type ExerciseCategoryRow = {
  id: string;
  gym_id: string | null;
  name: string;
  slug: string;
  icon: string | null;
  sort_order: number;
  created_at: string;
};

type ExerciseRow = Timestamps & {
  id: string;
  gym_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  primary_muscle: string;
  secondary_muscles: string[];
  exercise_type: ExerciseType;
  equipment: string[];
  media_path: string | null;
  media_type: MediaType | null;
  technical_cues: string | null;
  difficulty: DifficultyLevel;
  is_active: boolean;
  created_by: string | null;
};

type RoutineRow = Timestamps & {
  id: string;
  gym_id: string;
  student_id: string | null;
  trainer_id: string | null;
  name: string;
  goal: string | null;
  split_type: RoutineSplitType;
  start_date: string | null;
  end_date: string | null;
  status: RoutineStatus;
  is_template: boolean;
  notes: string | null;
  version: number;
  published_at: string | null;
  created_by: string | null;
};

type RoutineDayRow = Timestamps & {
  id: string;
  gym_id: string;
  routine_id: string;
  name: string;
  day_order: number;
  weekday: number | null;
  muscle_focus: string | null;
};

type RoutineExerciseRow = Timestamps & {
  id: string;
  gym_id: string;
  routine_day_id: string;
  exercise_id: string;
  position: number;
  sets: number;
  reps_target: string | null;
  weight_target: number | null;
  rest_seconds: number;
  execution_type: ExecutionType;
  superset_group: string | null;
  notes: string | null;
};

type WorkoutSessionRow = Timestamps & {
  id: string;
  gym_id: string;
  student_id: string;
  routine_id: string | null;
  routine_version: number | null;
  status: WorkoutStatus;
  started_at: string;
  finished_at: string | null;
  notes: string | null;
  client_uuid: string;
  device_id: string | null;
  version: number;
  base_version: number;
};

type WorkoutExerciseRow = {
  id: string;
  gym_id: string;
  session_id: string;
  routine_exercise_id: string | null;
  exercise_id: string;
  position: number;
  notes: string | null;
  created_at: string;
};

type WorkoutSetRow = Timestamps & {
  id: string;
  gym_id: string;
  workout_exercise_id: string;
  set_number: number;
  reps_done: number | null;
  weight: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  completed: boolean;
  completed_at: string | null;
  client_id: string;
  updated_at_client: string;
};

type BodyMeasurementRow = Timestamps & {
  id: string;
  gym_id: string;
  student_id: string;
  measured_at: string;
  weight: number | null;
  height_cm: number | null;
  body_fat_pct: number | null;
  waist_cm: number | null;
  notes: string | null;
};

type NotificationRow = {
  id: string;
  gym_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  payload: Json;
  read_at: string | null;
  created_at: string;
};

type PushSubscriptionRow = {
  id: string;
  gym_id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
};

type SyncConflictRow = {
  id: string;
  gym_id: string;
  session_id: string;
  client_id: string;
  server_snapshot: Json;
  client_payload: Json;
  resolved_at: string | null;
  resolution: string | null;
  created_at: string;
};

type AuditLogRow = {
  id: number;
  gym_id: string;
  actor_user_id: string | null;
  action: AuditAction;
  entity_type: string;
  entity_id: string | null;
  before_data: Json | null;
  after_data: Json | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
};

type WebhookEventRow = {
  id: string;
  provider: string;
  event_id: string;
  payload: Json;
  processed_at: string;
};

type AttendanceLogRow = {
  id: string;
  gym_id: string;
  student_id: string;
  scanned_by: string | null;
  method: "qr" | "manual";
  status: "granted" | "warning";
  membership_status: string | null;
  checked_in_at: string;
  notes: string | null;
  created_at: string;
};

export type TrainingModality = "personalized" | "group";
export type TrainingBookingStatus = "booked" | "attended" | "cancelled";

type TrainingSlotRow = Timestamps & {
  id: string;
  gym_id: string;
  title: string;
  modality: TrainingModality;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  capacity: number;
  trainer_id: string | null;
  plan_id: string | null;
  location: string | null;
  notes: string | null;
  is_active: boolean;
};

type TrainingBookingRow = Timestamps & {
  id: string;
  gym_id: string;
  slot_id: string;
  student_id: string;
  booking_date: string;
  status: TrainingBookingStatus;
  booked_by: string | null;
  cancelled_at: string | null;
  notes: string | null;
};

export type LegalConsentRow = {
  id: string;
  gym_id: string;
  user_id: string;
  document_slug: string;
  document_version: string;
  accepted_at: string;
  user_agent: string | null;
};

export type DataSubjectRequestType =
  | "access"
  | "rectification"
  | "deletion"
  | "portability"
  | "objection"
  | "consent_revocation";

export type DataSubjectRequestStatus = "pending" | "in_progress" | "completed" | "rejected";

export type DataSubjectRequestRow = {
  id: string;
  gym_id: string;
  user_id: string;
  request_type: DataSubjectRequestType;
  details: string;
  status: DataSubjectRequestStatus;
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
};

export type PlatformSubscriptionRow = Timestamps & {
  id: string;
  gym_id: string;
  plan_name: string;
  amount: number;
  currency: string;
  billing_day: number;
  period_start: string;
  period_end: string;
  status: PlatformSubscriptionStatus;
  notes: string | null;
};

export type PlatformPaymentRow = Timestamps & {
  id: string;
  gym_id: string;
  subscription_id: string | null;
  amount: number;
  currency: string;
  paid_at: string;
  period_start: string;
  period_end: string;
  method: "transfer" | "mercadopago" | "card" | "cash" | "other";
  status: PaymentStatus;
  external_reference: string | null;
  notes: string | null;
  recorded_by: string | null;
};

export type Database = {
  public: {
    Tables: {
      gyms: TableDef<GymRow>;
      profiles: TableDef<ProfileRow>;
      gym_members: TableDef<GymMemberRow>;
      user_active_gym: TableDef<{ user_id: string; gym_id: string; updated_at: string }>;
      user_active_gym_sessions: TableDef<{
        user_id: string;
        session_id: string;
        gym_id: string;
        created_at: string;
      }>;
      trainers: TableDef<TrainerRow>;
      students: TableDef<StudentRow>;
      membership_plans: TableDef<MembershipPlanRow>;
      memberships: TableDef<MembershipRow>;
      payments: TableDef<PaymentRow>;
      exercise_categories: TableDef<ExerciseCategoryRow>;
      exercises: TableDef<ExerciseRow>;
      routines: TableDef<RoutineRow>;
      routine_days: TableDef<RoutineDayRow>;
      routine_exercises: TableDef<RoutineExerciseRow>;
      workout_sessions: TableDef<WorkoutSessionRow>;
      workout_exercises: TableDef<WorkoutExerciseRow>;
      workout_sets: TableDef<WorkoutSetRow>;
      body_measurements: TableDef<BodyMeasurementRow>;
      notifications: TableDef<NotificationRow>;
      push_subscriptions: TableDef<PushSubscriptionRow>;
      sync_conflicts: TableDef<SyncConflictRow, Omit<SyncConflictRow, "id" | "created_at" | "resolved_at" | "resolution">>;
      audit_logs: TableDef<AuditLogRow>;
      webhook_events: TableDef<WebhookEventRow>;
      attendance_logs: TableDef<AttendanceLogRow>;
      training_slots: TableDef<TrainingSlotRow>;
      training_bookings: TableDef<TrainingBookingRow>;
      legal_consents: TableDef<LegalConsentRow>;
      data_subject_requests: TableDef<DataSubjectRequestRow>;
      platform_subscriptions: TableDef<PlatformSubscriptionRow>;
      platform_payments: TableDef<PlatformPaymentRow>;
    };
    Views: Record<string, never>;
    Functions: {
      auth_context: { Args: Record<string, never>; Returns: { gym_id: string; role: MemberRole }[] };
      current_gym_id: { Args: Record<string, never>; Returns: string | null };
      has_role: { Args: { p_role: MemberRole }; Returns: boolean };
      is_super_admin: { Args: Record<string, never>; Returns: boolean };
      my_trainer_id: { Args: Record<string, never>; Returns: string | null };
      my_student_id: { Args: Record<string, never>; Returns: string | null };
      is_assigned_student: { Args: { p_student_id: string }; Returns: boolean };
      select_active_gym: { Args: { p_gym_id: string }; Returns: string };
      refresh_membership_statuses: { Args: Record<string, never>; Returns: undefined };
      apply_confirmed_payment: { Args: { p_payment_id: string }; Returns: string };
      notify_gym_user: {
        Args: {
          p_user_id: string;
          p_type: NotificationType;
          p_title: string;
          p_body: string | null;
          p_payload?: Json;
        };
        Returns: string;
      };
      archive_student_routines: {
        Args: { p_student_id: string; p_exclude_routine_id: string };
        Returns: number;
      };
      book_training_slot: {
        Args: { p_slot_id: string; p_booking_date: string; p_student_id?: string };
        Returns: string;
      };
      cancel_training_booking: {
        Args: { p_booking_id: string };
        Returns: string;
      };
      set_training_booking_attendance: {
        Args: { p_booking_id: string; p_attended: boolean };
        Returns: string;
      };
      training_slots_availability: {
        Args: { p_from_date: string; p_to_date: string };
        Returns: { slot_id: string; booking_date: string; reserved: number }[];
      };
      apply_platform_payment: {
        Args: {
          p_gym_id: string;
          p_amount: number;
          p_period_start: string;
          p_period_end: string;
          p_method?: string;
          p_notes?: string | null;
          p_external_reference?: string | null;
        };
        Returns: string;
      };
    };
    Enums: {
      member_role: MemberRole;
      entity_status: EntityStatus;
      membership_status: MembershipStatus;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      exercise_type: ExerciseType;
      difficulty_level: DifficultyLevel;
      media_type: MediaType;
      routine_split_type: RoutineSplitType;
      routine_status: RoutineStatus;
      execution_type: ExecutionType;
      workout_status: WorkoutStatus;
      notification_type: NotificationType;
      audit_action: AuditAction;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];

export type FieldErrors = Record<string, string[]>;
export type ValidationIssue = Pick<ZodIssue, "path" | "message">;

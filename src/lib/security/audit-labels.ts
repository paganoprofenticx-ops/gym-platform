/** Etiquetas legibles en español para eventos de auditoría. */
export function auditActionLabel(action: string): string {
  switch (action) {
    case "insert":
      return "Creación";
    case "update":
      return "Actualización";
    case "delete":
      return "Eliminación";
    case "publish":
      return "Publicación";
    case "confirm_payment":
      return "Pago confirmado";
    case "role_change":
      return "Cambio de rol";
    case "sync":
      return "Entreno sincronizado";
    case "settings_change":
      return "Ajuste de config.";
    case "login":
      return "Inicio de sesión";
    case "logout":
      return "Cierre de sesión";
    case "invite":
      return "Invitación enviada";
    default:
      return action;
  }
}

export function auditEntityLabel(entity: string): string {
  switch (entity) {
    case "students":
      return "Alumnos";
    case "trainers":
      return "Entrenadores";
    case "routines":
      return "Rutinas";
    case "exercises":
      return "Ejercicios";
    case "payments":
      return "Pagos";
    case "memberships":
      return "Membresías";
    case "membership_plans":
      return "Planes";
    case "workout_sessions":
      return "Sesiones";
    case "gym_members":
      return "Usuarios";
    case "gyms":
      return "Gimnasios";
    case "legal_consents":
      return "Consentimientos legales";
    case "data_subject_requests":
      return "Solicitudes de derechos";
    case "auth.session":
      return "Sesión";
    case "auth.user":
      return "Cuenta";
    default:
      return entity;
  }
}

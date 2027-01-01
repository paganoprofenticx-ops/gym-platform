/**
 * Contenido legal versionado de KINETIC. Es la única fuente de verdad para las
 * páginas públicas `/legal/*` y para el registro de consentimientos de la BD.
 * Cambiar `LEGAL_VERSION` exige una nueva aceptación explícita de los usuarios.
 */

export const LEGAL_VERSION = "2027-01-01";

export type LegalTable = { headers: string[]; rows: string[][] };
export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: LegalTable;
};
export type LegalDocument = {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  effectiveDate: string;
  version: string;
  /** Requiere aceptación registrada en `legal_consents` para usar la plataforma. */
  requiresConsent: boolean;
  sections: LegalSection[];
};

/** Datos del responsable del tratamiento: deben configurarse antes de publicar. */
export function getLegalEntity(): {
  name: string | null;
  details: string | null;
  contactEmail: string | null;
  configured: boolean;
} {
  const name = process.env.NEXT_PUBLIC_LEGAL_ENTITY_NAME?.trim() || null;
  const details = process.env.NEXT_PUBLIC_LEGAL_ENTITY_DETAILS?.trim() || null;
  const fromEnv = process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim() || null;
  const vapidSubject = process.env.VAPID_SUBJECT?.trim() || "";
  const fromVapid = vapidSubject.toLowerCase().startsWith("mailto:")
    ? vapidSubject.slice(7).trim()
    : null;
  const contactEmail = fromEnv || fromVapid || null;
  return {
    name,
    details,
    contactEmail,
    configured: Boolean(name && details && contactEmail),
  };
}

export const LEGAL_ENTITY_PLACEHOLDER =
  "[Pendiente de completar por el titular del gimnasio antes de la puesta en producción]";

const TERMINOS: LegalDocument = {
  slug: "terminos",
  title: "Términos y Condiciones de Uso y de Membresía",
  shortTitle: "Términos y condiciones",
  description:
    "Reglas de acceso a KINETIC, alta por invitación, membresías, cobros, pase QR, turnos y cancelación.",
  effectiveDate: "2027-01-01",
  version: LEGAL_VERSION,
  requiresConsent: true,
  sections: [
    {
      heading: "1. Identificación del proveedor y ámbito",
      paragraphs: [
        "KINETIC es una plataforma web y PWA de gestión para gimnasios y de acompañamiento de entrenamiento para sus alumnos. El titular del servicio es el gimnasio que figura en la cabecera de la aplicación y los datos identificatorios indicados en el Aviso Legal.",
        "Estos Términos regulan el acceso y uso de la plataforma por parte de administradores, entrenadores y alumnos, así como la contratación y vigencia de las membresías del gimnasio.",
        `Versión vigente: ${LEGAL_VERSION}. Al ingresar y aceptar estos documentos, el usuario declara haberlos leído y comprenderlos.`,
      ],
    },
    {
      heading: "2. Alta de cuentas: acceso por invitación",
      paragraphs: [
        "El registro público está desactivado. Las cuentas se crean únicamente por invitación enviada por un administrador del gimnasio, quien asigna el rol y vincula la cuenta con el gimnasio correspondiente.",
        "El usuario es responsable de mantener la confidencialidad de sus credenciales y de notificar de inmediato cualquier uso no autorizado. Se recomienda activar la verificación en dos pasos (MFA) en las cuentas administrativas.",
      ],
    },
    {
      heading: "3. Membresías, precios y formas de pago",
      paragraphs: [
        "Los planes, precios en pesos argentinos (ARS), duración y beneficios se publican en la plataforma antes de la contratación. El pago de las membresías se realiza en el local del gimnasio en efectivo, transferencia o medio acordado, y es registrado por el administrador; la membresía se activa o renueva al confirmarse el cobro.",
        "Los cobros online preexistentes a través de Mercado Pago se confirman únicamente cuando el webhook firmado y la consulta a la API oficial de Mercado Pago acreditan un pago aprobado con importe y moneda coincidentes. Nunca se activa una membresía sobre pagos simulados, pendientes, anulados o reembolsados.",
        "El vencimiento de la membresía se calcula a partir de la fecha de fin registrada; el sistema ejecuta una renovación/expiración automática diaria y notifica al alumno. Sin membresía activa se restringen el entrenamiento, el pase QR y las mediciones, sin perjuicio de los derechos de consulta de datos.",
      ],
    },
    {
      heading: "4. Derecho de arrepentimiento y cancelación",
      bullets: [
        "Cuando la contratación se realice por medios electrónicos a distancia, el consumidor puede revocar la aceptación dentro de los diez (10) días hábiles contados desde la recepción de la confirmación, conforme al artículo 1113 del Código Civil y Comercial de la Nación y la Ley 24.240 de Defensa del Consumidor, sin expresión de causa y sin penalidad, salvo las excepciones legales.",
        "Para solicitar la revocación, la baja de la membresía o el reembolso, escribí al correo de contacto indicado en el Aviso Legal indicando tu nombre, DNI y número de membresía. El gimnasio documentará la solicitud y responderá dentro de los plazos legales.",
        "La baja voluntaria NO elimina automáticamente los registros de pagos, facturación ni obligaciones impositivas que deban conservarse por ley; el tratamiento de los datos personales se rige por la Política de Privacidad.",
      ],
    },
    {
      heading: "5. Pase QR, asistencia y turnos",
      bullets: [
        "El pase QR de acceso es personal, intransferible y de validez breve (token firmado con expiración corta). Está disponible solo para alumnos con membresía activa y su uso queda registrado en el libro de asistencia del gimnasio con fines de control de acceso y seguridad.",
        "Está prohibido compartir, capturar o reenviar el pase a terceros, así como intentar eludir el control de acceso. El gimnasio puede suspender el acceso ante usos indebidos.",
        "Las reservas de turnos están sujetas a cupo, ventana de reserva y requisitos de plan definidos por el gimnasio. La cancelación anticipada libera el cupo; la inasistencia reiterada puede ser registrada por el personal.",
      ],
    },
    {
      heading: "6. Obligaciones de los usuarios y uso prohibido",
      bullets: [
        "Usar la plataforma solo para fines lícitos y vinculados a la relación con el gimnasio.",
        "No intentar acceder a datos de otros gimnasios ni escalar roles, no automatizar consultas masivas ni realizar ingeniería inversa, fraude o suplantación de identidad.",
        "No subir contenido ilícito, discriminatorio, de terceros sin autorización ni archivos que contengan malware. El material de ejercicios es propiedad del gimnasio o de quien lo aportó.",
      ],
    },
    {
      heading: "7. Propiedad intelectual",
      paragraphs: [
        "El código, diseño, marcas, nombres y contenidos propios de KINETIC pertenecen a sus respectivos titulares y se encuentran protegidos por la legislación Argentina y tratados internacionales. Se otorga una licencia limitada, personal, no exclusiva e intransferible para usar la plataforma durante la vigencia de la relación con el gimnasio.",
        "Las licencias de los componentes de terceros se detallan en la sección «Avisos de terceros y licencias».",
      ],
    },
    {
      heading: "8. Disponibilidad, modificaciones y responsabilidad",
      paragraphs: [
        "La plataforma se ofrece «tal cual» y se esfuerza por mantener disponibilidad y exactitud, sin garantizar ausencia total de interrupciones por mantenimiento, fallas de red o servicios de terceros. Los registros de entrenamiento en modo offline se sincronizan al recuperar la conexión.",
        "KINETIC y el gimnasio no son prestadores de servicios médicos. Las rutinas, mediciones y sugerencias de entrenamiento no constituyen diagnóstico ni tratamiento médico; ante cualquier condición de salud o lesión, consultá a un profesional habilitado.",
        "Nada en estos Términos limita derechos irrenunciables del consumidor ni responsabilidad que no pueda excluirse legalmente. Los cambios sustanciales se notificarán con al menos 15 días de anticipación y, cuando corresponda, requerirán nueva aceptación.",
      ],
    },
    {
      heading: "9. Ley aplicable y jurisdicción",
      paragraphs: [
        "Estos Términos se rigen por la legislación de la República Argentina, en particular el Código Civil y Comercial de la Nación, la Ley 24.240 de Defensa del Consumidor y la Ley 25.326 de Protección de Datos Personales (con las modificaciones de la Ley 27.699). En materia de consumo, los conflictos se someten a la jurisdicción que corresponda conforme al artículo 1112 del CCyC y normas concordantes.",
      ],
    },
  ],
};

const PRIVACIDAD: LegalDocument = {
  slug: "privacidad",
  title: "Política de Privacidad y Protección de Datos Personales",
  shortTitle: "Privacidad y datos",
  description:
    "Qué datos tratamos, con qué base legal, por cuánto tiempo, con quién los compartimos y cómo ejercer tus derechos.",
  effectiveDate: "2027-01-01",
  version: LEGAL_VERSION,
  requiresConsent: true,
  sections: [
    {
      heading: "1. Responsable del tratamiento y normativa aplicable",
      paragraphs: [
        "El responsable del tratamiento de los datos personales es el gimnasio identificado en el Aviso Legal, en su carácter de controlador de los datos de sus administradores, entrenadores y alumnos. KINETIC actúa como plataforma tecnológica y encargada del tratamiento conforme al contrato celebrado con cada gimnasio (artículos 33 y concordantes de la Ley 25.326).",
        "Esta política se dicta conforme a la Ley 25.326 de Protección de Datos Personales y sus modificaciones (Ley 27.699), la Ley 24.240 de Defensa del Consumidor y, cuando resulte aplicable por la residencia del titular, al Reglamento General de Protección de Datos (UE) 2016/679 (GDPR).",
        "Contacto para ejercer derechos y consultas de privacidad: " +
          (getLegalEntity().contactEmail ?? LEGAL_ENTITY_PLACEHOLDER) +
          ".",
      ],
    },
    {
      heading: "2. Principios y minimización",
      bullets: [
        "Tratamos solo los datos necesarios para gestionar la relación con el gimnasio, la asistencia, las reservas, las rutinas y los cobros.",
        "No vendemos datos personales, no los cedemos con fines publicitarios y no incorporamos rastreadores de analítica ni de publicidad.",
        "El acceso está limitado por rol y por gimnasio (aislamiento multi-tenant mediante políticas RLS en PostgreSQL), con auditoría append-only de operaciones sensibles.",
      ],
    },
    {
      heading: "3. Datos que recopilamos",
      table: {
        headers: ["Categoría", "Ejemplos", "Quiénes"],
        rows: [
          ["Identificación y contacto", "Nombre, apellido, correo electrónico, teléfono, dirección, DNI", "Alumnos, entrenadores, administradores"],
          ["Cuenta y acceso", "Correo, contraseña (hash en Supabase Auth), rol, gimnasio activo, fecha de último ingreso", "Todos los usuarios"],
          ["Asistencia y control de acceso", "Registros de ingreso con fecha/hora, pase QR temporario, IP y User-Agent en auditoría", "Alumnos y personal"],
          ["Entrenamiento y progreso", "Rutinas, series, repeticiones, cargas, RPE, sesiones, mediciones corporales y peso", "Alumnos y entrenadores asignados"],
          ["Membresías y cobros", "Plan, vigencia, pagos confirmados, importes en ARS, referencias de Mercado Pago (si aplica)", "Alumnos y administradores"],
          ["Turnos", "Horarios, reservas, cancelaciones y asistencia a clases", "Alumnos y personal"],
          ["Notificaciones", "Suscripciones Web Push (endpoint, claves públicas del dispositivo), preferencias y avisos", "Usuarios que activen avisos"],
          ["Consentimientos y solicitudes", "Versión y fecha de aceptación legal, solicitudes de derechos y su resolución", "Todos los usuarios"],
        ],
      },
    },
    {
      heading: "4. Datos sensibles y consentimiento expreso",
      paragraphs: [
        "Las mediciones corporales, el registro de entrenamiento y las fichas de actividad física pueden revelar información sobre la salud o condición física del titular y, por ello, se tratan como datos personales sensibles conforme al artículo 21 de la Ley 25.326 y al artículo 9 del GDPR.",
        "El tratamiento de estos datos requiere tu consentimiento expreso, libre, informado y específico, que se registra en la plataforma junto a la versión de esta política aceptada. Podés revocarlo en cualquier momento desde «Mi perfil» o escribiendo al correo de privacidad; la revocación no afecta la licitud del tratamiento previo ni los registros que deban conservarse por obligación legal.",
        "El DNI se utiliza exclusivamente para identificar al alumno en el pase de acceso y en la ficha del gimnasio, y no se muestra públicamente a otros alumnos.",
      ],
    },
    {
      heading: "5. Finalidades y base de tratamiento",
      table: {
        headers: ["Finalidad", "Base legal (Ley 25.326 / GDPR)"],
        rows: [
          ["Gestión de cuentas, invitaciones y control de acceso", "Ejecución del contrato / relación precontractual (art. 6.1.b GDPR); consentimiento para datos sensibles"],
          ["Gestión de membresías, cobros y obligaciones fiscales", "Ejecución del contrato y cumplimiento de obligaciones legales (art. 6.1.b y c GDPR)"],
          ["Registro de rutinas, entrenamientos y mediciones", "Consentimiento expreso para datos sensibles (art. 21 Ley 25.326; art. 9.2.a GDPR)"],
          ["Gestión de turnos, reservas y asistencia", "Ejecución del contrato e interés legítimo del gimnasio para organizar la operatoria"],
          ["Notificaciones push de rutinas y vencimientos", "Consentimiento opt-in del usuario al activar avisos"],
          ["Auditoría de seguridad y prevención de fraude", "Interés legítimo y cumplimiento de obligaciones de seguridad (art. 32 GDPR)"],
        ],
      },
    },
    {
      heading: "6. Encargados, destinatarios y transferencias",
      paragraphs: [
        "Los datos se alojan en la infraestructura de Supabase (PostgreSQL, Auth, Storage), con despliegue en Vercel. Los pagos online preexistentes se gestionan con Mercado Pago y las notificaciones push con los servicios de cada proveedor de dispositivo (FCM, APNs, Mozilla, Windows). El detalle de cada servicio figura en «Avisos de terceros y licencias».",
        "El acceso a los datos está restringido al personal autorizado del gimnasio conforme a su rol. Solo se divulgan a terceros cuando existe obligación legal, requerimiento judicial o autorización expresa del titular. Si los servicios contratados implican transferencias internacionales, se utilizan las cláusulas contractuales estándar y garantías previstas en la normativa aplicable, y se documentan los acuerdos de procesamiento de datos (DPA) correspondientes.",
      ],
    },
    {
      heading: "7. Almacenamiento en el dispositivo y cookies",
      paragraphs: [
        "La aplicación utiliza cookies estrictamente necesarias para mantener la sesión de autenticación (cookies `sb-*` de Supabase). No utiliza cookies publicitarias ni de análisis de terceros. Para el funcionamiento sin conexión, guarda datos de tu propia cuenta en IndexedDB y páginas privadas en la caché del Service Worker, que se eliminan al cerrar sesión. Más detalles en la Política de Cookies.",
      ],
    },
    {
      heading: "8. Plazos de conservación",
      table: {
        headers: ["Registro", "Criterio de retención"],
        rows: [
          ["Datos de cuenta y perfil", "Durante la relación con el gimnasio; se eliminan o anonimizan al baja, salvo obligaciones legales"],
          ["Pagos, membresías y comprobantes", "Hasta 10 años conforme a obligaciones fiscales y contables en Argentina"],
          ["Asistencia, turnos y entrenamientos", "Durante la vigencia de la relación y hasta 12 meses posterior para historial y consultas, salvo solicitud anticipada de supresión"],
          ["Registros de auditoría y consentimientos", "Hasta 24 meses para trazabilidad de seguridad y prueba de consentimiento, o más si una norma lo exige"],
          ["Suscripciones Web Push", "Hasta que el usuario las desactive o el proveedor las rechace (404/410)"],
          ["Solicitudes de derechos", "Hasta 24 meses para acreditar la gestión y respuesta dentro de plazo"],
        ],
      },
    },
    {
      heading: "9. Derechos del titular y canal de solicitudes",
      paragraphs: [
        "Podés solicitar gratuitamente el acceso, la rectificación, la actualización, la supresión, la oposición, la limitación y la portabilidad de tus datos personales, así como revocar los consentimientos otorgados, desde la sección «Mis datos y derechos» de tu perfil o por correo electrónico al contacto de privacidad.",
        "La solicitud debe identificarte de manera suficiente para evitar divulgaciones indebidas. El responsable responderá dentro de los diez (10) días hábiles previstos por la Ley 25.326 (o dentro de un mes en el marco del GDPR), prorrogables por plazos legales debidamente fundados. Si la solicitud es denegada, se informarán las razones y la vía de reclamo ante la Agencia de Acceso a la Información Pública (AAIP) o la autoridad de control competente.",
        "La supresión total puede estar limitada por obligaciones legales de conservación de datos fiscales, contables o de seguridad; en esos casos los datos se bloquean para cualquier uso ajeno a dicha obligación.",
      ],
    },
    {
      heading: "10. Seguridad y brechas de datos",
      paragraphs: [
        "Se aplican medidas técnicas y organizativas acordes al riesgo: cifrado en tránsito (TLS/HSTS), contraseñas hasheadas, políticas RLS por gimnasio, CSP con nonce, rate limiting, auditoría append-only, backups y control de acceso por rol.",
        "Ante una violación de seguridad que pueda afectar derechos y libertades de los titulares, se activa el plan de respuesta documentado, se notifica sin demora a la AAIP y, cuando corresponda, a los afectados y a las autoridades competentes en los plazos legales (72 horas bajo GDPR).",
      ],
    },
    {
      heading: "11. Menores y cambios de la política",
      paragraphs: [
        "El servicio está destinado a personas mayores de 18 años o, en su defecto, requiere autorización y supervisión de su tutor legal conforme a la normativa vigente. El gimnasio debe verificar esta condición al incorporar alumnos menores.",
        "Toda modificación sustancial de esta política se publicará en esta misma dirección con nueva fecha de vigencia y, cuando afecte datos sensibles o finalidades, se solicitará una nueva aceptación expresa.",
      ],
    },
  ],
};

const COOKIES: LegalDocument = {
  slug: "cookies",
  title: "Política de Cookies y Almacenamiento Local",
  shortTitle: "Cookies",
  description: "Cookies esenciales de sesión, almacenamiento offline y caché del Service Worker.",
  effectiveDate: "2027-01-01",
  version: LEGAL_VERSION,
  requiresConsent: false,
  sections: [
    {
      heading: "1. Alcance",
      paragraphs: [
        "Esta política describe los mecanismos de almacenamiento que utiliza KINETIC en tu navegador o dispositivo. La plataforma no usa cookies de publicidad, perfilado comercial ni herramientas de analítica de terceros.",
      ],
    },
    {
      heading: "2. Cookies estrictamente necesarias",
      table: {
        headers: ["Nombre / prefijo", "Finalidad", "Duración", "Origen"],
        rows: [
          ["sb-<ref>-auth-token*", "Mantener la sesión autenticada de Supabase Auth y permitir el acceso a rutas privadas", "Sesión / refresh token hasta expiración configurada en Supabase", "Propia (Supabase Auth)"],
        ],
      },
      paragraphs: [
        "Al ser imprescindibles para prestar el servicio solicitado, estas cookies no requieren consentimiento publicitario; al cerrar sesión se eliminan localmente.",
      ],
    },
    {
      heading: "3. Almacenamiento local y caché offline (PWA)",
      bullets: [
        "IndexedDB (`idb`): guarda únicamente los datos de tu propia cuenta necesarios para entrenar sin conexión (sesiones, series y captura local de rutina). Los registros pendientes se envían al servidor al recuperar conexión.",
        "Cache Storage del Service Worker: conserva recursos estáticos (íconos, CSS/JS de la versión desplegada) y, solo para navegación autenticada, HTML privado marcado con `X-Kinetic-Private: 1`. Nunca se cachean respuestas `/api/` ni se comparte caché privada entre usuarios: al cerrar sesión o abrir `/login` se borra la caché privada.",
        "Notificaciones Web Push: si activás los avisos, el navegador almacena el endpoint y las claves de tu suscripción en el servidor para poder enviarte notificaciones; podés desactivarlas en cualquier momento desde «Avisos».",
      ],
    },
    {
      heading: "4. Cómo gestionar o desactivar el almacenamiento",
      paragraphs: [
        "Podés eliminar cookies y datos de sitio desde la configuración de privacidad de tu navegador. Si bloqueás las cookies esenciales no será posible iniciar sesión; si desactivás el almacenamiento offline o el Service Worker, la app seguirá funcionando con conexión pero sin modo sin conexión ni instalación como PWA.",
      ],
    },
  ],
};

const AVISO_LEGAL: LegalDocument = {
  slug: "aviso-legal",
  title: "Aviso Legal",
  shortTitle: "Aviso legal",
  description: "Identificación del titular, régimen de responsabilidad y propiedad intelectual.",
  effectiveDate: "2027-01-01",
  version: LEGAL_VERSION,
  requiresConsent: false,
  sections: [
    {
      heading: "1. Datos identificatorios del titular",
      paragraphs: [
        "Denominación / razón social: " + (getLegalEntity().name ?? LEGAL_ENTITY_PLACEHOLDER) + ".",
        "CUIT, domicilio y demás datos registrales: " +
          (getLegalEntity().details ?? LEGAL_ENTITY_PLACEHOLDER) +
          ".",
        "Correo electrónico de contacto: " +
          (getLegalEntity().contactEmail ?? LEGAL_ENTITY_PLACEHOLDER) +
          ".",
        "Estos datos deben ser completados por el titular del gimnasio antes de publicar la plataforma y mantenerse actualizados.",
      ],
    },
    {
      heading: "2. Objeto",
      paragraphs: [
        "El sitio y la aplicación KINETIC tienen por objeto ofrecer a los gimnasios un sistema de gestión de socios, membresías, pagos, asistencia, turnos y rutinas, y a sus alumnos un espacio personal de entrenamiento y seguimiento.",
      ],
    },
    {
      heading: "3. Propiedad intelectual e industrial",
      paragraphs: [
        "Los contenidos, marcas, logotipos, textos, diseño, código fuente y bases de datos propios de KINETIC se encuentran protegidos por la Ley 11.723 de Propiedad Intelectual, la Ley 22.362 de Marcas y normas internacionales. Queda prohibida su reproducción, distribución, comunicación pública o transformación sin autorización escrita del titular.",
        "Los componentes de terceros se identifican y licencian conforme a «Avisos de terceros y licencias».",
      ],
    },
    {
      heading: "4. Enlaces y servicios de terceros",
      paragraphs: [
        "Cuando la plataforma enlace sitios o servicios externos (por ejemplo, Mercado Pago o proveedores de notificaciones del sistema), no controla sus contenidos ni políticas y no asume responsabilidad por ellos; se aplican los términos de cada proveedor.",
      ],
    },
    {
      heading: "5. Responsabilidad y legislación aplicable",
      paragraphs: [
        "Se procura la exactitud y disponibilidad de la información publicada, sin perjuicio de errores materiales o interrupciones técnicas. El uso de la plataforma implica la aceptación de los Términos y Condiciones y de la Política de Privacidad.",
        "Este Aviso Legal se rige por la legislación de la República Argentina.",
      ],
    },
  ],
};

const LICENCIAS: LegalDocument = {
  slug: "licencias",
  title: "Avisos de terceros y licencias",
  shortTitle: "Licencias",
  description:
    "Software libre, tipografías y servicios externos utilizados por KINETIC, con sus licencias y enlaces.",
  effectiveDate: "2027-01-01",
  version: LEGAL_VERSION,
  requiresConsent: false,
  sections: [
    {
      heading: "1. Compromiso de cumplimiento",
      paragraphs: [
        "KINETIC respeta las obligaciones de atribución y conservación de avisos de licencia de cada componente de terceros. El inventario siguiente se genera automáticamente desde package.json y los metadatos de node_modules en cada cambio de dependencias, y se verifica en los controles de cumplimiento.",
        "KINETIC es software propietario: el acceso a la plataforma no otorga derechos sobre el código propio ni sobre marcas de terceros.",
      ],
    },
    {
      heading: "2. Servicios externos",
      paragraphs: [
        "Los proveedores de infraestructura, pagos y notificaciones figuran con su función y el marco contractual o de licencia aplicable. Consumimos estos servicios sin modificar su software.",
      ],
    },
    {
      heading: "3. Dependencias npm",
      paragraphs: [
        "La tabla de dependencias incluye versión instalada, licencia declarada por cada paquete y si corresponde a producción o desarrollo/pruebas. El detalle completo también se publica en docs/legal/TERCEROS_LICENCIAS.md del repositorio.",
      ],
    },
    {
      heading: "4. Tipografías y licencias copyleft débiles",
      paragraphs: [
        "Las tipografías se auto-alojan en el build mediante next/font/google bajo SIL OFL 1.1; el navegador no carga fuentes desde googleapis.com.",
        "web-push se distribuye bajo MPL-2.0 (copyleft débil por archivo). KINETIC lo utiliza sin modificar sus fuentes, por lo que no debe publicar código modificado de ese paquete; si se modificara, los archivos afectados deberán publicarse bajo MPL-2.0.",
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS: readonly LegalDocument[] = [
  TERMINOS,
  PRIVACIDAD,
  COOKIES,
  AVISO_LEGAL,
  LICENCIAS,
];

export function getLegalDocument(slug: string): LegalDocument | undefined {
  return LEGAL_DOCUMENTS.find((doc) => doc.slug === slug);
}

export const CONSENT_REQUIRED_SLUGS = LEGAL_DOCUMENTS.filter((doc) => doc.requiresConsent).map(
  (doc) => doc.slug,
);

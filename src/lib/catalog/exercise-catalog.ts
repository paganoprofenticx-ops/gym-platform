/**
 * Catálogo base precargado para gimnasios. Son sugerencias (no bloqueantes):
 * se pueden editar o ampliar desde la UI.
 */

export type CatalogCategory = { name: string; slug: string; icon: string; sort_order: number };

export type CatalogExercise = {
  name: string;
  category_slug: string;
  primary_muscle: string;
  secondary_muscles: string[];
  exercise_type: "strength" | "cardio" | "mobility" | "bodyweight" | "functional";
  equipment: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  technical_cues?: string;
  media_path?: string;
};

const catalogImage = (filename: string) => `/imagenes/${encodeURIComponent(filename)}`;

export const MUSCLE_GROUPS = [
  "Pecho",
  "Espalda",
  "Hombros",
  "Bíceps",
  "Tríceps",
  "Antebrazos",
  "Cuádriceps",
  "Isquiotibiales",
  "Glúteos",
  "Pantorrillas",
  "Abdominales",
  "Oblicuos",
  "Lumbar",
  "Cadera",
  "Aductores",
  "Trapecio",
  "Cuerpo completo",
  "Cardio",
] as const;

export const EQUIPMENT_OPTIONS = [
  "Peso corporal",
  "Barra",
  "Mancuernas",
  "Kettlebell",
  "Polea",
  "Máquina",
  "Smith",
  "Banda elástica",
  "TRX",
  "Banco",
  "Caja pliométrica",
  "Soga",
  "Rueda abdominal",
  "Balón medicinal",
  "Disco",
  "Barra dominadas",
  "Cinta",
  "Bicicleta",
  "Elíptico",
  "Remo",
] as const;

export const FOCUS_OPTIONS = [
  "Cuerpo completo",
  "Pecho y tríceps",
  "Espalda y bíceps",
  "Piernas",
  "Hombros y brazos",
  "Glúteos y piernas",
  "Tren superior",
  "Tren inferior",
  "Push",
  "Pull",
  "Core",
  "Cardio",
  "Movilidad",
  "Fuerza",
  "Hipertrofia",
  "Resistencia",
] as const;

export const DEFAULT_CATEGORIES: CatalogCategory[] = [
  { name: "Pecho", slug: "pecho", icon: "pecho", sort_order: 1 },
  { name: "Espalda", slug: "espalda", icon: "espalda", sort_order: 2 },
  { name: "Piernas", slug: "piernas", icon: "piernas", sort_order: 3 },
  { name: "Hombros", slug: "hombros", icon: "hombros", sort_order: 4 },
  { name: "Brazos", slug: "brazos", icon: "brazos", sort_order: 5 },
  { name: "Core", slug: "core", icon: "core", sort_order: 6 },
  { name: "Cardio", slug: "cardio", icon: "cardio", sort_order: 7 },
  { name: "Movilidad", slug: "movilidad", icon: "movilidad", sort_order: 8 },
  { name: "Cuerpo completo", slug: "cuerpo-completo", icon: "fullbody", sort_order: 9 },
];

export const DEFAULT_EXERCISES: CatalogExercise[] = [
  { name: "Press de banca", category_slug: "pecho", primary_muscle: "Pecho", secondary_muscles: ["Tríceps", "Hombros"], exercise_type: "strength", equipment: ["Barra", "Banco"], difficulty: "intermediate", technical_cues: "Pies firmes, escápulas retraídas y barra al pecho controlada.", media_path: catalogImage("Press_banca.gif") },
  { name: "Press inclinado con mancuernas", category_slug: "pecho", primary_muscle: "Pecho", secondary_muscles: ["Hombros", "Tríceps"], exercise_type: "strength", equipment: ["Mancuernas", "Banco"], difficulty: "intermediate", media_path: catalogImage("Press_inclinado_mancuernas.gif") },
  { name: "Aperturas con mancuernas", category_slug: "pecho", primary_muscle: "Pecho", secondary_muscles: ["Hombros"], exercise_type: "strength", equipment: ["Mancuernas", "Banco"], difficulty: "beginner", media_path: catalogImage("Aperturas con mancuernas.gif") },
  { name: "Peck deck", category_slug: "pecho", primary_muscle: "Pecho", secondary_muscles: ["Hombros"], exercise_type: "strength", equipment: ["Máquina"], difficulty: "beginner", media_path: catalogImage("Peck_deck.gif") },
  { name: "Flexiones de brazos", category_slug: "pecho", primary_muscle: "Pecho", secondary_muscles: ["Tríceps", "Hombros", "Abdominales"], exercise_type: "bodyweight", equipment: ["Peso corporal"], difficulty: "beginner", media_path: catalogImage("Flexiones_de_brazos.gif") },
  { name: "Dominadas", category_slug: "espalda", primary_muscle: "Espalda", secondary_muscles: ["Bíceps", "Antebrazos"], exercise_type: "bodyweight", equipment: ["Barra dominadas"], difficulty: "advanced", media_path: catalogImage("Dominadas.gif") },
  { name: "Remo con barra", category_slug: "espalda", primary_muscle: "Espalda", secondary_muscles: ["Bíceps", "Lumbar"], exercise_type: "strength", equipment: ["Barra"], difficulty: "intermediate", media_path: catalogImage("Remo_con_barra.gif") },
  { name: "Jalón al pecho", category_slug: "espalda", primary_muscle: "Espalda", secondary_muscles: ["Bíceps"], exercise_type: "strength", equipment: ["Polea", "Máquina"], difficulty: "beginner", media_path: catalogImage("Jalón_al_pecho.gif") },
  { name: "Remo en polea baja", category_slug: "espalda", primary_muscle: "Espalda", secondary_muscles: ["Bíceps", "Hombros"], exercise_type: "strength", equipment: ["Polea", "Máquina"], difficulty: "beginner", media_path: catalogImage("Remo_polea_baja.gif") },
  { name: "Sentadilla", category_slug: "piernas", primary_muscle: "Cuádriceps", secondary_muscles: ["Glúteos", "Isquiotibiales", "Lumbar"], exercise_type: "strength", equipment: ["Barra"], difficulty: "intermediate", technical_cues: "Rodillas alineadas, espalda neutra y profundidad controlada.", media_path: catalogImage("Sentadilla.gif") },
  { name: "Prensa de piernas", category_slug: "piernas", primary_muscle: "Cuádriceps", secondary_muscles: ["Glúteos"], exercise_type: "strength", equipment: ["Máquina"], difficulty: "beginner", media_path: catalogImage("Prensa_de_piernas.gif") },
  { name: "Peso muerto rumano", category_slug: "piernas", primary_muscle: "Isquiotibiales", secondary_muscles: ["Glúteos", "Lumbar"], exercise_type: "strength", equipment: ["Barra"], difficulty: "intermediate", media_path: catalogImage("Peso_muerto_rumano.gif") },
  { name: "Zancadas", category_slug: "piernas", primary_muscle: "Cuádriceps", secondary_muscles: ["Glúteos", "Isquiotibiales"], exercise_type: "strength", equipment: ["Mancuernas"], difficulty: "beginner", media_path: catalogImage("Zancadas.gif") },
  { name: "Hip thrust", category_slug: "piernas", primary_muscle: "Glúteos", secondary_muscles: ["Isquiotibiales"], exercise_type: "strength", equipment: ["Barra", "Banco"], difficulty: "intermediate", media_path: catalogImage("Hip_thrust.gif") },
  { name: "Elevación de talones", category_slug: "piernas", primary_muscle: "Pantorrillas", secondary_muscles: [], exercise_type: "strength", equipment: ["Máquina"], difficulty: "beginner", media_path: catalogImage("Elevación_de_talones.gif") },
  { name: "Press militar", category_slug: "hombros", primary_muscle: "Hombros", secondary_muscles: ["Tríceps"], exercise_type: "strength", equipment: ["Barra"], difficulty: "intermediate", media_path: catalogImage("Press_militar.gif") },
  { name: "Elevaciones laterales", category_slug: "hombros", primary_muscle: "Hombros", secondary_muscles: [], exercise_type: "strength", equipment: ["Mancuernas"], difficulty: "beginner", media_path: catalogImage("Elevaciones_laterales.gif") },
  { name: "Pájaros", category_slug: "hombros", primary_muscle: "Hombros", secondary_muscles: ["Espalda"], exercise_type: "strength", equipment: ["Mancuernas"], difficulty: "beginner", media_path: catalogImage("Pájaros.gif") },
  { name: "Curl con barra", category_slug: "brazos", primary_muscle: "Bíceps", secondary_muscles: ["Antebrazos"], exercise_type: "strength", equipment: ["Barra"], difficulty: "beginner", media_path: catalogImage("Curl_con_barra.gif") },
  { name: "Curl martillo", category_slug: "brazos", primary_muscle: "Bíceps", secondary_muscles: ["Antebrazos"], exercise_type: "strength", equipment: ["Mancuernas"], difficulty: "beginner", media_path: catalogImage("Curl_martillo.gif") },
  { name: "Extensión de tríceps en polea", category_slug: "brazos", primary_muscle: "Tríceps", secondary_muscles: [], exercise_type: "strength", equipment: ["Polea"], difficulty: "beginner", media_path: catalogImage("Extensión_tríceps_en_polea.gif") },
  { name: "Fondos en paralelas", category_slug: "brazos", primary_muscle: "Tríceps", secondary_muscles: ["Pecho", "Hombros"], exercise_type: "bodyweight", equipment: ["Peso corporal"], difficulty: "intermediate", media_path: catalogImage("Fondos_en_paralelas.gif") },
  { name: "Plancha", category_slug: "core", primary_muscle: "Abdominales", secondary_muscles: ["Lumbar", "Hombros"], exercise_type: "bodyweight", equipment: ["Peso corporal"], difficulty: "beginner", media_path: catalogImage("Plancha.gif") },
  { name: "Crunch abdominal", category_slug: "core", primary_muscle: "Abdominales", secondary_muscles: [], exercise_type: "bodyweight", equipment: ["Peso corporal"], difficulty: "beginner", media_path: catalogImage("Crunch_abdominal.gif") },
  { name: "Elevación de piernas", category_slug: "core", primary_muscle: "Abdominales", secondary_muscles: ["Cadera"], exercise_type: "bodyweight", equipment: ["Peso corporal"], difficulty: "intermediate", media_path: catalogImage("Elevación_de_piernas.gif") },
  { name: "Caminata en cinta", category_slug: "cardio", primary_muscle: "Cardio", secondary_muscles: ["Piernas"], exercise_type: "cardio", equipment: ["Cinta"], difficulty: "beginner", media_path: catalogImage("Caminata_en_cinta.gif") },
  { name: "Bicicleta fija", category_slug: "cardio", primary_muscle: "Cardio", secondary_muscles: ["Cuádriceps"], exercise_type: "cardio", equipment: ["Bicicleta"], difficulty: "beginner", media_path: catalogImage("bicicleta_fija.gif") },
  { name: "Remo ergómetro", category_slug: "cardio", primary_muscle: "Cardio", secondary_muscles: ["Espalda", "Piernas"], exercise_type: "cardio", equipment: ["Remo"], difficulty: "beginner", media_path: catalogImage("Remo_ergómetro.gif") },
  { name: "Movilidad de cadera", category_slug: "movilidad", primary_muscle: "Cadera", secondary_muscles: ["Glúteos"], exercise_type: "mobility", equipment: ["Peso corporal"], difficulty: "beginner" },
  { name: "Burpees", category_slug: "cuerpo-completo", primary_muscle: "Cuerpo completo", secondary_muscles: ["Piernas", "Pecho", "Abdominales"], exercise_type: "functional", equipment: ["Peso corporal"], difficulty: "intermediate", media_path: catalogImage("Burpees.gif") },
];

export function normalizeCatalogName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

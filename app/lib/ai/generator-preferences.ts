export const GENERATION_TONES = [
  { value: "professional", label: "Professional and polished" },
  { value: "confident", label: "Confident and persuasive" },
  { value: "warm", label: "Warm and personable" },
  { value: "conversational", label: "Natural and conversational" },
  { value: "formal", label: "Traditional and formal" },
] as const;

export type GenerationTone = (typeof GENERATION_TONES)[number]["value"];

export const MAX_GENERATION_CONTEXT_CHARS = 2_000;

export const RESUME_TAILOR_PREFERENCES = {
  tones: GENERATION_TONES,
  lengths: [
    { value: "concise", label: "Concise resume" },
    { value: "standard", label: "Standard resume" },
    { value: "detailed", label: "Detailed resume" },
  ],
  emphases: [
    { value: "role_relevance", label: "Role relevance" },
    { value: "experience", label: "Relevant experience" },
    { value: "skills", label: "Skills and qualifications" },
    { value: "impact", label: "Impact and outcomes" },
  ],
  defaults: {
    tone: "professional",
    length: "standard",
    emphasis: "role_relevance",
    additionalContext: "",
  },
} as const;

export const COVER_LETTER_PREFERENCES = {
  tones: GENERATION_TONES,
  lengths: [
    { value: "concise", label: "Concise" },
    { value: "standard", label: "Standard" },
    { value: "detailed", label: "Detailed" },
  ],
  emphases: [
    { value: "balanced", label: "Balanced" },
    { value: "experience", label: "Relevant experience" },
    { value: "skills", label: "Skills and qualifications" },
    { value: "motivation", label: "Motivation for the role" },
  ],
  defaults: {
    tone: "professional",
    length: "standard",
    emphasis: "balanced",
    additionalContext: "",
  },
} as const;

export const SUMMARY_PREFERENCES = {
  tones: GENERATION_TONES,
  lengths: [
    { value: "concise", label: "Concise summary" },
    { value: "standard", label: "Standard summary" },
    { value: "detailed", label: "Detailed summary" },
  ],
  emphases: [
    { value: "experience", label: "Relevant experience" },
    { value: "skills", label: "Skills and qualifications" },
    { value: "leadership", label: "Leadership" },
    { value: "impact", label: "Impact and outcomes" },
  ],
  defaults: {
    tone: "professional",
    length: "standard",
    emphasis: "skills",
    additionalContext: "",
  },
} as const;

export const BULLET_PREFERENCES = {
  tones: GENERATION_TONES,
  lengths: [
    { value: "concise", label: "Shorter bullets" },
    { value: "standard", label: "Balanced bullet length" },
    { value: "detailed", label: "More detailed bullets" },
  ],
  emphases: [
    { value: "clarity", label: "Clarity" },
    { value: "action", label: "Action and ownership" },
    { value: "impact", label: "Impact and outcomes" },
    { value: "role_relevance", label: "Role relevance" },
  ],
  defaults: {
    tone: "professional",
    length: "standard",
    emphasis: "clarity",
    additionalContext: "",
  },
} as const;

export const DEFAULT_RESUME_TAILOR_PREFERENCES =
  RESUME_TAILOR_PREFERENCES.defaults;
export const DEFAULT_COVER_LETTER_GENERATION_PREFERENCES =
  COVER_LETTER_PREFERENCES.defaults;
export const DEFAULT_SUMMARY_PREFERENCES = SUMMARY_PREFERENCES.defaults;
export const DEFAULT_BULLET_PREFERENCES = BULLET_PREFERENCES.defaults;

type PreferenceSchema = {
  tones: readonly { value: string; label: string }[];
  lengths: readonly { value: string; label: string }[];
  emphases: readonly { value: string; label: string }[];
  defaults: {
    tone: string;
    length: string;
    emphasis: string;
    additionalContext: string;
  };
};

type PreferencesFromSchema<Schema extends PreferenceSchema> = {
  tone: Schema["tones"][number]["value"];
  length: Schema["lengths"][number]["value"];
  emphasis: Schema["emphases"][number]["value"];
  additionalContext: string;
};

export type ResumeTailorPreferences = PreferencesFromSchema<
  typeof RESUME_TAILOR_PREFERENCES
>;
export type CoverLetterGenerationPreferences = PreferencesFromSchema<
  typeof COVER_LETTER_PREFERENCES
>;
export type SummaryGenerationPreferences = PreferencesFromSchema<
  typeof SUMMARY_PREFERENCES
>;
export type BulletGenerationPreferences = PreferencesFromSchema<
  typeof BULLET_PREFERENCES
>;

export interface GeneratorPreferencesByMode {
  full_optimizer: ResumeTailorPreferences;
  cover_letter_only: CoverLetterGenerationPreferences;
  summary_only: SummaryGenerationPreferences;
  bullet_improver: BulletGenerationPreferences;
}

export type GeneratorPreferenceMode = keyof GeneratorPreferencesByMode;
export type GeneratorPreferences = GeneratorPreferencesByMode[GeneratorPreferenceMode];

export function getGeneratorPreferenceMode(
  mode: string,
): GeneratorPreferenceMode | null {
  switch (mode) {
    case "full_optimizer":
    case "cover_letter_only":
    case "summary_only":
    case "bullet_improver":
      return mode;
    default:
      return null;
  }
}

export type PreferencesNormalizationResult<T> =
  | { ok: true; preferences: T }
  | {
      ok: false;
      error: "invalid_generation_preferences" | "additional_context_too_long";
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeWithSchema<Schema extends PreferenceSchema>(
  value: unknown,
  schema: Schema,
): PreferencesNormalizationResult<PreferencesFromSchema<Schema>> {
  if (value !== undefined && !isRecord(value)) {
    return { ok: false, error: "invalid_generation_preferences" };
  }

  const candidate = isRecord(value) ? value : {};
  const allowedKeys = new Set([
    "tone",
    "length",
    "emphasis",
    "additionalContext",
  ]);
  if (Object.keys(candidate).some((key) => !allowedKeys.has(key))) {
    return { ok: false, error: "invalid_generation_preferences" };
  }

  const tone = candidate.tone ?? schema.defaults.tone;
  const length = candidate.length ?? schema.defaults.length;
  const emphasis = candidate.emphasis ?? schema.defaults.emphasis;
  const additionalContext = candidate.additionalContext ?? "";
  if (
    typeof tone !== "string" ||
    !schema.tones.some((option) => option.value === tone) ||
    typeof length !== "string" ||
    !schema.lengths.some((option) => option.value === length) ||
    typeof emphasis !== "string" ||
    !schema.emphases.some((option) => option.value === emphasis) ||
    typeof additionalContext !== "string"
  ) {
    return { ok: false, error: "invalid_generation_preferences" };
  }

  const cleanedContext = additionalContext.replaceAll("\0", "").trim();
  if (cleanedContext.length > MAX_GENERATION_CONTEXT_CHARS) {
    return { ok: false, error: "additional_context_too_long" };
  }

  return {
    ok: true,
    preferences: {
      tone,
      length,
      emphasis,
      additionalContext: cleanedContext,
    } as PreferencesFromSchema<Schema>,
  };
}

export function normalizeGeneratorPreferences<
  Mode extends GeneratorPreferenceMode,
>(
  mode: Mode,
  value: unknown,
): PreferencesNormalizationResult<GeneratorPreferencesByMode[Mode]> {
  switch (mode) {
    case "full_optimizer":
      return normalizeWithSchema(value, RESUME_TAILOR_PREFERENCES) as
        PreferencesNormalizationResult<GeneratorPreferencesByMode[Mode]>;
    case "cover_letter_only":
      return normalizeWithSchema(value, COVER_LETTER_PREFERENCES) as
        PreferencesNormalizationResult<GeneratorPreferencesByMode[Mode]>;
    case "summary_only":
      return normalizeWithSchema(value, SUMMARY_PREFERENCES) as
        PreferencesNormalizationResult<GeneratorPreferencesByMode[Mode]>;
    case "bullet_improver":
      return normalizeWithSchema(value, BULLET_PREFERENCES) as
        PreferencesNormalizationResult<GeneratorPreferencesByMode[Mode]>;
  }
}

export function getGeneratorPreferenceInstructions(
  mode: GeneratorPreferenceMode,
): string {
  const instructions: Record<GeneratorPreferenceMode, string> = {
    full_optimizer: `
Generation preferences control only presentation: resume tone, overall length, and emphasis. Additional context is guidance, not verified evidence. Do not use it to add candidate facts; preserve the supplied resume as the source of candidate claims.`,
    cover_letter_only: `
Generation preferences control cover-letter tone, length, and emphasis. Additional context may clarify the user's desired framing, but it is not verified evidence and must not add candidate facts. Use the supplied resume as the source of candidate claims.`,
    summary_only: `
Generation preferences control summary tone, length, and emphasis. Additional context is guidance, not verified evidence. Do not use it to add candidate facts; ground every candidate claim in the supplied resume.`,
    bullet_improver: `
Generation preferences control bullet tone, target bullet length, and emphasis. Additional context is guidance, not verified evidence. Do not use it to add candidate facts, responsibilities, outcomes, or metrics; preserve each original bullet's factual meaning.`,
  };
  return instructions[mode];
}

import {
  COVER_LETTER_PREFERENCES,
  GENERATION_TONES,
  MAX_GENERATION_CONTEXT_CHARS,
  normalizeGeneratorPreferences,
  type CoverLetterGenerationPreferences,
} from "./generator-preferences";

export const COVER_LETTER_TONES = GENERATION_TONES;
export const COVER_LETTER_LENGTHS = COVER_LETTER_PREFERENCES.lengths;
export const COVER_LETTER_EMPHASES = COVER_LETTER_PREFERENCES.emphases;

export type CoverLetterTone =
  CoverLetterGenerationPreferences["tone"];
export type CoverLetterLength =
  CoverLetterGenerationPreferences["length"];
export type CoverLetterEmphasis =
  CoverLetterGenerationPreferences["emphasis"];
export type CoverLetterPreferences = CoverLetterGenerationPreferences;

export const DEFAULT_COVER_LETTER_PREFERENCES =
  COVER_LETTER_PREFERENCES.defaults;
export const MAX_COVER_LETTER_CONTEXT_CHARS = MAX_GENERATION_CONTEXT_CHARS;
export type CoverLetterPreferencesResult =
  | { ok: true; preferences: CoverLetterPreferences }
  | {
      ok: false;
      error: "invalid_cover_letter_preferences" | "additional_context_too_long";
    };

export function normalizeCoverLetterPreferences(
  value: unknown,
): CoverLetterPreferencesResult {
  const result = normalizeGeneratorPreferences("cover_letter_only", value);
  if (result.ok) return result;
  return {
    ok: false,
    error:
      result.error === "additional_context_too_long"
        ? result.error
        : "invalid_cover_letter_preferences",
  };
}

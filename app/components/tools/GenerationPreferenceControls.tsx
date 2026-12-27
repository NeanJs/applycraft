"use client";

type PreferenceOption<Value extends string> = {
  value: Value;
  label: string;
};

interface GenerationPreferencesValue<
  Tone extends string,
  Length extends string,
  Emphasis extends string,
> {
  tone: Tone;
  length: Length;
  emphasis: Emphasis;
  additionalContext: string;
}

interface GenerationPreferenceControlsProps<
  Tone extends string,
  Length extends string,
  Emphasis extends string,
> {
  idPrefix: string;
  title?: string;
  preferences: GenerationPreferencesValue<Tone, Length, Emphasis>;
  toneOptions: readonly PreferenceOption<Tone>[];
  lengthOptions: readonly PreferenceOption<Length>[];
  emphasisOptions: readonly PreferenceOption<Emphasis>[];
  onToneChange(value: Tone): void;
  onLengthChange(value: Length): void;
  onEmphasisChange(value: Emphasis): void;
  onAdditionalContextChange(value: string): void;
  maxContextChars: number;
  disabled?: boolean;
}

function PreferenceSelect<Value extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: Value;
  options: readonly PreferenceOption<Value>[];
  onChange(value: Value): void;
}) {
  return (
    <label htmlFor={id} className="block text-xs font-medium text-[var(--brand-ink)]">
      {label}
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const option = options.find(
            (candidate) => candidate.value === event.target.value,
          );
          if (option) onChange(option.value);
        }}
        className="mt-1.5 min-h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--brand-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function GenerationPreferenceControls<
  Tone extends string,
  Length extends string,
  Emphasis extends string,
>({
  idPrefix,
  title = "Customize this output",
  preferences,
  toneOptions,
  lengthOptions,
  emphasisOptions,
  onToneChange,
  onLengthChange,
  onEmphasisChange,
  onAdditionalContextChange,
  maxContextChars,
  disabled = false,
}: GenerationPreferenceControlsProps<Tone, Length, Emphasis>) {
  const contextId = `${idPrefix}-additional-context`;
  const contextHintId = `${contextId}-hint`;
  const contextCountId = `${contextId}-count`;

  return (
    <fieldset
      disabled={disabled}
      className="rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5"
    >
      <legend className="px-1 text-sm font-semibold text-[var(--brand-ink)]">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <PreferenceSelect
          id={`${idPrefix}-tone`}
          label="Tone"
          value={preferences.tone}
          options={toneOptions}
          onChange={onToneChange}
        />
        <PreferenceSelect
          id={`${idPrefix}-length`}
          label="Length"
          value={preferences.length}
          options={lengthOptions}
          onChange={onLengthChange}
        />
        <PreferenceSelect
          id={`${idPrefix}-emphasis`}
          label="Emphasis"
          value={preferences.emphasis}
          options={emphasisOptions}
          onChange={onEmphasisChange}
        />
      </div>
      <label
        htmlFor={contextId}
        className="mt-3 block text-xs font-medium text-[var(--brand-ink)]"
      >
        Additional context (optional)
        <textarea
          id={contextId}
          value={preferences.additionalContext}
          onChange={(event) => onAdditionalContextChange(event.target.value)}
          maxLength={maxContextChars}
          aria-describedby={`${contextHintId} ${contextCountId}`}
          rows={3}
          className="mt-1.5 w-full resize-y rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
          placeholder="For example, focus on customer support and team leadership."
        />
      </label>
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-[var(--muted)]">
        <p id={contextHintId}>
          Context guides emphasis; it is not verified resume evidence.
        </p>
        <p id={contextCountId} aria-live="polite">
          {preferences.additionalContext.length} / {maxContextChars}
        </p>
      </div>
    </fieldset>
  );
}

/** Visible text is retained for screen readers; color is only a secondary cue. */
export function FieldRequirement({ required }: { required: boolean }) {
  return <> <span data-field-requirement={required ? "required" : "optional"} className={required
    ? "ml-2 inline-block shrink-0 rounded bg-primary/10 px-1.5 py-0.5 align-middle text-xs font-medium leading-4 text-primary"
    : "ml-2 inline-block shrink-0 align-middle text-xs font-normal leading-4 text-muted-foreground"}>{required ? "必須" : "（任意）"}</span></>;
}

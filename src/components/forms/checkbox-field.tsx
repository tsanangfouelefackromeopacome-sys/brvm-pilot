/** Case à cocher native accessible (compatible react-hook-form via register). */
export function CheckboxField({ id, label, hint, ...props }: React.ComponentProps<"input"> & { id: string; label: string; hint?: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input id={id} type="checkbox" className="mt-0.5 size-4 shrink-0 accent-gold" {...props} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

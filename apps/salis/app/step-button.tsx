import { Button } from "@crivelo/ui/button";
import { Icon } from "./icons";

/**
 * One end of a − / + stepper: 48 px, tonal, with the handoff's icon-press
 * scale (`scale-[.94]`, off Tailwind's steps). Shared by S2's water stepper and
 * S6's dose steppers, so the two cannot drift apart.
 */
export function StepButton({
  icon,
  label,
  disabled = false,
  onClick,
}: {
  icon: "minus" | "plus";
  /** pt-BR: it is read aloud. */
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="size-12 shrink-0 bg-brand-soft text-brand-soft-ink hover:bg-brand-soft/80 active:scale-[.94]"
    >
      <Icon name={icon} size={20} />
    </Button>
  );
}

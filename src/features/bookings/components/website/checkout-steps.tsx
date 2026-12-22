import { CheckIcon, LockKeyIcon } from "@/shared/ui/icons";

const STEPS = ["Select room", "Guest details", "Payment", "Confirmation"];

/** "Secure booking" and where the guest is in the four steps. `current` counts from 1. */
export function CheckoutSteps({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <div className="grid gap-3 border-b pb-4">
      <p className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
        <LockKeyIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />Secure booking
      </p>
      <ol aria-label="Booking steps" className="grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          return (
            <li key={label} aria-current={n === current ? "step" : undefined} className={`grid content-start justify-items-center gap-1.5 text-center text-xs ${n === current ? "font-semibold" : "text-muted-foreground"}`}>
              <span className={`grid size-7 place-items-center rounded-full ${done ? "bg-primary text-primary-foreground" : n === current ? "border-2 border-primary text-primary" : "border"}`}>
                {done ? <CheckIcon weight="bold" className="size-4" aria-hidden="true" /> : n}
              </span>
              <span>{label}{done ? <span className="sr-only"> (done)</span> : null}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

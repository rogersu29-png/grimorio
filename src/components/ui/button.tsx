import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "../../lib/cn";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,filter,scale] active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "metal font-semibold hover:brightness-110 active:brightness-95",
        outline: "border border-input bg-(--glass) hover:border-primary hover:bg-(--tint) active:bg-(--tint)",
        secondary: "bg-muted hover:bg-muted/70",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground active:bg-muted",
        destructive: "text-destructive hover:bg-destructive/10 active:bg-destructive/15",
        link: "text-primary underline underline-offset-4 hover:no-underline"
      },
      size: { default: "h-11 px-4", icon: "size-11", inline: "min-h-11 px-0" }
    },
    defaultVariants: { variant: "default", size: "default" }
  }
);

export function Button({ className, variant, size, asChild, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp {...(asChild ? {} : { type: "button" as const })} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

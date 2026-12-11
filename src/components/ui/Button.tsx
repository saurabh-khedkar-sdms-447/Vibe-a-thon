import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm";

const styles: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-sm hover:bg-accent-hover disabled:bg-accent/45",
  secondary:
    "bg-surface text-ink border border-line-strong shadow-sm hover:border-ink/30 hover:bg-surface-muted disabled:opacity-50",
  ghost: "bg-transparent text-muted hover:bg-ink/5 hover:text-ink disabled:opacity-50",
  danger: "bg-bad text-white shadow-sm hover:bg-bad/90 disabled:opacity-50",
};

const sizes: Record<Size, string> = {
  md: "min-h-10 px-4 text-sm",
  sm: "min-h-8 px-2.5 text-xs",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 ease-standard disabled:cursor-not-allowed ${sizes[size]} ${styles[variant]} ${className}`}
      {...props}
    />
  );
}

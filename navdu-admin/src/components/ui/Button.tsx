"use client";

import { forwardRef } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./icons";
import { Spinner } from "./Feedback";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "soft" | "danger" | "danger-ghost" | "link";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-primary-hover active:bg-primary-active shadow-xs",
  secondary: "bg-surface text-fg border border-line-strong hover:bg-hover active:bg-active",
  ghost: "text-fg hover:bg-hover active:bg-active",
  soft: "bg-primary-soft text-primary-soft-fg hover:brightness-95 active:brightness-90",
  danger: "bg-danger text-white hover:bg-danger-hover shadow-xs",
  "danger-ghost": "text-danger-fg hover:bg-danger-soft",
  link: "text-link underline-offset-2 hover:underline !h-auto !px-0",
};

const sizes: Record<ButtonSize, string> = {
  xs: "h-[var(--mk-h-xs)] px-2 text-xs gap-1",
  sm: "h-[var(--mk-h-sm)] px-2.5 text-sm gap-1.5",
  md: "h-[var(--mk-h-md)] px-3 text-sm gap-1.5",
  lg: "h-[var(--mk-h-lg)] px-4 text-base gap-2",
};
const iconSizes: Record<ButtonSize, number> = { xs: 13, sm: 14, md: 16, lg: 18 };

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** "pill" = fully rounded (panel header actions, filter chips) */
  shape?: "rounded" | "pill";
  loading?: boolean;
  iconLeft?: IconName;
  iconRight?: IconName;
  fullWidth?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", shape = "rounded", loading, iconLeft, iconRight, fullWidth, className, children, disabled, type = "button", ...rest },
  ref,
) {
  const is = iconSizes[size];
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "relative inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-colors duration-[var(--mk-dur-fast)]",
        "disabled:cursor-not-allowed disabled:opacity-55",
        shape === "pill" ? "rounded-full" : "rounded-md",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={is} /> : iconLeft ? <Icon name={iconLeft} size={is} /> : null}
      {children}
      {iconRight && !loading ? <Icon name={iconRight} size={is} /> : null}
    </button>
  );
});

export type IconButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: IconName;
  /** Accessible name (required — also shown as native tooltip unless `title` given). */
  label: string;
  variant?: Exclude<ButtonVariant, "link">;
  size?: ButtonSize;
  shape?: "rounded" | "pill";
  loading?: boolean;
  /** Small dot indicator (e.g. unread notifications) */
  dot?: boolean;
};

const squareSizes: Record<ButtonSize, string> = {
  xs: "size-[var(--mk-h-xs)]",
  sm: "size-[var(--mk-h-sm)]",
  md: "size-[var(--mk-h-md)]",
  lg: "size-[var(--mk-h-lg)]",
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = "ghost", size = "md", shape = "rounded", loading, dot, className, disabled, type = "button", title, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      disabled={disabled || loading}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center transition-colors duration-[var(--mk-dur-fast)] disabled:cursor-not-allowed disabled:opacity-55",
        shape === "pill" ? "rounded-full" : "rounded-md",
        variants[variant],
        squareSizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={iconSizes[size]} /> : <Icon name={icon} size={iconSizes[size]} />}
      {dot ? <span className="absolute right-1 top-1 size-2 rounded-full bg-danger ring-2 ring-surface" aria-hidden /> : null}
    </button>
  );
});

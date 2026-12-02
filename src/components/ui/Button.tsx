import { useIconHover } from "@animateicons/react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "#/lib/cn";
import type { AnimatedIcon } from "./icon";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

const VARIANTS: Record<Variant, string> = {
	primary:
		"bg-accent text-white hover:bg-accent-strong shadow-[0_1px_2px_oklch(0.45_0.2_268/0.25)]",
	secondary:
		"bg-surface text-ink border border-line hover:bg-ground shadow-card",
	ghost: "text-ink-2 hover:bg-ink/5 hover:text-ink",
	danger: "bg-poor text-white hover:bg-poor/90 shadow-card",
};

const SIZES: Record<Size, string> = {
	md: "h-9 px-3.5 text-[14px] gap-2",
	lg: "h-11 px-5 text-[15px] gap-2.5",
};

type ButtonProps = Omit<ComponentProps<"button">, "children"> & {
	variant?: Variant;
	size?: Size;
	/** Animates when the button is hovered or focused (ui.md). */
	icon?: AnimatedIcon;
	/** Shows a spinner and `loadingText`, and blocks clicks. */
	loading?: boolean;
	loadingText?: string;
	children: ReactNode;
};

export function buttonClass(
	variant: Variant = "primary",
	size: Size = "md",
	className?: string,
) {
	return cn(
		"inline-flex select-none items-center justify-center rounded-lg text-center font-medium",
		"transition-[background-color,transform,opacity] duration-150 active:scale-[0.98]",
		"disabled:opacity-55 disabled:active:scale-100",
		VARIANTS[variant],
		SIZES[size],
		className,
	);
}

export function Button({
	variant = "primary",
	size = "md",
	icon: Icon,
	loading = false,
	loadingText,
	disabled,
	className,
	children,
	onMouseEnter,
	onMouseLeave,
	onFocus,
	onBlur,
	type = "button",
	...rest
}: ButtonProps) {
	const { ref, triggerProps } = useIconHover();
	return (
		<button
			type={type}
			disabled={disabled || loading}
			aria-busy={loading || undefined}
			className={buttonClass(variant, size, className)}
			onMouseEnter={(e) => {
				triggerProps.onMouseEnter?.(e);
				onMouseEnter?.(e);
			}}
			onMouseLeave={(e) => {
				triggerProps.onMouseLeave?.(e);
				onMouseLeave?.(e);
			}}
			onFocus={(e) => {
				ref.current?.startAnimation();
				onFocus?.(e);
			}}
			onBlur={(e) => {
				ref.current?.stopAnimation();
				onBlur?.(e);
			}}
			{...rest}
		>
			{loading ? (
				<>
					<Spinner />
					<span>{loadingText ?? children}</span>
				</>
			) : (
				<>
					{Icon && (
						<Icon
							ref={ref}
							size={size === "lg" ? 18 : 16}
							aria-hidden
							className="inline-flex"
						/>
					)}
					<span>{children}</span>
				</>
			)}
		</button>
	);
}

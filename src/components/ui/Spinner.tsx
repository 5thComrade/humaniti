import { cn } from "#/lib/cn";

/** A small ring that spins. It takes the text color. Always pair it with text. */
export function Spinner({ className }: { className?: string }) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent",
				className,
			)}
		/>
	);
}

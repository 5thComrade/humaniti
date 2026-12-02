import {
	CircleAlertIcon,
	CircleCheckIcon,
	ClockIcon,
} from "@animateicons/react/lucide";
import type { ReactNode } from "react";
import { cn } from "#/lib/cn";

type Tone = "error" | "success" | "info";

const TONES: Record<
	Tone,
	{ box: string; icon: string; Icon: typeof CircleAlertIcon }
> = {
	error: {
		box: "bg-poor-soft border-poor/20",
		icon: "text-poor",
		Icon: CircleAlertIcon,
	},
	success: {
		box: "bg-excellent-soft border-excellent/20",
		icon: "text-excellent",
		Icon: CircleCheckIcon,
	},
	info: {
		box: "bg-accent-soft border-accent/15",
		icon: "text-accent",
		Icon: ClockIcon,
	},
};

/** An inline message that stays in the layout. Errors say what went wrong and what to do next. */
export function Alert({
	tone,
	title,
	children,
	action,
}: {
	tone: Tone;
	title: string;
	children?: ReactNode;
	action?: ReactNode;
}) {
	const { box, icon, Icon } = TONES[tone];
	return (
		<div
			role={tone === "error" ? "alert" : "status"}
			className={cn("flex gap-3 rounded-xl border p-4", box)}
		>
			<Icon
				size={18}
				aria-hidden
				className={cn("mt-0.5 inline-flex shrink-0", icon)}
			/>
			<div className="min-w-0 flex-1">
				<p className="font-medium text-ink">{title}</p>
				{children && (
					<div className="mt-0.5 text-[14px] text-ink-2">{children}</div>
				)}
				{action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
			</div>
		</div>
	);
}

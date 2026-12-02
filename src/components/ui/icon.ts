import type { IconHandle } from "@animateicons/react";
import type { ForwardRefExoticComponent, RefAttributes } from "react";

/** Any icon from `@animateicons/react/lucide`. */
export type AnimatedIcon = ForwardRefExoticComponent<
	{
		size?: number;
		className?: string;
		"aria-hidden"?: boolean | "true" | "false";
	} & RefAttributes<IconHandle>
>;

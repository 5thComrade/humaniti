import { useIconHover } from "@animateicons/react";
import { motion } from "motion/react";
import { type KeyboardEvent, useId, useRef } from "react";
import { cn } from "#/lib/cn";
import type { AnimatedIcon } from "./icon";

export type TabItem<T extends string> = {
	id: T;
	label: string;
	icon: AnimatedIcon;
};

function Tab<T extends string>({
	item,
	selected,
	panelId,
	tabId,
	onSelect,
	onKeyDown,
	register,
	layoutGroup,
}: {
	item: TabItem<T>;
	selected: boolean;
	panelId: string;
	tabId: string;
	onSelect: () => void;
	onKeyDown: (e: KeyboardEvent) => void;
	register: (el: HTMLButtonElement | null) => void;
	layoutGroup: string;
}) {
	const { ref, triggerProps } = useIconHover();
	const Icon = item.icon;
	return (
		<button
			ref={register}
			type="button"
			role="tab"
			id={tabId}
			aria-selected={selected}
			aria-controls={panelId}
			tabIndex={selected ? 0 : -1}
			onClick={onSelect}
			onKeyDown={onKeyDown}
			{...triggerProps}
			onFocus={() => ref.current?.startAnimation()}
			onBlur={() => ref.current?.stopAnimation()}
			className={cn(
				"relative inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-center text-[14px] font-medium transition-colors",
				selected ? "text-ink" : "text-ink-2 hover:text-ink",
			)}
		>
			{selected && (
				<motion.span
					layoutId={`${layoutGroup}-indicator`}
					className="absolute inset-0 rounded-lg bg-surface shadow-card ring-1 ring-line"
					transition={{ type: "spring", stiffness: 500, damping: 38 }}
				/>
			)}
			<Icon ref={ref} size={16} aria-hidden className="relative inline-flex" />
			<span className="relative">{item.label}</span>
		</button>
	);
}

/** Tabs with a sliding indicator. Arrow keys move between tabs (WAI-ARIA tabs pattern). */
export function Tabs<T extends string>({
	items,
	value,
	onChange,
	label,
	idBase,
}: {
	items: TabItem<T>[];
	value: T;
	onChange: (id: T) => void;
	label: string;
	idBase: string;
}) {
	const group = useId();
	const refs = useRef<(HTMLButtonElement | null)[]>([]);

	const move = (from: number, step: number) => {
		const next = (from + step + items.length) % items.length;
		onChange(items[next].id);
		refs.current[next]?.focus();
	};

	return (
		<div
			role="tablist"
			aria-label={label}
			className="flex gap-1 rounded-xl bg-ground p-1 ring-1 ring-line"
		>
			{items.map((item, i) => (
				<Tab
					key={item.id}
					item={item}
					selected={item.id === value}
					tabId={`${idBase}-tab-${item.id}`}
					panelId={`${idBase}-panel-${item.id}`}
					onSelect={() => onChange(item.id)}
					onKeyDown={(e) => {
						if (e.key === "ArrowRight") move(i, 1);
						else if (e.key === "ArrowLeft") move(i, -1);
					}}
					register={(el) => {
						refs.current[i] = el;
					}}
					layoutGroup={group}
				/>
			))}
		</div>
	);
}

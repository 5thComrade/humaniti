import type { ReactNode } from "react";
import { CopyButton } from "#/components/ui/CopyButton";
import type { Result } from "#/grading/result";

/** Model, rubric version, AI cost, the AI-made note, delete date, and Copy link (R11.8 to R11.10). */
export function ResultFooter({
	result,
	deleteAt,
	extra,
}: {
	result: Result;
	deleteAt: string;
	/** More actions beside Copy link, such as Delete now. */
	extra?: ReactNode;
}) {
	const { meta } = result;
	const cost =
		meta.costUsd !== null ? `$${meta.costUsd.toFixed(2)}` : "unknown";
	const date = new Date(deleteAt).toLocaleDateString(undefined, {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
	return (
		<footer className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
			<div className="text-[13px] leading-[20px] text-ink-2">
				<p className="font-medium text-ink">AI-made, check the evidence.</p>
				<p className="tabular">
					Model {meta.model}, rubric {meta.rubricVersion}, AI cost {cost}.
					Deleted on {date}.
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<CopyButton
					text={typeof window === "undefined" ? "" : window.location.href}
					label="Copy link"
				/>
				{extra}
			</div>
		</footer>
	);
}

import { useIconHover } from "@animateicons/react";
import { CheckIcon, CopyIcon } from "@animateicons/react/lucide";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { buttonClass } from "./Button";

/** Copies text. The label swaps to "Copied" for 2 s. */
export function CopyButton({ text, label }: { text: string; label: string }) {
	const [copied, setCopied] = useState(false);
	const [failed, setFailed] = useState(false);
	const { ref, triggerProps } = useIconHover();

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			setFailed(false);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			setFailed(true);
		}
	}

	return (
		<button
			type="button"
			onClick={copy}
			{...triggerProps}
			onFocus={() => ref.current?.startAnimation()}
			onBlur={() => ref.current?.stopAnimation()}
			className={buttonClass("secondary", "md", "min-w-[8.5rem]")}
		>
			<AnimatePresence mode="wait" initial={false}>
				<motion.span
					key={copied ? "copied" : "copy"}
					initial={{ opacity: 0, y: 3 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -3 }}
					transition={{ duration: 0.15 }}
					className="inline-flex items-center gap-2"
				>
					{copied ? (
						<CheckIcon
							size={16}
							aria-hidden
							className="inline-flex text-excellent"
						/>
					) : (
						<CopyIcon ref={ref} size={16} aria-hidden className="inline-flex" />
					)}
					<span>
						{copied ? "Copied" : failed ? "Copy failed, try again" : label}
					</span>
				</motion.span>
			</AnimatePresence>
			<span aria-live="polite" className="sr-only">
				{copied ? "Link copied" : ""}
			</span>
		</button>
	);
}

/**
 * The rubric: items, weights, bands and caps.
 * Change any of these only with a new RUBRIC_VERSION (R8.7, R8.8).
 */
export const RUBRIC_VERSION = "2026-12-02.2";

export const ITEM_IDS = [
	"energy_warmth",
	"rapport_intro",
	"conclusion",
	"new_joiner_intro",
	"homework",
	"names",
	"include_all",
	"teacher_camera",
	"face_light",
	"screen_share",
	"av_clarity",
	"background",
] as const;

export type ItemId = (typeof ITEM_IDS)[number];

export type RubricItem = {
	id: ItemId;
	label: string;
	weight: number;
	/** Only these items may be "not applicable" (R6.1). */
	notApplicableWhen: string | null;
	/** Quality flag shown when the item scores FLAG_MAX_SCORE or lower (R17). */
	flag: string | null;
	/** What a 1, a 3 and a 5 look like. The prompt uses these. */
	anchors: { 1: string; 3: string; 5: string };
};

export const RUBRIC: readonly RubricItem[] = [
	{
		id: "energy_warmth",
		label: "Energy and warmth",
		weight: 18,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "Flat, cold or stern voice. Sounds bored or tired. Praise is rare.",
			3: "Warm at times, but often flat or routine. Praise is short and repeated, such as 'good' or 'well played'.",
			5: "Lively and warm for the whole class: a varied voice, smiles, real excitement, specific praise.",
		},
	},
	{
		id: "rapport_intro",
		label: "Rapport and intro",
		weight: 16,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "No greeting, or jumps straight into the lesson or revision.",
			3: "Greets each child by name, has a little personal chat, then states the topic.",
			5: "Introduces themselves, chats warmly with each child, a short warm-up, then frames the topic clearly.",
		},
	},
	{
		id: "conclusion",
		label: "Clear conclusion",
		weight: 8,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "The class just stops. No wrap-up.",
			3: "Brief goodbye with little recap.",
			5: "Recaps what was learned, says what comes next, warm goodbye.",
		},
	},
	{
		id: "new_joiner_intro",
		label: "Self-intro time for new joiners",
		weight: 8,
		notApplicableWhen:
			"Every child is there from the start of the class and none is said to be new to the batch.",
		flag: null,
		anchors: {
			1: "A child joins after the start, or is new to the batch, and is only greeted. No invitation to introduce themselves.",
			3: "The joiner is asked a quick question, such as their name, but gets no real welcome.",
			5: "The teacher invites the joiner to introduce themselves and welcomes them warmly.",
		},
	},
	{
		id: "homework",
		label: "Homework",
		weight: 8,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "No homework given.",
			3: "Homework mentioned, but vague.",
			5: "Clear homework: what to do and how.",
		},
	},
	{
		id: "names",
		label: "Calling kids by name",
		weight: 8,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "Never uses the children's names.",
			3: "Uses some names, now and then.",
			5: "Asks each child by name, often.",
		},
	},
	{
		id: "include_all",
		label: "Including every child",
		weight: 8,
		notApplicableWhen: null,
		flag: null,
		anchors: {
			1: "One or two children get all the turns. Others are left out.",
			3: "Most children get a turn.",
			5: "Every child gets turns and is asked on their own.",
		},
	},
	{
		id: "teacher_camera",
		label: "Teacher camera",
		weight: 8,
		notApplicableWhen: "The teacher cannot be identified.",
		flag: "Teacher not visible",
		anchors: {
			1: "Teacher tile shows only a name for most of the teaching.",
			3: "Teacher camera is off for some stretches of teaching.",
			5: "Teacher camera is on while teaching. A small corner tile during screen share counts as on.",
		},
	},
	{
		id: "face_light",
		label: "Face and light",
		weight: 6,
		notApplicableWhen:
			"The teacher cannot be identified, or the teacher camera is never on.",
		flag: "Poor face or light",
		anchors: {
			1: "Camera on, but the face is hidden, out of frame or too dark.",
			3: "Face visible, but dim or partly cut off.",
			5: "Face clear and well lit.",
		},
	},
	{
		id: "screen_share",
		label: "Clean screen share and tools",
		weight: 6,
		notApplicableWhen: "The teacher never shares the screen.",
		flag: "Messy screen share",
		anchors: {
			1: "Shares the whole desktop: browser tabs, taskbar, Zoom bar, notifications.",
			3: "Shares one window, with some clutter.",
			5: "Shares only a clean board, puzzle or lesson tab.",
		},
	},
	{
		id: "av_clarity",
		label: "Audio and video clarity",
		weight: 4,
		notApplicableWhen: null,
		flag: "Poor audio or video",
		anchors: {
			1: "Teacher audio or video often breaks up or is hard to follow.",
			3: "Some glitches, but easy to follow.",
			5: "Clear audio and video throughout.",
		},
	},
	{
		id: "background",
		label: "8x8 background",
		weight: 2,
		notApplicableWhen: null,
		flag: "No 8x8 background",
		anchors: {
			1: "No 8x8 background, or the teacher is never seen.",
			3: "8x8 background some of the time.",
			5: "8x8 background (black, white 8x8 logo, chessboard x) whenever the teacher is on camera.",
		},
	},
];

export const GRADES = ["Poor", "Average", "Good", "Excellent"] as const;
export type Grade = (typeof GRADES)[number];

/** Lowest score for each grade, highest grade first (R8.3). */
export const BANDS: readonly { grade: Grade; min: number }[] = [
	{ grade: "Excellent", min: 85 },
	{ grade: "Good", min: 65 },
	{ grade: "Average", min: 45 },
	{ grade: "Poor", min: 0 },
];

export type Cap = {
	itemId: ItemId;
	whenScore: number;
	maxGrade: Grade;
	reason: string;
};

/** A score of 1 on these items caps the grade (R8.4, R8.5). */
export const CAPS: readonly Cap[] = [
	{
		itemId: "teacher_camera",
		whenScore: 1,
		maxGrade: "Average",
		reason: "The teacher was not visible for most of the teaching.",
	},
	{
		itemId: "rapport_intro",
		whenScore: 1,
		maxGrade: "Average",
		reason: "There was no rapport or intro at all.",
	},
];

/** Fewer scored items than this gives "Not enough evidence" (R9.2). */
export const MIN_ITEMS_TO_GRADE = 6;

/** An item with a flag shows it at this score or lower (R17.2). */
export const FLAG_MAX_SCORE = 2;

export function rubricItem(id: ItemId): RubricItem {
	const item = RUBRIC.find((i) => i.id === id);
	if (!item) throw new Error(`Unknown rubric item: ${id}`);
	return item;
}

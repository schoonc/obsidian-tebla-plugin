import * as z from "zod";
import { CURRENT_FILE_STRUCTURE_VERSION, OLDER_FILE_STRUCTURE_VERSIONS } from './constants';

export const FSRSTimeUnitSchema = z.union([z.literal('m'), z.literal('h'), z.literal('d')])

export const FSRSStepUnitSchema = z.templateLiteral([ z.number(), FSRSTimeUnitSchema]);

export const FSRSStepsSchema = z.union([z.array(FSRSStepUnitSchema), z.array(FSRSStepUnitSchema).readonly()])

/* See DefaultSchedulerCard type from 'ts-fsrs' */
export const FSRSCardSchema = z.object({
	dueAt: z.date(),
	lastReviewAt: z.nullable(z.date()),
	stability: z.number(),
	stabilityFast: z.number(),
	difficulty: z.number(),
	learningStep: z.number(),
	scheduledDays: z.number(),
	reps: z.number(),
	lapses: z.number(),
	/* See State from 'ts-fsrs': New, Learning, Review, Relearning */
	state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
	/* See ScheduleStatus from 'ts-fsrs' */
	scheduleStatus: z.enum(['new', 'learning', 'review']),
	cardId: z.union([z.string(), z.number()]),
})

/* See DefaultSchedulerOptions type from 'ts-fsrs' (weights are not persisted: FSRS-7 preset defaults are used) */
export const FSRSParametersSchema = z.object({
	desiredRetention: z.number(),
	maximumInterval: z.number(),
	enableFuzz: z.boolean(),
	enableShortTerm: z.boolean(),
	learningSteps: FSRSStepsSchema,
	relearningSteps: FSRSStepsSchema,
})

/* A single review, as required by Reschedule.replay() from 'ts-fsrs'. state is the card state before the review */
export const ReviewHistoryEntrySchema = z.object({
	rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
	reviewTime: z.date(),
	state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
})

export const ItemIdSchema = z.uuidv4()

export const FileMainContentItemSchema = z.object({
	itemId: ItemIdSchema,
	question: z.string(),
	answer: z.string(),
})

export const FileMainContentItemsSchema = z.array(FileMainContentItemSchema)

export const FileJsonItemSchema = z.object({
	itemId: ItemIdSchema,
	card: FSRSCardSchema,
	history: z.array(ReviewHistoryEntrySchema).default([]),
})
export const FileJsonSchema = z.object({
	version: z.union([z.literal(CURRENT_FILE_STRUCTURE_VERSION), ...OLDER_FILE_STRUCTURE_VERSIONS.map(v=>z.literal(v))]),
    items: z.array(FileJsonItemSchema),
    fsrsParams: FSRSParametersSchema,
})

export const ItemSchema = z.object({
	itemId: ItemIdSchema,
	question: z.string(),
	answer: z.string(),
	card: FSRSCardSchema,
	history: z.array(ReviewHistoryEntrySchema).default([]),
})

export const StoreRawStateSchema = z.object({
    version: z.union([z.literal(CURRENT_FILE_STRUCTURE_VERSION), ...OLDER_FILE_STRUCTURE_VERSIONS.map(v=>z.literal(v))]),
    mainContentItemsOrder: z.array(ItemIdSchema),
    items: z.array(ItemSchema),
    fsrsParams: FSRSParametersSchema,
});
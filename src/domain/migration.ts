import { CURRENT_FILE_STRUCTURE_VERSION } from './constants'
import type { FileJson } from './schemaTypes'

/* File format v1 (ts-fsrs 5.x): snake_case card fields and fsrsParams */
type V1Card = {
	due: Date
	stability: number
	difficulty: number
	elapsed_days: number
	scheduled_days: number
	learning_steps: number
	reps: number
	lapses: number
	state: 0 | 1 | 2 | 3
	last_review?: Date
}

type V1FileJson = {
	version: 1
	items: { itemId: string; card: V1Card }[]
	fsrsParams: {
		request_retention: number
		maximum_interval: number
		w: number[]
		enable_fuzz: boolean
		enable_short_term: boolean
		learning_steps: string[]
		relearning_steps: string[]
	}
}

/* File format v2 (ts-fsrs 6.0.1): camelCase card fields, no review history */
type V2FileJson = Omit<FileJson, 'version' | 'items'> & {
	version: 2
	items: ({ itemId: string; card: FileJson['items'][number]['card'] } & {
		history?: FileJson['items'][number]['history']
	})[]
}

/* v1 files recorded no reviews, so the memory of learned cards cannot be replayed into FSRS-7.
It is reset to the new-card defaults (stability/stabilityFast/difficulty = 0), while dueAt,
lastReviewAt, reps, lapses and state are preserved. Reviews made from v3 on are journaled in
item.history, but they start after the memory was already lost. */
export const migrateV1FileJsonToV2 = (fileJson: V1FileJson): V2FileJson => {
	return {
		version: 2,
		fsrsParams: {
			desiredRetention: fileJson.fsrsParams.request_retention,
			maximumInterval: fileJson.fsrsParams.maximum_interval,
			enableFuzz: fileJson.fsrsParams.enable_fuzz,
			enableShortTerm: fileJson.fsrsParams.enable_short_term,
			learningSteps: fileJson.fsrsParams.learning_steps as FileJson['fsrsParams']['learningSteps'],
			relearningSteps: fileJson.fsrsParams.relearning_steps as FileJson['fsrsParams']['relearningSteps'],
		},
		items: fileJson.items.map((item) => ({
			itemId: item.itemId,
			card: {
				dueAt: item.card.due,
				lastReviewAt: item.card.last_review ?? null,
				stability: 0,
				stabilityFast: 0,
				difficulty: 0,
				learningStep: item.card.learning_steps,
				scheduledDays: item.card.scheduled_days,
				reps: item.card.reps,
				lapses: item.card.lapses,
				state: item.card.state,
				scheduleStatus: item.card.state === 0 ? 'new' : item.card.state === 2 ? 'review' : 'learning',
				cardId: item.itemId,
			},
		})),
	}
}

/* v2 files stored no review history, so every card gets an empty journal to start accumulating one */
export const migrateV2FileJsonToV3 = (fileJson: V2FileJson): FileJson => {
	return {
		...fileJson,
		version: CURRENT_FILE_STRUCTURE_VERSION,
		items: fileJson.items.map((item) => ({
			/* the default comes first so that a journal already written into a v2 file survives */
			history: [],
			...item,
		})),
	}
}
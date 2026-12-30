import { CURRENT_FILE_STRUCTURE_VERSION } from "./constants"
import type { StoreRawState } from "./schemaTypes"

/* Defaults match DefaultScheduler options from 'ts-fsrs' */
export const getDefaultState = (): StoreRawState => {
    return {
        version: CURRENT_FILE_STRUCTURE_VERSION,
        mainContentItemsOrder: [],
        items: [],
        fsrsParams: {
            desiredRetention: 0.9,
            maximumInterval: 36500,
            enableFuzz: false,
            enableShortTerm: true,
            learningSteps: ['1m', '10m'],
            relearningSteps: ['10m'],
        },
    }
}
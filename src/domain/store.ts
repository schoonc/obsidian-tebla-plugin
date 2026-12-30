import autoBind from 'auto-bind';
import EventEmitter from 'eventemitter3';
import { DefaultScheduler, type Grade } from 'ts-fsrs';
import { v4 as uuidv4 } from 'uuid';
import { type Reactive, reactive, shallowReactive, toRaw, watch } from 'vue';
import type { StateRepository, StoreEvents } from './interfaces';
import type { StoreRawState } from './schemaTypes';

type StoreReactiveState = Reactive<StoreRawState>
type SortKey = 'due' | 'difficulty'

const gradeNumToGradeText = {
    1: 'Again',
    2: 'Hard',
    3: 'Good',
    4: 'Easy'
}

/* Explicit type argument: ReturnType of the generic DefaultScheduler does not instantiate Version */
const createScheduler = (fsrsParams: StoreRawState['fsrsParams']) => {
    return DefaultScheduler<'FSRS-7'>({
        desiredRetention: fsrsParams.desiredRetention,
        maximumInterval: fsrsParams.maximumInterval,
        enableFuzz: fsrsParams.enableFuzz,
        enableShortTerm: fsrsParams.enableShortTerm,
        learningSteps: fsrsParams.learningSteps,
        relearningSteps: fsrsParams.relearningSteps,
    });
}
type Scheduler = Awaited<ReturnType<typeof createScheduler>>

export class Store extends EventEmitter<StoreEvents> {
	gradeNumToGradeText = gradeNumToGradeText
	state: StoreReactiveState
	stateRepository: StateRepository
	curDate: Date
	curDateUpdaterIntervalId: ReturnType<typeof setInterval> | null
	schedulerPromise: Promise<Scheduler>
	initCalled: boolean
	destroyCalled: boolean
	unwatchState: (() => void) | null
	constructor(state: StoreRawState, stateRepository: StateRepository) {
		super()
		this.state = reactive(state)
		this.stateRepository = stateRepository
		this.curDate = new Date()
		this.curDateUpdaterIntervalId = null
		this.schedulerPromise = createScheduler(state.fsrsParams)
		this.initCalled = false
		this.destroyCalled = false
		this.unwatchState = null
		const self = shallowReactive(this)
		return autoBind(self)
	}
	init () {
		if (this.initCalled) {
			return
		}
		this.initCalled = true
		this.unwatchState = this.watchState()
		this.curDateUpdaterIntervalId = setInterval(() => {
			this.curDate = new Date()
		}, 1000)
	}
	destroy () {
		if (this.destroyCalled) {
			return
		}
		this.destroyCalled = true
		this.unwatchState?.()
		if (this.curDateUpdaterIntervalId) {
			clearInterval(this.curDateUpdaterIntervalId)
		}
		this.curDateUpdaterIntervalId = null
	}
	watchState () {
		return watch(() => {
			return this.state
		}, () => {
			this.stateRepository.giveState(toRaw(this.state))
		}, {
			deep: true
		})
	}
	setState (state: StoreRawState) {
		this.unwatchState?.()
		this.state = reactive(state)
		this.unwatchState = this.watchState()
	}
	/* Pushes the current state to the repository without waiting for a change, like the state watcher does */
	flush () {
		this.stateRepository.giveState(toRaw(this.state))
	}
	sort (by: SortKey) {
		this.state.items.sort((a, b) => {
			if (by === 'due') {
				return a.card.dueAt.getTime() - b.card.dueAt.getTime()
			} else if (by === 'difficulty') {
				return b.card.difficulty - a.card.difficulty
			} else {
				throw new Error(`Programming error: an unexpected sort key "${by}"`)
			}
		})
	}
	async addItem (question: string, answer: string) {
		const itemId = uuidv4()
		this.curDate = new Date()
		const scheduler = await this.schedulerPromise
		this.state.items.unshift({
			itemId,
			question,
			answer,
			card: scheduler.newCard({ cardId: itemId, now: this.curDate }),
			history: []
		})
		this.state.mainContentItemsOrder.push(itemId)
	}
	editItem (itemId: string, question: string, answer: string) {
		const item = this.getItem(itemId)
		if (!item) {
			this.emit('noItem')
			return
		}
		item.question = question
		item.answer = answer
	}
	getItem (itemId: string) {
		return this.state.items.find((item) => item.itemId === itemId)
	}
	deleteItem (itemId: string) {
		const item = this.getItem(itemId)
		if (!item) {
			this.emit('noItem')
			return
		}
		const stateItemIndex = this.state.items.findIndex((stateItem) => stateItem.itemId === itemId)
		this.state.items.splice(stateItemIndex, 1)
		const mainContentItemIndex = this.state.mainContentItemsOrder.findIndex((mainContentItem) => mainContentItem === itemId)
		this.state.mainContentItemsOrder.splice(mainContentItemIndex, 1)
	}
	async gradeItem (itemId: string, grade: Grade) {
		const item = this.getItem(itemId)
		if (!item) {
			this.emit('noItem')
			return
		}
		const now = new Date()
		const scheduler = await this.schedulerPromise
		const stateBeforeReview = item.card.state
		const result = scheduler.review({ card: item.card, grade, now })
		item.card = result.card
		item.history.push({ rating: grade, reviewTime: now, state: stateBeforeReview })
	}
}
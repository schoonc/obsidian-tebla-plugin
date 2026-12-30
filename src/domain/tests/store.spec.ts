import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { Store } from '../store'
import type { StoreRawState } from '../schemaTypes'
import type { StateRepository } from '../interfaces'
import { type Grade } from 'ts-fsrs'

vi.mock('vue', () => ({
  reactive: (obj: any) => obj,
  shallowReactive: (obj: any) => obj,
  toRaw: (obj: any) => obj,
  watch: vi.fn()
}))

vi.mock('uuid', () => ({
  v4: () => 'test-uuid'
}))

const createTestCard = (): StoreRawState['items'][number]['card'] => ({
  dueAt: new Date('2024-01-01T00:00:00Z'),
  lastReviewAt: null,
  stability: 0,
  stabilityFast: 0,
  difficulty: 0,
  learningStep: 0,
  scheduledDays: 0,
  reps: 0,
  lapses: 0,
  state: 0,
  scheduleStatus: 'new',
  cardId: 'test-card-id'
})

describe('Store', () => {
  let store: Store
  let mockStateRepository: StateRepository
  let mockState: StoreRawState

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2024-01-01T12:00:00Z'))
    vi.spyOn(global, 'clearInterval')

    mockStateRepository = {
      giveState: vi.fn()
    }

    mockState = {
      version: 1,
      mainContentItemsOrder: [],
      items: [],
      fsrsParams: {} as any
    } as StoreRawState

    store = new Store(mockState, mockStateRepository)
  })

  afterEach(() => {
    store.destroy()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  describe('constructor', () => {
    test('initializes with correct state and properties', () => {
      expect(store.state).toEqual(mockState)
      expect(store.stateRepository).toBe(mockStateRepository)
      expect(store.curDate).toBeInstanceOf(Date)
      expect(store.initCalled).toBe(false)
      expect(store.destroyCalled).toBe(false)
      expect(store.schedulerPromise).toBeInstanceOf(Promise)
    })
  })

  describe('init', () => {
    test('sets up state watcher and date updater', async () => {
      const { watch } = await import('vue')
      store.init()

      expect(store.initCalled).toBe(true)
      expect(watch).toHaveBeenCalled()
      expect(store.curDateUpdaterIntervalId).not.toBeNull()
    })

    test('does not initialize twice', async () => {
      const { watch } = await import('vue')
      store.init()
      vi.clearAllMocks()
      store.init()

      expect(watch).not.toHaveBeenCalled()
    })

    test('updates current date every second', () => {
      store.init()
      const initialDate = store.curDate

      vi.advanceTimersByTime(1000)
      expect(store.curDate).not.toBe(initialDate)
    })
  })

  describe('destroy', () => {
    test('cleans up resources', () => {
      store.init()
      const intervalId = store.curDateUpdaterIntervalId

      store.destroy()

      expect(store.destroyCalled).toBe(true)
      expect(store.curDateUpdaterIntervalId).toBeNull()
      expect(clearInterval).toHaveBeenCalledWith(intervalId)
    })

    test('does not destroy twice', () => {
      store.destroy()
      vi.clearAllMocks()
      store.destroy()

      expect(clearInterval).not.toHaveBeenCalled()
    })
  })

  describe('setState', () => {
    test('replaces state and re-watches', async () => {
      const { watch } = await import('vue')
      store.init()
      
      const newState: StoreRawState = {
        version: 1,
        mainContentItemsOrder: ['item1'],
        items: [{
          itemId: 'item1',
          question: 'Test question',
          answer: 'Test answer',
          card: createTestCard(),
          history: []
        }],
        fsrsParams: {} as any
      }

      store.setState(newState)

      expect(store.state).toEqual(newState)
      expect(watch).toHaveBeenCalledTimes(2)
    })
  })

  describe('addItem', () => {
    test('adds new item to state', async () => {
      await store.addItem('Question 1', 'Answer 1')

      expect(store.state.items).toHaveLength(1)
      expect(store.state.items[0]).toMatchObject({
        itemId: 'test-uuid',
        question: 'Question 1',
        answer: 'Answer 1'
      })
      expect(store.state.items[0].card).toBeDefined()
      expect(store.state.items[0].history).toEqual([])
      expect(store.state.mainContentItemsOrder).toContain('test-uuid')
    })

    test('adds item at the beginning of items array', async () => {
      store.state.items = [{
        itemId: 'existing',
        question: 'Existing',
        answer: 'Existing',
        card: createTestCard(),
        history: []
      }]

      await store.addItem('New', 'New')

      expect(store.state.items[0].itemId).toBe('test-uuid')
      expect(store.state.items[1].itemId).toBe('existing')
    })
  })

  describe('editItem', () => {
    beforeEach(() => {
      store.state.items = [{
        itemId: 'test-id',
        question: 'Old question',
        answer: 'Old answer',
        card: createTestCard(),
        history: []
      }]
    })

    test('edits existing item', () => {
      store.editItem('test-id', 'New question', 'New answer')

      expect(store.state.items[0].question).toBe('New question')
      expect(store.state.items[0].answer).toBe('New answer')
    })

    test('emits noItem event when item not found', () => {
      const noItemHandler = vi.fn()
      store.on('noItem', noItemHandler)

      store.editItem('non-existent', 'Question', 'Answer')

      expect(noItemHandler).toHaveBeenCalled()
      expect(store.state.items[0].question).toBe('Old question')
    })
  })

  describe('getItem', () => {
    test('returns item by id', () => {
      const item = {
        itemId: 'test-id',
        question: 'Question',
        answer: 'Answer',
        card: createTestCard(),
        history: []
      }
      store.state.items = [item]

      const result = store.getItem('test-id')

      expect(result).toBe(item)
    })

    test('returns undefined when item not found', () => {
      const result = store.getItem('non-existent')
      expect(result).toBeUndefined()
    })
  })

  describe('deleteItem', () => {
    beforeEach(() => {
      store.state.items = [{
        itemId: 'test-id',
        question: 'Question',
        answer: 'Answer',
        card: createTestCard(),
        history: []
      }]
      store.state.mainContentItemsOrder = ['test-id']
    })

    test('deletes existing item', () => {
      store.deleteItem('test-id')

      expect(store.state.items).toHaveLength(0)
      expect(store.state.mainContentItemsOrder).toHaveLength(0)
    })

    test('emits noItem event when item not found', () => {
      const noItemHandler = vi.fn()
      store.on('noItem', noItemHandler)

      store.deleteItem('non-existent')

      expect(noItemHandler).toHaveBeenCalled()
      expect(store.state.items).toHaveLength(1)
    })
  })

  describe('gradeItem', () => {
    beforeEach(() => {
      store.state.items = [{
        itemId: 'test-id',
        question: 'Question',
        answer: 'Answer',
        card: createTestCard(),
        history: []
      }]
    })

    test('grades existing item', async () => {
      const initialCard = { ...store.state.items[0].card }
      await store.gradeItem('test-id', 3 as Grade)

      expect(store.state.items[0].card).not.toEqual(initialCard)
    })

    test('appends a review to the history', async () => {
      await store.gradeItem('test-id', 3 as Grade)

      expect(store.state.items[0].history).toEqual([{
        rating: 3,
        reviewTime: new Date('2024-01-01T12:00:00Z'),
        state: 0
      }])
    })

    test('records the card state before the review', async () => {
      store.state.items[0].card = { ...createTestCard(), state: 2, scheduleStatus: 'review' }

      await store.gradeItem('test-id', 1 as Grade)

      expect(store.state.items[0].history).toHaveLength(1)
      expect(store.state.items[0].history[0].state).toBe(2)
      expect(store.state.items[0].card.state).not.toBe(2)
    })

    test('appends to the existing history in order', async () => {
      await store.gradeItem('test-id', 3 as Grade)
      vi.setSystemTime(new Date('2024-01-02T12:00:00Z'))
      await store.gradeItem('test-id', 3 as Grade)

      const history = store.state.items[0].history
      expect(history).toHaveLength(2)
      expect(history[1].reviewTime.getTime()).toBeGreaterThan(history[0].reviewTime.getTime())
    })

    test('emits noItem event when item not found', async () => {
      const noItemHandler = vi.fn()
      store.on('noItem', noItemHandler)

      await store.gradeItem('non-existent', 3 as Grade)

      expect(noItemHandler).toHaveBeenCalled()
    })
  })

  describe('sort', () => {
    test('sorts items by due date', () => {
      store.state.items = [
        {
          itemId: 'id1',
          question: 'Q1',
          answer: 'A1',
          card: { ...createTestCard(), dueAt: new Date('2024-01-03') },
          history: []
        },
        {
          itemId: 'id2',
          question: 'Q2',
          answer: 'A2',
          card: { ...createTestCard(), dueAt: new Date('2024-01-01') },
          history: []
        },
        {
          itemId: 'id3',
          question: 'Q3',
          answer: 'A3',
          card: { ...createTestCard(), dueAt: new Date('2024-01-02') },
          history: []
        }
      ]

      store.sort('due')

      expect(store.state.items[0].itemId).toBe('id2')
      expect(store.state.items[1].itemId).toBe('id3')
      expect(store.state.items[2].itemId).toBe('id1')
    })
  })

  describe('watchState', () => {
    test('notifies repository on state change', async () => {
      const { watch } = await import('vue')
      const watchCallback = vi.fn()
      vi.mocked(watch).mockImplementation((_, callback) => {
        watchCallback.mockImplementation(callback as any)
        return vi.fn() as any
      })

      store.init()
      watchCallback()

      expect(mockStateRepository.giveState).toHaveBeenCalledWith(mockState)
    })
  })

  describe('gradeNumToGradeText', () => {
    test('provides correct grade text mapping', () => {
      expect(store.gradeNumToGradeText).toEqual({
        1: 'Again',
        2: 'Hard',
        3: 'Good',
        4: 'Easy'
      })
    })
  })
})
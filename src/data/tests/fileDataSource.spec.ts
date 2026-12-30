import { beforeEach, describe, expect, test, vi } from 'vitest'
import { getTestData, getTestState, getV1MigratedState, getV1TestData, getV2TestData } from '../../../tests/testData'
import { FileDataSource } from '../fileDataSource'
import type { StoreRawState } from '../../domain/schemaTypes'

describe('FileDataSource', () => {
    let testData: string
    let testState: StoreRawState
    let dataSource: FileDataSource
    beforeEach(() => {
        testData = getTestData()
        testState = getTestState()
        dataSource = new FileDataSource()
    })
    test('converts markdown data to state object', () => {
        expect(FileDataSource.dataToState(testData).state).toEqual(testState)
    })
    test('migrates v1 data to the current format', () => {
        expect(FileDataSource.dataToState(getV1TestData()).state).toEqual(getV1MigratedState())
    })
    test('migrates v2 data to the current format', () => {
        expect(FileDataSource.dataToState(getV2TestData()).state).toEqual(testState)
    })
    test('keeps a journal already written into a v2 file', () => {
        const entry = { rating: 3 as const, reviewTime: new Date('2025-08-21T13:24:51.733Z'), state: 2 as const }
        const dataWithHistory = getV2TestData().replace(
            '"itemId": "0f5e0d1c-7ce9-4783-baa3-c9534f279a03",\n      "card"',
            `"itemId": "0f5e0d1c-7ce9-4783-baa3-c9534f279a03",\n      "history": [{ "rating": 3, "reviewTime": "2025-08-21T13:24:51.733Z", "state": 2 }],\n      "card"`
        )

        expect(FileDataSource.dataToState(dataWithHistory).state.items[0].history).toEqual([entry])
    })
    test('reports migration only for older file structure versions', () => {
        expect(FileDataSource.dataToState(testData).migrated).toBe(false)
        expect(FileDataSource.dataToState(getV1TestData()).migrated).toBe(true)
        expect(FileDataSource.dataToState(getV2TestData()).migrated).toBe(true)
    })
    test('converts state object to markdown data', () => {
        expect(FileDataSource.stateToData(testState)).toEqual(testData)
    })
    test('emits state event when given markdown data', () => {
        const onState = vi.fn()
        dataSource.on('state', onState)
        dataSource.giveData(testData)
        expect(onState).toHaveBeenCalledWith(testState)
    })
    test('emits data event when given state object', () => {
        const onData = vi.fn()
        dataSource.on('data', onData)
        dataSource.giveState(testState)
        expect(onData).toHaveBeenCalledWith(testData)
    })
    test('keeps the review history through a round trip', () => {
        const stateWithHistory: StoreRawState = {
            ...testState,
            items: testState.items.map((item, index) => ({
                ...item,
                history: index === 0 ? [{
                    rating: 3,
                    reviewTime: new Date('2025-08-20T13:24:51.733Z'),
                    state: 1
                }] : []
            }))
        }

        expect(FileDataSource.dataToState(FileDataSource.stateToData(stateWithHistory)).state).toEqual(stateWithHistory)
    })
})
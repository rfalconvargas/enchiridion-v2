import type { SalientProject } from './types'

const DATABASE_NAME = 'salient-projects'
const DATABASE_VERSION = 1
const PROJECT_STORE = 'projects'
const META_STORE = 'meta'
const LAST_OPENED_KEY = 'lastOpenedProjectId'

let databasePromise: Promise<IDBDatabase> | undefined

function getDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(PROJECT_STORE)) {
        database.createObjectStore(PROJECT_STORE, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open local project storage.'))
  })

  return databasePromise
}

function waitForRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to read local project storage.'))
  })
}

export async function getProjects(): Promise<SalientProject[]> {
  const database = await getDatabase()
  const transaction = database.transaction(PROJECT_STORE, 'readonly')
  const projects = await waitForRequest(
    transaction.objectStore(PROJECT_STORE).getAll(),
  )
  return projects.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
}

export async function saveProject(project: SalientProject): Promise<void> {
  const database = await getDatabase()
  const transaction = database.transaction(PROJECT_STORE, 'readwrite')
  await waitForRequest(transaction.objectStore(PROJECT_STORE).put(project))
}

export async function deleteProject(id: string): Promise<void> {
  const database = await getDatabase()
  const transaction = database.transaction(PROJECT_STORE, 'readwrite')
  await waitForRequest(transaction.objectStore(PROJECT_STORE).delete(id))
}

export async function getLastOpenedProjectId(): Promise<string | undefined> {
  const database = await getDatabase()
  const transaction = database.transaction(META_STORE, 'readonly')
  const id = await waitForRequest(
    transaction.objectStore(META_STORE).get(LAST_OPENED_KEY),
  )
  return typeof id === 'string' ? id : undefined
}

export async function setLastOpenedProjectId(id: string): Promise<void> {
  const database = await getDatabase()
  const transaction = database.transaction(META_STORE, 'readwrite')
  await waitForRequest(
    transaction.objectStore(META_STORE).put(id, LAST_OPENED_KEY),
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent as ReactMouseEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { deleteProject as deleteStoredProject, getLastOpenedProjectId, getProjects, saveProject, setLastOpenedProjectId } from './db'
import {
  getCloudProjects,
  deleteCloudProject,
  getSalientSupabaseClient,
  saveCloudProject,
} from './supabase'
import type {
  AssetCue,
  CueFilter,
  CueStatus,
  CueType,
  SalientProject,
  ScriptSelection,
} from './types'
import {
  buildGoogleImagesUrl,
  buildSearchUrl,
  buildYouTubeUrl,
  clampBatchSize,
  createEmptyProject,
  createId,
  exportProject,
  getSearchableCues,
  getYouTubeSearchableCues,
  hasOverlappingCue,
  matchesFilter,
  prepareImportedProject,
  validateImportedProject,
} from './utils'

type SaveState = 'loading' | 'saving' | 'saved' | 'error'

const filters: { value: CueFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'image', label: 'Image' },
  { value: 'icon', label: 'Icon' },
  { value: 'text', label: 'Text' },
  { value: 'video', label: 'Video' },
  { value: 'queued', label: 'Queued' },
  { value: 'opened', label: 'Opened' },
  { value: 'complete', label: 'Complete' },
]

const cueTypes: CueType[] = ['icon', 'text', 'image', 'video']
const cueStatuses: CueStatus[] = ['queued', 'opened', 'complete']

function getSelectionOffset(
  container: HTMLElement,
  target: Node,
  targetOffset: number,
): number | null {
  try {
    const range = document.createRange()
    range.selectNodeContents(container)
    range.setEnd(target, targetOffset)
    return range.toString().length
  } catch {
    return null
  }
}

function getScriptSelection(container: HTMLElement): ScriptSelection | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null

  const range = selection.getRangeAt(0)
  if (
    !container.contains(range.startContainer) ||
    !container.contains(range.endContainer)
  ) {
    return null
  }

  const startOffset = getSelectionOffset(
    container,
    range.startContainer,
    range.startOffset,
  )
  const endOffset = getSelectionOffset(container, range.endContainer, range.endOffset)
  const phrase = range.toString()

  if (
    startOffset === null ||
    endOffset === null ||
    startOffset >= endOffset ||
    !phrase.trim()
  ) {
    return null
  }

  return {
    startOffset,
    endOffset,
    phrase,
    rect: range.getBoundingClientRect(),
  }
}

function clearBrowserSelection(): void {
  window.getSelection()?.removeAllRanges()
}

function formatStatus(status: CueStatus): string {
  return status[0].toUpperCase() + status.slice(1)
}

function cueTypeLabel(type: CueType): string {
  return type.toUpperCase()
}

function createAssetCue(
  projectId: string,
  selection: ScriptSelection,
  type: CueType,
): AssetCue {
  const createdAt = Date.now()
  return {
    id: createId('cue'),
    projectId,
    startOffset: selection.startOffset,
    endOffset: selection.endOffset,
    phrase: selection.phrase,
    searchQuery: selection.phrase.trim(),
    type,
    status: 'queued',
    createdAt,
  }
}

export default function SalientApp() {
  const [project, setProject] = useState<SalientProject | null>(null)
  const [allProjects, setAllProjects] = useState<SalientProject[]>([])
  const [saveState, setSaveState] = useState<SaveState>('loading')
  const [toast, setToast] = useState<string | null>(null)
  const [selection, setSelection] = useState<ScriptSelection | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [importTitle, setImportTitle] = useState('')
  const [launchpad, setLaunchpad] = useState<AssetCue[]>([])
  const [werePopupsBlocked, setWerePopupsBlocked] = useState(false)
  const [cloudUser, setCloudUser] = useState<User | null>(null)
  const [cloudError, setCloudError] = useState<string | null>(null)

  const scriptRef = useRef<HTMLDivElement>(null)
  const scriptFileInputRef = useRef<HTMLInputElement>(null)
  const projectFileInputRef = useRef<HTMLInputElement>(null)
  const saveTimeoutRef = useRef<number | undefined>(undefined)
  const scrollTimeoutRef = useRef<number | undefined>(undefined)
  const cloudUserRef = useRef<User | null>(null)

  const persistProject = useCallback(async (nextProject: SalientProject) => {
    setSaveState('saving')
    try {
      await saveProject(nextProject)
      const user = cloudUserRef.current
      if (user) {
        const cloudSave = await saveCloudProject(user.id, nextProject)
        if (!cloudSave.ok) throw new Error(cloudSave.error)
      }
      setAllProjects((current) => {
        const existing = current.some((item) => item.id === nextProject.id)
        const next = existing
          ? current.map((item) => (item.id === nextProject.id ? nextProject : item))
          : [...current, nextProject]
        return next.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      })
      setSaveState('saved')
    } catch {
      setSaveState('error')
      setToast(cloudUserRef.current
        ? 'Saved locally, but cloud sync failed. Your work is safe on this browser.'
        : 'Salient could not save this project locally. Check browser storage permissions.')
    }
  }, [])

  const updateProject = useCallback(
    (
      update: (current: SalientProject) => SalientProject,
      options: { immediate?: boolean } = {},
    ) => {
      setProject((current) => {
        if (!current) return current
        const next = { ...update(current), updatedAt: Date.now() }
        if (options.immediate) void persistProject(next)
        return next
      })
    },
    [persistProject],
  )

  useEffect(() => {
    let isMounted = true

    void (async () => {
      try {
        const [projects, lastOpenedId] = await Promise.all([
          getProjects(),
          getLastOpenedProjectId(),
        ])
        if (!isMounted) return

        const restored =
          projects.find((item) => item.id === lastOpenedId) ?? projects[0]
        if (restored) {
          setAllProjects(projects)
          setProject(restored)
        } else {
          const initialProject = createEmptyProject()
          setAllProjects([initialProject])
          setProject(initialProject)
          void persistProject(initialProject)
          void setLastOpenedProjectId(initialProject.id)
        }
        setSaveState('saved')
      } catch {
        if (!isMounted) return
        setSaveState('error')
        setToast('Salient could not open local project storage.')
      }
    })()

    return () => {
      isMounted = false
      window.clearTimeout(saveTimeoutRef.current)
      window.clearTimeout(scrollTimeoutRef.current)
    }
  }, [persistProject])

  const mergeCloudProjects = useCallback(async (user: User) => {
    const cloudProjects = await getCloudProjects(user.id)
    if (!cloudProjects.ok) {
      setCloudError(cloudProjects.error)
      return
    }

    const localProjects = await getProjects()
    const projectsById = new Map(localProjects.map((item) => [item.id, item]))
    const projectsToUpload: SalientProject[] = []

    for (const cloudProject of cloudProjects.projects) {
      const localProject = projectsById.get(cloudProject.id)
      if (!localProject || cloudProject.updatedAt > localProject.updatedAt) {
        projectsById.set(cloudProject.id, cloudProject)
      } else if (localProject.updatedAt > cloudProject.updatedAt) {
        projectsToUpload.push(localProject)
      }
    }

    for (const localProject of localProjects) {
      if (!cloudProjects.projects.some((item) => item.id === localProject.id)) {
        projectsToUpload.push(localProject)
      }
    }

    for (const projectToUpload of projectsToUpload) {
      const cloudSave = await saveCloudProject(user.id, projectToUpload)
      if (!cloudSave.ok) {
        setCloudError(cloudSave.error)
        return
      }
    }

    const mergedProjects = [...projectsById.values()].sort(
      (a, b) => b.lastOpenedAt - a.lastOpenedAt,
    )
    await Promise.all(mergedProjects.map((item) => saveProject(item)))
    const lastOpenedId = await getLastOpenedProjectId()
    const restored = mergedProjects.find((item) => item.id === lastOpenedId) ?? mergedProjects[0]
    if (restored) {
      setAllProjects(mergedProjects)
      setProject(restored)
    }
    setCloudError(null)
  }, [])

  useEffect(() => {
    const client = getSalientSupabaseClient()
    if (!client) return

    let isMounted = true
    const applyUser = (user: User | null) => {
      cloudUserRef.current = user
      if (!isMounted) return
      setCloudUser(user)
      if (user) void mergeCloudProjects(user)
    }

    void client.auth.getUser().then(({ data, error }) => {
      if (error) setCloudError(error.message)
      applyUser(data.user)
    })
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [mergeCloudProjects])

  useEffect(() => {
    if (!project) return
    window.clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = window.setTimeout(() => {
      void persistProject(project)
    }, 450)

    return () => window.clearTimeout(saveTimeoutRef.current)
  }, [project, persistProject])

  useEffect(() => {
    if (!project || !scriptRef.current) return
    scriptRef.current.scrollTop = project.scriptScrollPosition
  }, [project?.id])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const filteredCues = useMemo(
    () =>
      project
        ? project.assetCues.filter((cue) => matchesFilter(cue, project.activeFilter))
        : [],
    [project],
  )

  const searchableCues = useMemo(
    () => (project ? getSearchableCues(project.assetCues) : []),
    [project],
  )

  const videoSearchableCues = useMemo(
    () => (project ? getYouTubeSearchableCues(project.assetCues) : []),
    [project],
  )

  const boundedBatchSize = project
    ? clampBatchSize(project.batchSize, searchableCues.length)
    : 1

  const renderScript = useCallback(() => {
    if (!project?.sourceScript) return null
    const pieces: React.ReactNode[] = []
    let cursor = 0

    const sortedCues = [...project.assetCues].sort(
      (a, b) => a.startOffset - b.startOffset,
    )

    for (const cue of sortedCues) {
      if (cursor < cue.startOffset) {
        pieces.push(project.sourceScript.slice(cursor, cue.startOffset))
      }
      pieces.push(
        <mark
          className={`salient-highlight salient-highlight--${cue.type}`}
          key={cue.id}
          title={`${cueTypeLabel(cue.type)} cue: ${cue.phrase}`}
        >
          {project.sourceScript.slice(cue.startOffset, cue.endOffset)}
        </mark>,
      )
      cursor = cue.endOffset
    }

    if (cursor < project.sourceScript.length) {
      pieces.push(project.sourceScript.slice(cursor))
    }

    return pieces
  }, [project])

  const handleScriptSelection = () => {
    const container = scriptRef.current
    if (!container || !project?.sourceScript) return

    const nextSelection = getScriptSelection(container)
    if (!nextSelection) return

    if (
      hasOverlappingCue(
        project.assetCues,
        nextSelection.startOffset,
        nextSelection.endOffset,
      )
    ) {
      clearBrowserSelection()
      setSelection(null)
      setToast('That selection overlaps an existing cue. Choose an uncovered phrase.')
      return
    }

    setSelection(nextSelection)
  }

  const addCue = (type: CueType) => {
    if (!selection || !project) return
    const cue = createAssetCue(project.id, selection, type)

    updateProject((current) => ({
      ...current,
      assetCues: [...current.assetCues, cue],
    }))
    setSelection(null)
    clearBrowserSelection()
  }

  const updateCue = (
    cueId: string,
    updates: Partial<Pick<AssetCue, 'type' | 'status' | 'searchQuery'>>,
  ) => {
    updateProject((current) => ({
      ...current,
      assetCues: current.assetCues.map((cue) =>
        cue.id === cueId ? { ...cue, ...updates } : cue,
      ),
    }))
  }

  const deleteCue = (cueId: string) => {
    updateProject((current) => ({
      ...current,
      assetCues: current.assetCues.filter((cue) => cue.id !== cueId),
    }))
  }

  const createProject = () => {
    const nextProject = createEmptyProject()
    setProject(nextProject)
    setAllProjects((current) => [nextProject, ...current])
    setLaunchpad([])
    setSelection(null)
    void persistProject(nextProject)
    void setLastOpenedProjectId(nextProject.id)
  }

  const deleteCurrentProject = async () => {
    if (!project) return
    if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return

    const user = cloudUserRef.current
    if (user) {
      const cloudDelete = await deleteCloudProject(user.id, project.id)
      if (!cloudDelete.ok) {
        setCloudError(cloudDelete.error)
        setToast('Project was not deleted because cloud sync failed.')
        return
      }
    }

    const remainingProjects = allProjects.filter((item) => item.id !== project.id)
    const nextProject = remainingProjects[0] ?? createEmptyProject()
    await deleteStoredProject(project.id)
    if (remainingProjects.length === 0) await saveProject(nextProject)
    setAllProjects(remainingProjects.length === 0 ? [nextProject] : remainingProjects)
    setProject(nextProject)
    setLaunchpad([])
    setSelection(null)
    await setLastOpenedProjectId(nextProject.id)
    if (user && remainingProjects.length === 0) {
      const cloudSave = await saveCloudProject(user.id, nextProject)
      if (!cloudSave.ok) setCloudError(cloudSave.error)
    }
    setToast('Project deleted.')
  }

  const saveCurrentProjectNow = useCallback(() => {
    setProject((current) => {
      if (!current) return current
      const nextProject = { ...current, updatedAt: Date.now() }
      void persistProject(nextProject)
      return nextProject
    })
  }, [persistProject])

  const signInWithGoogle = async () => {
    const client = getSalientSupabaseClient()
    if (!client) {
      setToast('Cloud sync is not configured for this deployment yet.')
      return
    }
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/salient` },
    })
    if (error) setCloudError(error.message)
  }

  const signOut = async () => {
    const client = getSalientSupabaseClient()
    if (!client) return
    const { error } = await client.auth.signOut()
    if (error) setCloudError(error.message)
  }

  useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveCurrentProjectNow()
        setToast('Project saved.')
      }
    }
    window.addEventListener('keydown', handleSaveShortcut)
    return () => window.removeEventListener('keydown', handleSaveShortcut)
  }, [saveCurrentProjectNow])

  const openProject = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextProject = allProjects.find((item) => item.id === event.target.value)
    if (!nextProject) return
    const openedProject = { ...nextProject, lastOpenedAt: Date.now() }
    setProject(openedProject)
    setLaunchpad([])
    setSelection(null)
    void persistProject(openedProject)
    void setLastOpenedProjectId(openedProject.id)
  }

  const importScript = (sourceScript: string, title: string) => {
    if (!project || !sourceScript.trim() || !title.trim()) {
      setToast('Add a project title and a non-empty .txt or .md script first.')
      return
    }

    const nextProject: SalientProject = {
      ...project,
      title: title.trim(),
      sourceScript,
      assetCues: [],
      scriptScrollPosition: 0,
      activeFilter: 'all',
      updatedAt: Date.now(),
    }
    setProject(nextProject)
    setImportText('')
    setImportTitle('')
    setIsImportOpen(false)
    setLaunchpad([])
    setSelection(null)
    void persistProject(nextProject)
  }

  const handleScriptFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!/\.(txt|md)$/i.test(file.name)) {
      setToast('Only .txt and .md script files are supported.')
      return
    }

    try {
      const fileTitle = file.name.replace(/\.(txt|md)$/i, '').trim()
      importScript(await file.text(), importTitle.trim() || fileTitle)
    } catch {
      setToast('Salient could not read that script file.')
    }
  }

  const handleProjectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const parsed: unknown = JSON.parse(await file.text())
      const validation = validateImportedProject(parsed)
      if (!validation.valid) {
        setToast(validation.error)
        return
      }
      const importedProject = prepareImportedProject(validation.project)
      setProject(importedProject)
      setAllProjects((current) => [importedProject, ...current])
      setLaunchpad([])
      setSelection(null)
      setIsImportOpen(false)
      void persistProject(importedProject)
      void setLastOpenedProjectId(importedProject.id)
    } catch {
      setToast('This file is not valid Salient project JSON.')
    }
  }

  const downloadProject = () => {
    if (!project) return
    const payload = JSON.stringify(exportProject(project), null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${project.title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'salient-project'}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  const updateScriptScroll = () => {
    const scrollPosition = scriptRef.current?.scrollTop ?? 0
    window.clearTimeout(scrollTimeoutRef.current)
    scrollTimeoutRef.current = window.setTimeout(() => {
      updateProject((current) => ({
        ...current,
        scriptScrollPosition: scrollPosition,
      }))
    }, 180)
  }

  const launchBatch = (batch: AssetCue[]) => {
    if (!project || batch.length === 0) return
    const launchedIds = new Set<string>()
    let blockedCount = 0

    for (const cue of batch) {
      const opened = window.open(
        buildSearchUrl(cue),
        '_blank',
        'noopener,noreferrer',
      )
      if (opened) {
        opened.opener = null
        launchedIds.add(cue.id)
      } else {
        blockedCount += 1
      }
    }

    setLaunchpad(batch)
    setWerePopupsBlocked(blockedCount > 0)
    if (launchedIds.size > 0) {
      updateProject(
        (current) => ({
          ...current,
          assetCues: current.assetCues.map((cue) =>
            launchedIds.has(cue.id) ? { ...cue, status: 'opened' } : cue,
          ),
        }),
        { immediate: true },
      )
    }
    if (blockedCount > 0) {
      setToast(
        `${blockedCount} search ${blockedCount === 1 ? 'tab was' : 'tabs were'} blocked. Allow pop-ups for this site, then use the launchpad below.`,
      )
    }
  }

  const launchSearches = () => {
    launchBatch(searchableCues.slice(0, boundedBatchSize))
  }

  const launchYouTubeSearches = () => {
    launchBatch(videoSearchableCues)
  }

  const preventSelectionLoss = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
  }

  if (!project) {
    return (
      <main className="salient-loading" aria-live="polite">
        Opening your local Salient workspace…
      </main>
    )
  }

  return (
    <main className="salient-app">
      <header className="salient-header">
        <a className="salient-wordmark" href="/salient" aria-label="Salient home">
          salient<span>.</span>
        </a>
        <div className="salient-project-picker">
          <label htmlFor="salient-project-select">Project</label>
          <select
            id="salient-project-select"
            value={project.id}
            onChange={openProject}
          >
            {allProjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
        <input
          className="salient-project-title"
          aria-label="Current project title"
          value={project.title}
          onChange={(event) =>
            updateProject((current) => ({
              ...current,
              title: event.target.value || 'Untitled project',
            }))
          }
        />
        <div className="salient-header-actions">
          <span className={`salient-save-status salient-save-status--${saveState}`} aria-live="polite">
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'error'
                ? 'Error'
                : saveState === 'loading'
                  ? 'Loading…'
                  : 'Saved'}
          </span>
          <button className="salient-button salient-button--quiet" onClick={createProject}>
            New project
          </button>
          <button className="salient-button salient-button--danger" onClick={() => void deleteCurrentProject()}>
            Delete project
          </button>
          <button className="salient-button salient-button--quiet" onClick={saveCurrentProjectNow}>
            Save
          </button>
          <button className="salient-button salient-button--quiet" onClick={() => setIsImportOpen(true)}>
            Import
          </button>
          <button className="salient-button" onClick={downloadProject}>
            Export JSON
          </button>
          {cloudUser ? (
            <button className="salient-button salient-button--quiet" onClick={signOut} title={cloudUser.email ?? undefined}>
              Sign out
            </button>
          ) : (
            <button className="salient-button salient-button--quiet" onClick={signInWithGoogle}>
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      <div className="salient-workspace">
        <section className="salient-script-panel" aria-labelledby="script-heading">
          <div className="salient-panel-heading">
            <div>
              <p className="salient-eyebrow">Source script</p>
              <h1 id="script-heading">Select a phrase to add a visual cue.</h1>
            </div>
            <span className="salient-readonly-label">Read-only after import</span>
          </div>
          {project.sourceScript ? (
            <div
              className="salient-script"
              ref={scriptRef}
              onMouseUp={handleScriptSelection}
              onKeyUp={handleScriptSelection}
              onScroll={updateScriptScroll}
              tabIndex={0}
              aria-label="Imported script. Select a phrase to create an asset cue."
            >
              <div className="salient-script-content">{renderScript()}</div>
            </div>
          ) : (
            <div className="salient-script-empty">
              <h2>Start with a completed script</h2>
              <p>Paste text or import a .txt or .md file. Salient will preserve the original script while you create visual search cues.</p>
              <button className="salient-button" onClick={() => setIsImportOpen(true)}>
                Import script
              </button>
            </div>
          )}
        </section>

        <aside className="salient-cues-panel" aria-labelledby="cues-heading">
          <div className="salient-cues-main">
            <div className="salient-panel-heading salient-panel-heading--cues">
              <div>
                <p className="salient-eyebrow">Asset queue</p>
                <h2 id="cues-heading">{project.assetCues.length} visual cues</h2>
              </div>
              <span className="salient-cue-count">
                {searchableCues.length} searchable
              </span>
            </div>

            <div className="salient-filters" aria-label="Asset cue filters">
              {filters.map((filter) => (
                <button
                  className={`salient-filter ${project.activeFilter === filter.value ? 'is-active' : ''}`}
                  key={filter.value}
                  onClick={() =>
                    updateProject((current) => ({
                      ...current,
                      activeFilter: filter.value,
                    }))
                  }
                >
                  {filter.label}
                </button>
              ))}
            </div>

            {filteredCues.length > 0 ? (
              <div className="salient-cue-list">
                {filteredCues.map((cue) => {
                  const sequence = project.assetCues.findIndex((item) => item.id === cue.id) + 1
                  return (
                    <article className="salient-cue-row" key={cue.id}>
                      <span className="salient-cue-sequence">{String(sequence).padStart(2, '0')}</span>
                      <div className="salient-cue-details">
                        <input
                          aria-label={`Search query for cue ${sequence}`}
                          className="salient-cue-query"
                          value={cue.searchQuery}
                          onChange={(event) =>
                            updateCue(cue.id, { searchQuery: event.target.value })
                          }
                        />
                        <p title={cue.phrase} className="salient-cue-phrase">
                          “{cue.phrase}”
                        </p>
                      </div>
                      <div className="salient-cue-controls">
                        <select
                          aria-label={`Type for cue ${sequence}`}
                          className={`salient-type-select salient-type-select--${cue.type}`}
                          value={cue.type}
                          onChange={(event) =>
                            updateCue(cue.id, { type: event.target.value as CueType })
                          }
                        >
                          {cueTypes.map((type) => (
                            <option key={type} value={type}>
                              {cueTypeLabel(type)}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`Status for cue ${sequence}`}
                          className="salient-status-select"
                          value={cue.status}
                          onChange={(event) =>
                            updateCue(cue.id, { status: event.target.value as CueStatus })
                          }
                        >
                          {cueStatuses.map((status) => (
                            <option key={status} value={status}>
                              {formatStatus(status)}
                            </option>
                          ))}
                        </select>
                        <div className="salient-cue-actions">
                          <button
                            className="salient-icon-button"
                            disabled={cue.status === 'complete'}
                            onClick={() => updateCue(cue.id, { status: 'complete' })}
                            aria-label={`Mark cue ${sequence} complete`}
                            title="Mark complete"
                          >
                            ✓
                          </button>
                          <button
                            className="salient-icon-button"
                            disabled={cue.status === 'queued'}
                            onClick={() => updateCue(cue.id, { status: 'queued' })}
                            aria-label={`Reset cue ${sequence} to queued`}
                            title="Reset to queued"
                          >
                            ↺
                          </button>
                          <button
                            className="salient-icon-button salient-icon-button--danger"
                            onClick={() => deleteCue(cue.id)}
                            aria-label={`Delete cue ${sequence}`}
                            title="Delete cue"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="salient-cues-empty">
                <h3>No cues in this view</h3>
                <p>
                  {project.assetCues.length
                    ? 'Choose another filter to see the remaining asset cues.'
                    : 'Select a phrase in the script, then classify it as an icon, text, or image.'}
                </p>
              </div>
            )}
          </div>

          <footer className="salient-batch-bar">
            <div className="salient-batch-section">
              <div className="salient-batch-copy">
                <span>Queued image &amp; icon searches</span>
                <strong>{searchableCues.length} ready</strong>
              </div>
              <div className="salient-batch-controls">
                <label htmlFor="salient-batch-size">Batch size {boundedBatchSize}</label>
                <input
                  id="salient-batch-size"
                  type="range"
                  min="1"
                  max={Math.max(1, Math.min(20, searchableCues.length))}
                  value={boundedBatchSize}
                  disabled={searchableCues.length === 0}
                  onChange={(event) =>
                    updateProject((current) => ({
                      ...current,
                      batchSize: Number(event.target.value),
                    }))
                  }
                />
                <button
                  className="salient-button"
                  disabled={searchableCues.length === 0}
                  onClick={launchSearches}
                >
                  Open next {boundedBatchSize} searches
                </button>
              </div>
            </div>
            <div className="salient-batch-section salient-batch-section--video">
              <div className="salient-batch-copy">
                <span>Queued video searches</span>
                <strong>{videoSearchableCues.length} ready for YouTube</strong>
              </div>
              <button
                className="salient-button salient-button--video"
                disabled={videoSearchableCues.length === 0}
                onClick={launchYouTubeSearches}
              >
                Open all {videoSearchableCues.length} YouTube searches
              </button>
            </div>
          </footer>
        </aside>
      </div>

      {selection && (
        <div
          className="salient-selection-popover"
          style={{
            left: Math.min(
              Math.max(12, selection.rect.left),
              window.innerWidth - 264,
            ),
            top: Math.min(selection.rect.bottom + 10, window.innerHeight - 54),
          }}
          role="dialog"
          aria-label="Choose asset cue type"
        >
          <span>Add as</span>
          {cueTypes.map((type) => (
            <button
              key={type}
              className={`salient-popover-button salient-popover-button--${type}`}
              onMouseDown={preventSelectionLoss}
              onClick={() => addCue(type)}
            >
              {cueTypeLabel(type)}
            </button>
          ))}
          <button
            className="salient-popover-cancel"
            onMouseDown={preventSelectionLoss}
            onClick={() => {
              setSelection(null)
              clearBrowserSelection()
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {isImportOpen && (
        <div className="salient-modal-backdrop" role="presentation">
          <section
            className="salient-import-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="salient-import-title"
          >
            <button
              className="salient-modal-close"
              onClick={() => setIsImportOpen(false)}
              aria-label="Close import dialog"
            >
              ×
            </button>
            <p className="salient-eyebrow">Import</p>
            <h2 id="salient-import-title">Bring in a finished script</h2>
            <p className="salient-modal-copy">Paste the script below or choose a plain-text file. Importing a new script replaces this project’s script and clears its existing cues.</p>
            <label className="salient-import-title-field" htmlFor="salient-import-project-title">
              Project title <span aria-hidden="true">*</span>
            </label>
            <input
              id="salient-import-project-title"
              value={importTitle}
              onChange={(event) => setImportTitle(event.target.value)}
              placeholder="e.g. Volcano explainer"
              aria-required="true"
              required
            />
            <textarea
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder="Paste a completed script here…"
              aria-label="Script text to import"
              autoFocus
            />
            <div className="salient-modal-actions">
              <button
                className="salient-button salient-button--quiet"
                onClick={() => scriptFileInputRef.current?.click()}
              >
                Choose .txt or .md
              </button>
              <button className="salient-button" disabled={!importText.trim() || !importTitle.trim()} onClick={() => importScript(importText, importTitle)}>
                Import pasted script
              </button>
            </div>
            <div className="salient-import-divider"><span>or</span></div>
            <p className="salient-modal-copy">Already have a Salient project?</p>
            <button
              className="salient-button salient-button--quiet"
              onClick={() => projectFileInputRef.current?.click()}
            >
              Import project JSON
            </button>
          </section>
        </div>
      )}

      {launchpad.length > 0 && (
        <section className="salient-launchpad" aria-labelledby="salient-launchpad-title">
          <div>
            <p className="salient-eyebrow">Fallback launchpad</p>
            <h2 id="salient-launchpad-title">
              {werePopupsBlocked ? 'Pop-ups may be blocked. Open searches individually.' : 'Search batch ready'}
            </h2>
          </div>
          <div className="salient-launchpad-links">
            {launchpad.map((cue, index) => (
              <a
                key={cue.id}
                href={cue.type === 'video' ? buildYouTubeUrl(cue) : buildGoogleImagesUrl(cue)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {index + 1}. {cue.searchQuery || cue.phrase}
              </a>
            ))}
          </div>
        </section>
      )}

      <input
        ref={scriptFileInputRef}
        type="file"
        accept=".txt,.md,text/plain,text/markdown"
        hidden
        onChange={handleScriptFile}
      />
      <input
        ref={projectFileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleProjectFile}
      />

      {toast && (
        <div className="salient-toast" role="status">
          {toast}
        </div>
      )}
      {cloudError && (
        <div className="salient-cloud-error" role="alert">
          Cloud sync: {cloudError}
        </div>
      )}
    </main>
  )
}

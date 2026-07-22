import type {
  AssetCue,
  CueFilter,
  CueStatus,
  CueType,
  ExportedProject,
  SalientProject,
} from './types'

const cueTypes: CueType[] = ['icon', 'text', 'image', 'video']
const cueStatuses: CueStatus[] = ['queued', 'opened', 'complete']
const cueFilters: CueFilter[] = ['all', ...cueTypes, ...cueStatuses]

export function createId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  return uuid ? `${prefix}-${uuid}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function createEmptyProject(title = 'Untitled project'): SalientProject {
  const now = Date.now()
  return {
    id: createId('project'),
    title,
    sourceScript: '',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    scriptScrollPosition: 0,
    activeFilter: 'all',
    batchSize: 5,
    assetCues: [],
  }
}

export function rangesOverlap(
  startOffset: number,
  endOffset: number,
  comparisonStart: number,
  comparisonEnd: number,
): boolean {
  return startOffset < comparisonEnd && endOffset > comparisonStart
}

export function hasOverlappingCue(
  cues: AssetCue[],
  startOffset: number,
  endOffset: number,
): boolean {
  return cues.some((cue) =>
    rangesOverlap(startOffset, endOffset, cue.startOffset, cue.endOffset),
  )
}

export function getSearchableCues(cues: AssetCue[]): AssetCue[] {
  return cues.filter(
    (cue) =>
      cue.status === 'queued' &&
      (cue.type === 'image' || cue.type === 'icon'),
  )
}

export function getYouTubeSearchableCues(cues: AssetCue[]): AssetCue[] {
  return cues.filter((cue) => cue.status === 'queued' && cue.type === 'video')
}

export function buildGoogleImagesUrl(cue: AssetCue): string {
  const query =
    cue.type === 'icon'
      ? `${cue.searchQuery.trim()} icon svg transparent`
      : cue.searchQuery.trim()

  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`
}

export function buildYouTubeUrl(cue: AssetCue): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(cue.searchQuery.trim())}`
}

export function buildSearchUrl(cue: AssetCue): string {
  return cue.type === 'video' ? buildYouTubeUrl(cue) : buildGoogleImagesUrl(cue)
}

export function matchesFilter(cue: AssetCue, filter: CueFilter): boolean {
  return filter === 'all' || cue.type === filter || cue.status === filter
}

export function clampBatchSize(value: number, searchableCueCount: number): number {
  const upperBound = Math.min(20, Math.max(1, searchableCueCount))
  return Math.min(upperBound, Math.max(1, Math.round(value)))
}

export function exportProject(project: SalientProject): ExportedProject {
  return {
    version: 1,
    exportedAt: Date.now(),
    project,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCueType(value: unknown): value is CueType {
  return typeof value === 'string' && cueTypes.includes(value as CueType)
}

function isCueStatus(value: unknown): value is CueStatus {
  return typeof value === 'string' && cueStatuses.includes(value as CueStatus)
}

function isCueFilter(value: unknown): value is CueFilter {
  return typeof value === 'string' && cueFilters.includes(value as CueFilter)
}

function isFiniteNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0
  )
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validateCue(
  value: unknown,
  sourceScript: string,
  projectId: string,
): value is AssetCue {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    value.projectId === projectId &&
    isFiniteNonNegativeInteger(value.startOffset) &&
    isFiniteNonNegativeInteger(value.endOffset) &&
    value.startOffset < value.endOffset &&
    value.endOffset <= sourceScript.length &&
    typeof value.phrase === 'string' &&
    value.phrase === sourceScript.slice(value.startOffset, value.endOffset) &&
    typeof value.searchQuery === 'string' &&
    isCueType(value.type) &&
    isCueStatus(value.status) &&
    isFiniteTimestamp(value.createdAt)
  )
}

export function validateImportedProject(value: unknown):
  | { valid: true; project: SalientProject }
  | { valid: false; error: string } {
  const candidate =
    isRecord(value) && 'project' in value ? value.project : value

  if (!isRecord(candidate)) {
    return { valid: false, error: 'The JSON file does not contain a project.' }
  }

  const { assetCues, sourceScript } = candidate
  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.title !== 'string' ||
    typeof sourceScript !== 'string' ||
    !isFiniteTimestamp(candidate.createdAt) ||
    !isFiniteTimestamp(candidate.updatedAt) ||
    !isFiniteTimestamp(candidate.lastOpenedAt) ||
    !isFiniteNonNegativeInteger(candidate.scriptScrollPosition) ||
    !isCueFilter(candidate.activeFilter) ||
    !isFiniteNonNegativeInteger(candidate.batchSize) ||
    !Array.isArray(assetCues)
  ) {
    return {
      valid: false,
      error: 'The project data is incomplete or uses an unsupported format.',
    }
  }

  const validatedSourceScript = sourceScript as string
  const validatedProjectId = candidate.id as string

  if (!assetCues.every((cue) => validateCue(cue, validatedSourceScript, validatedProjectId))) {
    return {
      valid: false,
      error: 'One or more asset cues do not match this project’s source script.',
    }
  }

  const cueIds = new Set(assetCues.map((cue) => cue.id))
  if (cueIds.size !== assetCues.length) {
    return { valid: false, error: 'The project contains duplicate cue IDs.' }
  }

  const sortedCues = [...assetCues].sort(
    (a, b) => a.startOffset - b.startOffset || a.endOffset - b.endOffset,
  )
  if (
    sortedCues.some((cue, index) =>
      index > 0
        ? rangesOverlap(
            cue.startOffset,
            cue.endOffset,
            sortedCues[index - 1].startOffset,
            sortedCues[index - 1].endOffset,
          )
        : false,
    )
  ) {
    return { valid: false, error: 'The project contains overlapping cues.' }
  }

  return {
    valid: true,
    project: {
      id: candidate.id,
      title: candidate.title,
      sourceScript,
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
      lastOpenedAt: candidate.lastOpenedAt,
      scriptScrollPosition: candidate.scriptScrollPosition,
      activeFilter: candidate.activeFilter,
      batchSize: clampBatchSize(candidate.batchSize, getSearchableCues(assetCues).length),
      assetCues,
    },
  }
}

export function prepareImportedProject(project: SalientProject): SalientProject {
  const now = Date.now()
  const projectId = createId('project')

  return {
    ...project,
    id: projectId,
    title: project.title.trim() || 'Imported project',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    assetCues: project.assetCues.map((cue) => ({
      ...cue,
      id: createId('cue'),
      projectId,
    })),
  }
}

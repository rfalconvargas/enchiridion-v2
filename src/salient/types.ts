export type CueType = 'icon' | 'text' | 'image' | 'video'

export type CueStatus = 'queued' | 'opened' | 'complete'

export type CueFilter =
  | 'all'
  | CueType
  | CueStatus

export type AssetCue = {
  id: string
  projectId: string
  startOffset: number
  endOffset: number
  phrase: string
  searchQuery: string
  type: CueType
  status: CueStatus
  createdAt: number
}

export type SalientProject = {
  id: string
  title: string
  sourceScript: string
  createdAt: number
  updatedAt: number
  lastOpenedAt: number
  scriptScrollPosition: number
  activeFilter: CueFilter
  batchSize: number
  assetCues: AssetCue[]
}

export type ExportedProject = {
  version: 1
  exportedAt: number
  project: SalientProject
}

export type ScriptSelection = {
  startOffset: number
  endOffset: number
  phrase: string
  rect: DOMRect
}

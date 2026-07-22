import assert from 'node:assert/strict'
import test from 'node:test'

const utils = await import(process.env.SALIENT_UTILS_PATH)
const imageCue = { id: 'image-1', projectId: 'project-1', startOffset: 0, endOffset: 4, phrase: 'City', searchQuery: 'city at night', type: 'image', status: 'queued', createdAt: 1 }

test('only queued image and icon cues are searchable', () => {
  const cues = [imageCue, { ...imageCue, id: 'icon-1', type: 'icon' }, { ...imageCue, id: 'text-1', type: 'text' }, { ...imageCue, id: 'opened-1', status: 'opened' }]
  assert.deepEqual(utils.getSearchableCues(cues).map((cue) => cue.id), ['image-1', 'icon-1'])
})

test('Google Images URLs encode queries and decorate icon searches', () => {
  assert.equal(utils.buildGoogleImagesUrl(imageCue), 'https://www.google.com/search?tbm=isch&q=city%20at%20night')
  assert.equal(utils.buildGoogleImagesUrl({ ...imageCue, type: 'icon' }), 'https://www.google.com/search?tbm=isch&q=city%20at%20night%20icon%20svg%20transparent')
})

test('queued video cues use YouTube and never enter a Google Images batch', () => {
  const videoCue = { ...imageCue, id: 'video-1', type: 'video', searchQuery: 'edit pacing tutorial' }
  assert.deepEqual(utils.getSearchableCues([videoCue]), [])
  assert.deepEqual(utils.getYouTubeSearchableCues([videoCue]).map((cue) => cue.id), ['video-1'])
  assert.equal(utils.buildYouTubeUrl(videoCue), 'https://www.youtube.com/results?search_query=edit%20pacing%20tutorial')
})

test('touching ranges are allowed while overlaps are rejected', () => {
  assert.equal(utils.rangesOverlap(0, 4, 4, 7), false)
  assert.equal(utils.rangesOverlap(0, 4, 3, 7), true)
  assert.equal(utils.hasOverlappingCue([imageCue], 4, 8), false)
  assert.equal(utils.hasOverlappingCue([imageCue], 3, 8), true)
})

test('project imports reject overlapping cue ranges', () => {
  const project = { id: 'project-1', title: 'Test', sourceScript: 'City lights', createdAt: 1, updatedAt: 1, lastOpenedAt: 1, scriptScrollPosition: 0, activeFilter: 'all', batchSize: 5, assetCues: [imageCue] }
  assert.equal(utils.validateImportedProject(project).valid, true)
  assert.equal(utils.validateImportedProject({ ...project, assetCues: [imageCue, { ...imageCue, id: 'image-2', startOffset: 3, endOffset: 8 }] }).valid, false)
})

test('project imports reject cues that belong to another project or phrase', () => {
  const project = { id: 'project-1', title: 'Test', sourceScript: 'City lights', createdAt: 1, updatedAt: 1, lastOpenedAt: 1, scriptScrollPosition: 0, activeFilter: 'all', batchSize: 5, assetCues: [imageCue] }
  assert.equal(utils.validateImportedProject({ ...project, assetCues: [{ ...imageCue, projectId: 'project-2' }] }).valid, false)
  assert.equal(utils.validateImportedProject({ ...project, assetCues: [{ ...imageCue, phrase: 'Wrong' }] }).valid, false)
})

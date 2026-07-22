import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { SalientProject } from './types'
import { validateImportedProject } from './utils'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

let client: SupabaseClient | null = null

export function getSalientSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabasePublishableKey) return null
  if (!client) client = createClient(supabaseUrl, supabasePublishableKey)
  return client
}

export async function getCloudProjects(userId: string): Promise<
  | { ok: true; projects: SalientProject[] }
  | { ok: false; error: string }
> {
  const supabase = getSalientSupabaseClient()
  if (!supabase) return { ok: false, error: 'Cloud sync is not configured.' }

  const { data, error } = await supabase
    .from('salient_projects')
    .select('project')
    .eq('user_id', userId)

  if (error) return { ok: false, error: error.message }
  const projects = (data ?? [])
    .map((row) => validateImportedProject(row.project))
    .filter((result): result is { valid: true; project: SalientProject } => result.valid)
    .map((result) => result.project)

  return { ok: true, projects }
}

export async function saveCloudProject(
  userId: string,
  project: SalientProject,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = getSalientSupabaseClient()
  if (!supabase) return { ok: false, error: 'Cloud sync is not configured.' }

  const { error } = await supabase.from('salient_projects').upsert(
    {
      user_id: userId,
      id: project.id,
      project,
      updated_at: new Date(project.updatedAt).toISOString(),
    },
    { onConflict: 'user_id,id' },
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function deleteCloudProject(
  userId: string,
  projectId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = getSalientSupabaseClient()
  if (!supabase) return { ok: false, error: 'Cloud sync is not configured.' }

  const { error } = await supabase
    .from('salient_projects')
    .delete()
    .eq('user_id', userId)
    .eq('id', projectId)

  return error ? { ok: false, error: error.message } : { ok: true }
}

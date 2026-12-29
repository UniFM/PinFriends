import { send } from './http'

export async function checkBackend(): Promise<boolean> {
  try {
    const result = await send<{ status: string }>('/health', { timeout: 5000 })
    return result.status === 'UP'
  } catch {
    return false
  }
}

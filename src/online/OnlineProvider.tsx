import { createContext, useContext, type ReactNode } from 'react'
import { useApp } from '../store/AppStore'
import { useOnlineRoom, type OnlineRoomApi } from './useOnlineRoom'

/**
 * Keeps the online room connection alive above the router, so hosts and players can
 * browse other app tabs in the lobby without dropping the room. Focus Shield only
 * kicks in once a game is actually running.
 */
const OnlineContext = createContext<OnlineRoomApi | null>(null)

export function OnlineProvider({ children }: { children: ReactNode }) {
  const { profile } = useApp()
  const api = useOnlineRoom(profile)
  return <OnlineContext.Provider value={api}>{children}</OnlineContext.Provider>
}

export function useOnline(): OnlineRoomApi {
  const ctx = useContext(OnlineContext)
  if (!ctx) throw new Error('useOnline must be used inside OnlineProvider')
  return ctx
}

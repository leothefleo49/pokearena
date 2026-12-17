import { useCallback, useEffect, useRef, useState } from 'react'
import { useData } from '../data/DataContext'
import type { Profile } from '../store/AppStore'
import {
  computeGroups, createHostRoom, hostAdvance, hostHandleMessage, hostReturnToLobby, hostSetSettings, hostSpinClue, hostStartGame,
  hostTick, toPublicState, type EngineData,
} from './engine'
import { RoomTransport, makeRoomCode, normalizeRoomCode, type NetStatus } from './transport'
import type { HostRoomState, OnlineSettings, RoomPublicState, WireMessage } from './types'

const GAMES_KEY = 'pokearena.online.games.v1'

function loadMyGames(): number[] {
  try {
    const raw = localStorage.getItem(GAMES_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.map(Number).filter((n) => Number.isFinite(n)) : []
  } catch {
    return []
  }
}

export interface OnlineRoomApi {
  role: 'host' | 'client' | null
  code: string
  room: RoomPublicState | null
  status: NetStatus
  broker: string
  hostLost: boolean
  error: string | null
  myGames: number[]
  setMyGames: (games: number[]) => void
  createRoom: (over?: { name: string; avatar: string }) => void
  joinRoom: (rawCode: string, over?: { name: string; avatar: string }) => void
  leaveRoom: () => void
  sendChat: (text: string) => void
  submitAction: (payload: Record<string, unknown>) => void
  // host-only controls
  updateSettings: (settings: OnlineSettings) => void
  startGame: () => void
  returnToLobby: () => void
  advanceGroup: (groupId: string) => void
  spinClue: (groupId: string) => void
}

export function useOnlineRoom(profile: Profile): OnlineRoomApi {
  const { core, details } = useData()
  const dataRef = useRef<EngineData>({ core, details })
  dataRef.current = { core, details }
  const profileRef = useRef(profile)
  profileRef.current = profile
  const netProfileRef = useRef(profile)
  netProfileRef.current = profile

  const [role, setRole] = useState<'host' | 'client' | null>(null)
  const [code, setCode] = useState('')
  const [hostRoom, setHostRoom] = useState<HostRoomState | null>(null)
  const [clientRoom, setClientRoom] = useState<RoomPublicState | null>(null)
  const [status, setStatus] = useState<NetStatus>('offline')
  const [broker, setBroker] = useState('')
  const [hostLost, setHostLost] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [myGames, setMyGamesState] = useState<number[]>(() => loadMyGames())

  const transportRef = useRef<RoomTransport | null>(null)
  const roleRef = useRef<'host' | 'client' | null>(null)
  const codeRef = useRef('')
  const hostRoomRef = useRef<HostRoomState | null>(null)
  const clientRoomRef = useRef<RoomPublicState | null>(null)
  const myGamesRef = useRef<number[]>(myGames)
  const lastRecvRef = useRef<number>(0)
  const joinedOnceRef = useRef(false)
  const handleMsgRef = useRef<(msg: WireMessage) => void>(() => {})

  hostRoomRef.current = hostRoom
  clientRoomRef.current = clientRoom
  roleRef.current = role
  codeRef.current = code

  const setMyGames = useCallback((games: number[]) => {
    const sorted = Array.from(new Set(games)).sort((a, b) => a - b)
    myGamesRef.current = sorted
    setMyGamesState(sorted)
    try { localStorage.setItem(GAMES_KEY, JSON.stringify(sorted)) } catch { /* ignore */ }
    const t = transportRef.current
    if (!t) return
    if (roleRef.current === 'host') {
      setHostRoom((prev) => prev ? hostHandleMessage(prev, { room: prev.code, from: prev.hostId, type: 'games', payload: { games: sorted }, ts: Date.now() }, dataRef.current, Date.now()) : prev)
    } else if (roleRef.current === 'client') {
      t.publish({ type: 'games', payload: { games: sorted } })
    }
  }, [])

  const teardown = useCallback((announce: boolean) => {
    const t = transportRef.current
    const r = roleRef.current
    if (t) {
      if (announce) {
        try {
          if (r === 'host') t.publish({ type: 'host_left', payload: {} })
          else if (r === 'client') t.publish({ type: 'leave', payload: {} })
        } catch { /* ignore */ }
      }
      t.disconnect()
    }
    transportRef.current = null
    roleRef.current = null
    hostRoomRef.current = null
    clientRoomRef.current = null
    joinedOnceRef.current = false
    lastRecvRef.current = 0
  }, [])

  const leaveRoom = useCallback(() => {
    teardown(true)
    setRole(null); setCode(''); setHostRoom(null); setClientRoom(null); setStatus('offline'); setBroker(''); setHostLost(false); setError(null)
  }, [teardown])

  // Clean up only when the page unmounts.
  useEffect(() => () => {
    teardown(true)
  }, [teardown])

  const handleMessage = useCallback((msg: WireMessage) => {
    const now = Date.now()
    if (roleRef.current === 'host') {
      setHostRoom((prev) => {
        if (!prev) return prev
        return hostHandleMessage(prev, msg, dataRef.current, now)
      })
      return
    }
    if (roleRef.current === 'client') {
      if (msg.type === 'host_left') {
        setHostLost(true)
        return
      }
      if (msg.type === 'state') {
        const state = (msg.payload as { state?: RoomPublicState } | undefined)?.state
        if (!state || state.code !== codeRef.current) return
        lastRecvRef.current = Date.now()
        joinedOnceRef.current = true
        setHostLost(false)
        setError(null)
        setClientRoom(state)
      }
    }
  }, [])
  handleMsgRef.current = handleMessage

  const onStatus = useCallback((s: NetStatus, b: string) => {
    setStatus(s)
    setBroker(b)
    if (s === 'connected') {
      lastRecvRef.current = Date.now()
      if (roleRef.current === 'host') {
        const hr = hostRoomRef.current
        const t = transportRef.current
        if (hr && t) {
          t.publish({ type: 'state', payload: { state: toPublicState(hr, Date.now()) } })
        }
      } else if (roleRef.current === 'client') {
        const t = transportRef.current
        if (t) {
          t.publish({ type: 'join', payload: { name: netProfileRef.current.name, avatar: netProfileRef.current.avatar, games: myGamesRef.current } })
        }
      }
    }
  }, [])
  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus

  const createRoom = useCallback((over?: { name: string; avatar: string }) => {
    teardown(false)
    const newCode = makeRoomCode()
    const now = Date.now()
    const prof = over ? { ...profileRef.current, ...over } : profileRef.current
    netProfileRef.current = prof
    const hostId = prof.playerId
    const room = createHostRoom(newCode, hostId, prof, now)
    // Seed host's saved game list so the lobby reflects their library right away.
    const roomWithGames = hostHandleMessage(room, { room: newCode, from: hostId, type: 'join', payload: { name: prof.name, avatar: prof.avatar, games: myGamesRef.current }, ts: now }, dataRef.current, now)
    setError(null); setHostLost(false)
    setRole('host'); roleRef.current = 'host'
    setCode(newCode); codeRef.current = newCode
    setHostRoom(roomWithGames); hostRoomRef.current = roomWithGames
    setClientRoom(null)
    setStatus('connecting')
    const t = new RoomTransport(newCode, hostId, (m) => handleMsgRef.current(m), (s, b) => onStatusRef.current(s, b))
    transportRef.current = t
    t.connect()
  }, [teardown])

  const joinRoom = useCallback((rawCode: string, over?: { name: string; avatar: string }) => {
    const newCode = normalizeRoomCode(rawCode)
    if (newCode.length < 4) {
      setError('Enter a valid room code (at least 4 letters or numbers).')
      return
    }
    teardown(false)
    const prof = over ? { ...profileRef.current, ...over } : profileRef.current
    netProfileRef.current = prof
    const selfId = prof.playerId
    setError(null); setHostLost(false)
    setRole('client'); roleRef.current = 'client'
    setCode(newCode); codeRef.current = newCode
    setHostRoom(null); setClientRoom(null); clientRoomRef.current = null
    joinedOnceRef.current = false
    lastRecvRef.current = Date.now()
    setStatus('connecting')
    const t = new RoomTransport(newCode, selfId, (m) => handleMsgRef.current(m), (s, b) => onStatusRef.current(s, b))
    transportRef.current = t
    t.connect()
    // Send an immediate join attempt, plus the connected callback will send another.
    window.setTimeout(() => {
      if (roleRef.current === 'client' && transportRef.current === t) {
        t.publish({ type: 'join', payload: { name: netProfileRef.current.name, avatar: netProfileRef.current.avatar, games: myGamesRef.current } })
      }
    }, 350)
  }, [teardown])

  /* ---------- Host publish + tick loops ---------- */
  useEffect(() => {
    if (role !== 'host' || !hostRoom) return
    const t = transportRef.current
    if (!t || status !== 'connected') return
    t.publish({ type: 'state', payload: { state: toPublicState(hostRoom, Date.now()) } })
  }, [role, hostRoom, status])

  useEffect(() => {
    if (role !== 'host') return
    const tick = window.setInterval(() => {
      setHostRoom((prev) => {
        if (!prev) return prev
        return hostTick(prev, dataRef.current, Date.now())
      })
    }, 700)
    const beat = window.setInterval(() => {
      const t = transportRef.current
      const hr = hostRoomRef.current
      if (t && hr) t.publish({ type: 'state', payload: { state: toPublicState(hr, Date.now()) } })
    }, 2400)
    return () => { window.clearInterval(tick); window.clearInterval(beat) }
  }, [role])

  /* ---------- Client join/ping + stale detection loops ---------- */
  useEffect(() => {
    if (role !== 'client') return
    const join = window.setInterval(() => {
      if (joinedOnceRef.current) return
      const t = transportRef.current
      if (t) t.publish({ type: 'join', payload: { name: netProfileRef.current.name, avatar: netProfileRef.current.avatar, games: myGamesRef.current } })
    }, 1700)
    const ping = window.setInterval(() => {
      const t = transportRef.current
      if (!t) return
      t.publish({ type: 'ping', payload: {} })
      if (!joinedOnceRef.current) t.publish({ type: 'join', payload: { name: netProfileRef.current.name, avatar: netProfileRef.current.avatar, games: myGamesRef.current } })
    }, 2800)
    const stale = window.setInterval(() => {
      if (!joinedOnceRef.current && Date.now() - lastRecvRef.current > 6000) {
        if (!hostLost) setHostLost(true)
        return
      }
      if (joinedOnceRef.current && Date.now() - lastRecvRef.current > 13000) {
        if (!hostLost) setHostLost(true)
      }
    }, 1300)
    return () => { window.clearInterval(join); window.clearInterval(ping); window.clearInterval(stale) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, code])

  // Browser tab switches throttle timers, so refresh presence/state immediately whenever this tab
  // becomes visible or focused again. This keeps lobby rooms alive across tab switches.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === 'hidden') return
      const t = transportRef.current
      const r = roleRef.current
      if (!t || !r) return
      lastRecvRef.current = Date.now()
      if (r === 'host') {
        const hr = hostRoomRef.current
        if (hr) t.publish({ type: 'state', payload: { state: toPublicState(hr, Date.now()) } })
      } else {
        t.publish({ type: 'ping', payload: {} })
        if (!joinedOnceRef.current) t.publish({ type: 'join', payload: { name: netProfileRef.current.name, avatar: netProfileRef.current.avatar, games: myGamesRef.current } })
      }
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    window.addEventListener('online', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
      window.removeEventListener('online', wake)
    }
  }, [])

  // When a client has joined, keep their selected game library synced with the host copy.
  useEffect(() => {
    if (role !== 'client' || !clientRoom || !transportRef.current) return
    if (clientRoom.phase !== 'lobby') return
    const mine = clientRoom.players.find((p) => p.id === profile.playerId)
    if (!mine) return
    if (mine.games.join(',') !== myGamesRef.current.join(',')) {
      transportRef.current.publish({ type: 'games', payload: { games: myGamesRef.current } })
    }
  }, [role, clientRoom, profile.playerId])

  /* ---------- Actions ---------- */
  const sendChat = useCallback((text: string) => {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 280)
    if (!clean) return
    const t = transportRef.current
    if (!t) return
    if (roleRef.current === 'host') {
      setHostRoom((prev) => prev ? hostHandleMessage(prev, { room: prev.code, from: prev.hostId, type: 'chat', payload: { text: clean }, ts: Date.now() }, dataRef.current, Date.now()) : prev)
    } else {
      t.publish({ type: 'chat', payload: { text: clean } })
    }
  }, [])

  const submitAction = useCallback((payload: Record<string, unknown>) => {
    const t = transportRef.current
    if (!t) return
    if (roleRef.current === 'host') {
      setHostRoom((prev) => prev ? hostHandleMessage(prev, { room: prev.code, from: prev.hostId, type: 'action', payload, ts: Date.now() }, dataRef.current, Date.now()) : prev)
    } else {
      t.publish({ type: 'action', payload })
    }
  }, [])

  const updateSettings = useCallback((settings: OnlineSettings) => {
    setHostRoom((prev) => prev ? hostSetSettings(prev, settings, dataRef.current, Date.now()) : prev)
  }, [])

  const startGame = useCallback(() => {
    setHostRoom((prev) => prev ? hostStartGame(prev, dataRef.current, Date.now()) : prev)
  }, [])

  const returnToLobby = useCallback(() => {
    setHostRoom((prev) => prev ? hostReturnToLobby(prev, Date.now()) : prev)
  }, [])

  const advanceGroup = useCallback((groupId: string) => {
    setHostRoom((prev) => prev ? hostAdvance(prev, groupId, dataRef.current, Date.now()) : prev)
  }, [])

  const spinClue = useCallback((groupId: string) => {
    setHostRoom((prev) => prev ? hostSpinClue(prev, groupId, dataRef.current, Date.now()) : prev)
  }, [])

  const room: RoomPublicState | null = role === 'host' && hostRoom
    ? toPublicState(hostRoom, Date.now())
    : clientRoom

  return {
    role, code, room, status, broker, hostLost, error, myGames, setMyGames,
    createRoom, joinRoom, leaveRoom, sendChat, submitAction, updateSettings, startGame, returnToLobby, advanceGroup, spinClue,
  }
}

export { computeGroups }

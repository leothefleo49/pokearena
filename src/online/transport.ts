import mqtt, { type MqttClient } from 'mqtt'
import type { WireMessage } from './types'

export type NetStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'error'

const BROKERS = [
  { url: 'wss://broker.emqx.io:8084/mqtt', name: 'EMQX' },
  { url: 'wss://broker.hivemq.com:8884/mqtt', name: 'HiveMQ' },
]

/**
 * Real-time room transport over public MQTT-over-WebSocket brokers.
 * No server or account is required, so the app stays a pure static Vercel deploy.
 * Every room has its own random code-derived topic; messages are JSON frames.
 */
export class RoomTransport {
  readonly topic: string
  private client: MqttClient | null = null
  private stopped = false
  private brokerIdx = 0
  private connectedOnce = false
  private fallbackTimer: number | null = null
  private status: NetStatus = 'connecting'
  private reconnectAttempts = 0
  brokerName = BROKERS[0].name

  constructor(
    public code: string,
    public selfId: string,
    private onMessage: (msg: WireMessage) => void,
    private onStatus: (status: NetStatus, broker: string) => void,
  ) {
    this.topic = `pokearena/v3/r/${code.toUpperCase()}`
  }

  private setStatus(s: NetStatus) {
    if (this.status === s) return
    this.status = s
    this.onStatus(s, this.brokerName)
  }

  connect() {
    this.stopped = false
    this.open()
  }

  private clearFallback() {
    if (this.fallbackTimer != null) {
      window.clearTimeout(this.fallbackTimer)
      this.fallbackTimer = null
    }
  }

  private open() {
    if (this.stopped) return
    const broker = BROKERS[this.brokerIdx % BROKERS.length]
    this.brokerName = broker.name
    this.setStatus(this.status === 'connecting' ? 'connecting' : 'reconnecting')
    let client: MqttClient
    try {
      client = mqtt.connect(broker.url, {
        clientId: `pa_${Math.random().toString(36).slice(2, 12)}`,
        clean: true,
        reconnectPeriod: 2500,
        connectTimeout: 7500,
        keepalive: 25,
        protocolVersion: 4,
        resubscribe: false,
      })
    } catch (e) {
      this.tryNextBroker()
      return
    }
    this.client = client
    let settled = false

    client.on('connect', () => {
      if (this.stopped) { try { client.end(true) } catch { /* ignore */ } return }
      this.clearFallback()
      this.connectedOnce = true
      this.reconnectAttempts = 0
      client.subscribe(this.topic, { qos: 0 }, (err) => {
        if (this.stopped) return
        if (err) {
          this.setStatus('error')
          this.tryNextBroker()
        } else {
          this.setStatus('connected')
        }
      })
    })

    client.on('message', (_topic, payload) => {
      try {
        const text = payload.toString('utf8')
        const msg = JSON.parse(text) as WireMessage
        if (!msg || typeof msg.type !== 'string') return
        if (msg.from === this.selfId) return
        this.onMessage(msg)
      } catch {
        // ignore malformed frames
      }
    })

    client.on('reconnect', () => {
      if (!this.stopped) this.setStatus('reconnecting')
    })

    client.on('close', () => {
      if (!this.stopped && !this.connectedOnce) {
        // still trying first connection; fallback timer handles switching brokers
      } else if (!this.stopped) {
        this.reconnectAttempts += 1
        this.setStatus('reconnecting')
      }
    })

    client.on('error', (err: Error) => {
      if (this.stopped) return
      // eslint-disable-next-line no-console
      console.warn(`[PokéArena online] ${broker.name} transport error:`, err?.message || err)
      if (!this.connectedOnce) {
        // try the next broker quickly (give fallback timer a short head start)
        settled = true
        window.setTimeout(() => { if (!this.connectedOnce && !this.stopped && this.client === client) this.tryNextBroker() }, 900)
      }
    })

    // If the chosen broker doesn't connect in time, switch to the next one.
    this.clearFallback()
    this.fallbackTimer = window.setTimeout(() => {
      if (!settled && !this.connectedOnce && !this.stopped && this.client === client) {
        this.tryNextBroker()
      }
    }, 9000)
  }

  private tryNextBroker() {
    if (this.stopped) return
    const old = this.client
    this.client = null
    this.clearFallback()
    if (old) {
      try { old.removeAllListeners(); old.end(true) } catch { /* ignore */ }
    }
    this.brokerIdx = (this.brokerIdx + 1) % BROKERS.length
    this.connectedOnce = false
    this.setStatus('reconnecting')
    this.open()
  }

  publish(msg: Omit<WireMessage, 'room' | 'from' | 'ts'> & { room?: string; from?: string; ts?: number }): boolean {
    const client = this.client
    if (!client || this.stopped) return false
    const frame: WireMessage = {
      room: this.code.toUpperCase(), from: this.selfId, ts: Date.now(), type: msg.type, payload: msg.payload,
    }
    try {
      client.publish(this.topic, JSON.stringify(frame), { qos: 0 })
      return true
    } catch {
      return false
    }
  }

  disconnect() {
    this.stopped = true
    this.clearFallback()
    const c = this.client
    this.client = null
    if (c) {
      try { c.removeAllListeners(); c.end(true) } catch { /* ignore */ }
    }
    this.status = 'offline'
  }
}

export function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const BUNDLE = join(__dirname, '..', '..', 'client', 'scifig.js')
const PKG = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { name: string }

interface Registration {
  readonly slot: string
  readonly options: Record<string, unknown>
  readonly component: unknown
}

function loadBundle(): { id: string; exports: Record<string, unknown> } {
  const code = readFileSync(BUNDLE, 'utf8')
  let loaded: { id: string; factory: (require: (name: string) => unknown) => Record<string, unknown> } | undefined
  const fakeWindow = {
    __ModuleLoader__: {
      load: (entry: { id: string; factory: (require: (name: string) => unknown) => Record<string, unknown> }) => {
        loaded = entry
      },
    },
  }
  const run = new Function('window', code) as (window: unknown) => void
  run(fakeWindow)
  if (loaded === undefined) throw new Error('bundle did not call window.__ModuleLoader__.load')
  const react = {
    createElement: (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children }),
  }
  const exports = loaded.factory((name: string) => {
    if (name === 'react') return react
    throw new Error(`unexpected require(${name})`)
  })
  return { id: loaded.id, exports }
}

function applyRecorder(exports: Record<string, unknown>): { registrations: Registration[]; injects: string[] } {
  const registrations: Registration[] = []
  const injects: string[] = []
  const ctx = {
    slots: {
      inject: (slot: string, callback: () => unknown) => {
        injects.push(slot)
        callback()
        return () => undefined
      },
      register: (options: Record<string, unknown>, component: unknown) => {
        registrations.push({ slot: String(options.name), options, component })
        return () => undefined
      },
    },
    effect: (callback: () => unknown) => {
      callback()
      return () => undefined
    },
  }
  const apply = exports.apply as (ctx: unknown) => void
  apply(ctx)
  return { registrations, injects }
}

describe('SciFig browser bundle contract', () => {
  it('loads under package.json name (@louisultra/dsh-scifig)', () => {
    const { id } = loadBundle()
    expect(id).toBe(PKG.name)
  })

  it('declares inject: [slots]', () => {
    const { exports } = loadBundle()
    expect(exports.inject).toEqual(['slots'])
  })

  it('registers sidebar.panellist entry and keyed main panel under id scifig', () => {
    const { exports } = loadBundle()
    const { registrations, injects } = applyRecorder(exports)
    expect(injects).toEqual(['sidebar.panellist', 'main'])

    const entry = registrations.find(r => r.slot === 'sidebar.panellist')
    expect(entry).toBeDefined()
    expect(entry?.options.id).toBe('scifig')
    expect(entry?.options.label).toBe('SciFig 科研绘图')
    expect(typeof entry?.component).toBe('function')

    const panel = registrations.find(r => r.slot === 'main')
    expect(panel).toBeDefined()
    expect(panel?.options.key).toBe('scifig')
    expect(typeof panel?.component).toBe('function')
  })

  it('registers only those two slots', () => {
    const { exports } = loadBundle()
    const { registrations } = applyRecorder(exports)
    expect(registrations).toHaveLength(2)
  })
})

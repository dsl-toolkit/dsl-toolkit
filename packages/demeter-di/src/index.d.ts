// demeter-di.d.ts

/** The resolved container: services and constants are read by name. */
export interface Container {
  [key: string]: any
}

/** What an `observe` listener receives after every resolution. */
export interface ResolutionRecord {
  kind: 'define' | 'compose' | 'create'
  /** The name that was resolved. */
  name: string
  /** The names the service asked for; empty for a `define`. */
  dependencies: string[]
  /** The service that asked for it, or `null` when read from outside. */
  requestedBy: string | null
  /** `true` when a `compose` result was reused instead of built. */
  cached: boolean
  /**
   * Milliseconds the service took, dependencies included. `0` for a `define`
   * and for a cached hit. For an async service: only the synchronous part.
   */
  duration: number
  /** What was handed out; the promise itself for an async service. */
  value: any
}

export type Observer = (record: ResolutionRecord) => void

export interface ServiceStats {
  kind: 'define' | 'compose' | 'create'
  resolutions: number
  /** `compose` only. */
  cacheHits?: number
  /** `compose` only: the time of the one run that built the value. */
  firstRunMs?: number
  /** `compose` only: `cacheHits * firstRunMs`, an estimate. */
  savedMs?: number
  /** `create` only: the time of all runs together. */
  totalMs?: number
  /** The services that asked for this one. */
  requestedBy: string[]
}

/** What `container._stats` returns when the chain had `.stats(true)`. */
export interface ContainerStats {
  totals: { resolutions: number, cacheHits: number, firstRunMs: number, savedMs: number }
  services: { [name: string]: ServiceStats }
  /** Registered names that were never resolved, from inside or outside. */
  unused: string[]
}

/**
 * The chain of `define` / `compose` / `create` commands. Calling it with no
 * arguments builds the container.
 */
export interface ContainerFactory {
  /** Call `listener` after every resolution. May be chained several times. */
  observe(listener: Observer): ContainerFactory
  /**
   * Keep statistics, read back as `container._stats`. It needs the argument:
   * an empty call would build the container.
   */
  stats(enabled: boolean): ContainerFactory
  define<T>(name: string, value: T): ContainerFactory
  compose<T>(
    name: string,
    service: (...args: any[]) => T,
    dependencies?: string[]
  ): ContainerFactory
  create<T>(
    name: string,
    service: (...args: any[]) => T,
    dependencies?: string[]
  ): ContainerFactory
  (): Container
}

/** Call it to get a fresh, independent `ContainerFactory` chain. */
export interface ContainerFactoryFactory {
  (): ContainerFactory
}

/** A dsl-framework factory wired to demeter-di's interpreter. */
export interface DslFrameworkFactory {
  (callbackFunction: (error: any, program: any) => any): any
}

/** One shared chain. Use it for a single container; prefer the factory below. */
export const containerFactory: ContainerFactory

/** Returns a fresh chain per call — the safe entry point. */
export const containerFactoryFactory: ContainerFactoryFactory

export const DslFrameworkFactory: DslFrameworkFactory

declare const demeterDi: {
  containerFactory: ContainerFactory
  containerFactoryFactory: ContainerFactoryFactory
  DslFrameworkFactory: DslFrameworkFactory
}

export default demeterDi

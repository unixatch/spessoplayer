import type { allOptions } from "./utils/utils.mts"
import type { effectsObjectParams, effectsListType } from "./mainFunctions.mts"

import type { ChildProcessWithoutNullStreams } from "node:child_process"
import type { ResourceLimits } from "node:worker_threads"

declare module "../main.mts" {
  /** A partial {@link ResourceLimits} */
  type partOfResorceLimits = Pick<
    ResourceLimits,
    "maxYoungGenerationSizeMb" | "maxOldGenerationSizeMb"
  >
  /** Basically an IIFE that computes/returns {@link partOfResorceLimits} */
  interface resourceLimitsFuncType {
    new (): partOfResorceLimits
    (): partOfResorceLimits
  }
}

export interface finalFileOutputsIntfc {
  index: number, files: string[], finished?: boolean
}
export type promiseResolve = (value: unknown) => void
export type promiseReject  = (reason?: any)   => void;

export type listOfOptionsType = Pick<
  allOptions,
  | "files"        | "dryRun"     | "sampleRate"
  | "confirmation" | "noTable"    | "format"
  | "songIndex"    | "toStdout"   | "fileOutputs"
  | "effects"      | "showUsage"  | "progressDelay"
  | "noProgress"   | "maxThreads"
>

export interface effectParameterObjectIntfc {
  readonly program: "sox",
  readonly promisesOfPrograms: Promise<void>[],
  sendEOF: boolean,
  readonly stdout: (
    | NodeJS.WriteStream
    | ChildProcessWithoutNullStreams["stdin"]
    | undefined
  ),
  stdoutHeader: Uint8Array | undefined,
  rawMode: NonNullable<effectsObjectParams["rawMode"]>,
  effects: effectsListType
}


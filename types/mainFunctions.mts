/**
 * @module typeDefinitions
 */

import type { ServerResponse } from "node:http"
import type { ChildProcess, ChildProcessWithoutNullStreams } from "node:child_process"
import type { getWavHeader, getData } from "../wavFunctions.mts"
import type {
  FO_CONSTANTS,
  loadingAnimationProcType, loadingAnimationCleanupFuncType
} from "./cli.mts"
import type {
  formats, perSongOptions, dryRunType,
  nonSpecificProperties, fileModeOptionsKeys, serverModeOptionsKeys
} from "./utils/utils.mts"
import type {
  BasicMIDI, SpessaSynthSequencer, SpessaSynthProcessor
} from "spessasynth_core"
import type { Writable, Readable } from "node:stream"
import type fs from "node:fs"

/**
  Additional types for {@link Progress} class,
  for descriptions see the implementation
*/
declare module "../mainFunctions.mts" {
  type $_OptionsClassValue = typeof import("../utils/utils.mts").Options
  type $_hourLessYes = 3 | 14
  type $_hourLessNo  = 0 | 11
  type $_removeAmount = $_hourLessYes | $_hourLessNo | undefined

  type $_hourN      = 3600 | 3600000
  type $_toSecondsN =    1 | 1000

  type $_renderedAmount = Float32Array<progressBuffersIntfc["renderedAmount"]>
  type $_amountToRender = Float32Array<progressBuffersIntfc["amountToRender"]>
  type $_percentageDone = Float32Array<progressBuffersIntfc["percentageDone"]>
}

/** modules imported dynamically with `await import()` */
export namespace cachedModules {
  export type Stream = Pick<
    Awaited<typeof import("node:stream")>,
    "promises" | "Readable"
  >
  export type ChildProcess = Pick<
    Awaited<typeof import("node:child_process")>, "spawn"
  >
  export type audioBuffer = Pick<
    Awaited<typeof import("../wavFunctions.mts")>,
    "getData" | "getWavHeader"
  >
  export type SpessaSynth = Pick<
    Awaited<typeof import("spessasynth_core")>,
    | "BasicMIDI" | "SoundBankLoader"
    | "SpessaSynthProcessor" | "SpessaSynthSequencer"
    | "SpessaLog" | "MIDI_DRUM_CHANNEL"
  >
}

/*
  ——— PARAMETERS OBJECTS ———
*/
/** list of promises used by sox/ffmpeg's child processes */
export type promisesOfProgramsType = Promise<void | number>[]
/**
  In file mode it can be a boolean because it can be PCM audio
  so it should use rawReadStream instead
  (isf32le || readStream)
*/
export type readStreamType<T = "normal"> = (
  T extends "fileMode"
    ? InstanceType<typeof Readable> | undefined
    : InstanceType<typeof Readable>
);
/** General properties for formatManager */
type formatObjectBase = {
  format?: formats | true,
  dryRun?: dryRunType,     effects?: effectsListType,
  stdoutHeader?: ReturnType<typeof getWavHeader>,
  promisesOfPrograms: promisesOfProgramsType
}
export interface formatObjectStdout extends formatObjectBase {
  /** core stream that interacts with spessasynth */
  readStream: readStreamType
}
/** Server only properties for formatManager */
export type formatObjectServer = formatObjectBase & Partial<{
  res: ServerResponse
}>
/** File mode only properties for formatManager */
export type formatObjectFileMode = formatObjectBase & {
  fileOutputs: perSongOptions["fileOutputs"],
  createNewFileNameAnyway: toFileObject["createNewFileNameAnyway"],
  /** Same as readStream but for PCM-style audio output */
  rawReadStream: readStreamType<"fileMode">,
  FO_CONSTANTS: toFileObject["FO_CONSTANTS"] | undefined,
  outFile: string | number[]
}
/**
  General & player mode | file mode
  for formatManager's object parameter
*/
export type formatObjectParameters =
  formatObjectServer & Partial<formatObjectFileMode> & {
    readStream: readStreamType | undefined
  }

/** getSampleCount's object parameter */
export type sampleCountObjectParameters = Pick<
  perSongOptions,
  | "sampleRate" | "hardStop"
  | "loopAmount" | "loopStart"     | "loopEnd"
  | "loopFade"   | "loopFadeStart" | "loopFadeDuration"
> & {
  loopStart?: number, loopEnd?: number,
  midi: BasicMIDI
}

export type addEventFunc<T extends NodeJS.Signals | "exit" = NodeJS.Signals> =
  | ((...args: process.ProcessEventMap[T]) => void | never)
  | (() => void | never)

/** Most of initSpessaSynth object properties that can be passed */
export type initObjectBaseParam = Pick<
  perSongOptions,
  "midiFile" | "soundfontFile" | "indexOfGroup"
  | Exclude<nonSpecificProperties, "loopFadeInterpolation">
> & {
  /** song's index */
  index: toStdoutOptionsObject["index"] | toFileObject["index"],
  /** if the BasicMIDI class is required to be returned */
  basicMIDIRequired?: boolean,
  /** return the sample count and do nothing */
  onlySampleCount?: boolean,
  spessasynthLogging: spessasynthLoggingIntfc
}
/** toFile specific properties */
export interface initObjFileModeParam extends initObjectBaseParam {
  /** return the duration and do nothing */
  onlyDuration?: boolean, isToFile: boolean
}
/** Optional properties | toFile specific ones for initSpessaSynth function */
export type initObjectParameters =
  initObjectBaseParam & Partial<initObjFileModeParam>

/** All SoX's available effects */
export type SoxEffectNames = (
  | "allpass"  | "band"     | "bandpass"  | "bandreject"
  | "bass"     | "bend"     | "biquad"    | "chorus"
  | "channels" | "compand"  | "contrast"  | "dcshift"
  | "deemph"   | "delay"    | "input"     | "fade"
  | "earwax"   | "echo"     | "echos"     | "equalizer"
  | "fir"      | "firfit"   | "flanger"   | "gain"
  | "highpass" | "hilbert"  | "ladspa"    | "loudness"
  | "lowpass"  | "mcompand" | "noiseprof" | "noisered"
  | "norm"     | "oops"     | "output"    | "overdrive"
  | "pad"      | "phaser"   | "pitch"     | "rate"
  | "remix"    | "repeat"   | "reverb"    | "reverse"
  | "riaa"     | "silence"  | "sinc"      | "spectrogram"
  | "speed"    | "splice"   | "stat"      | "stats"
  | "stretch"  | "swap"     | "synth"     | "tempo"
  | "treble"   | "tremolo"  | "trim"      | "upsample"
  | "vad"      | "vol"
)
/**
  List of structured effects (name + optional values)
  NOTE: SoX expects multiple arguments as values
*/
export type effectsListType = Array<{effect: SoxEffectNames, values?: string[]}>

/** {@link effectsListType} but with 1 level below of nesting */
export type flattenEffectsList =
  effectsListType[0]["effect"][]
  & NonNullable<effectsListType[0]["values"]>

/**
  Similar to {@link whereToConnectType} but
  this is used for addErrorEventToDest function inside formatManager
*/
export type formatDestType =
  | readStreamType | ReturnType<typeof fs.createWriteStream>
  | typeof process.stdout
  | ChildProcessWithoutNullStreams["stdin"]

/** applyExternalEffects's obj parameters */
export interface effectsObjectParams<T = unknown> {
  /** the process to spawn, sox usually */
  program: "sox",
  /** file header */
  stdoutHeader?: ReturnType<typeof getWavHeader>,
  readStream?: readStreamType<T>,
  /** adds the error event handler to sox's stdin */
  addErrorEventToDest?: (
    | ((dest: Writable) => typeof dest)
    | (
      (dest: formatDestType, altThis?: ChildProcessWithoutNullStreams)
        => formatDestType | typeof altThis
    )
  ),
  promisesOfPrograms: promisesOfProgramsType,
  stdout?: (
    | NodeJS.WriteStream
    | ChildProcessWithoutNullStreams["stdin"]
    | "pipe" | "ignore"
  ),
  destination?: "-" | string,
  effects: effectsListType | flattenEffectsList,
  sampleRate?: 48000 | number,
  /** type of raw (pcm) to use */
  rawMode?: "s16" | "f32" | false,
  /** if it should send EOF after pipe finishes */
  sendEOF?: T extends "stdout" ? boolean : undefined
}

/*
  ——— OPTIONS OBJECTS ———
*/
// keyof prioritise index signatures instead of real keys and
// 'as' makes it possible to get the actual/real keys from K
// (called key remapping)
type BetterOmit<T, P extends keyof T> = {
  [K in keyof T as Exclude<K, P>]: T[K]
}
/** options' properties for toStdoutOptionsObject */
export type basetoStdoutOptionsObject = BetterOmit<
  perSongOptions, fileModeOptionsKeys | serverModeOptionsKeys
>
/** toStdout's object argument */
export interface toStdoutOptionsObject {
  index: number, res?: ServerResponse,
  options: basetoStdoutOptionsObject,
  spessasynthLogging: spessasynthLoggingIntfc
}
/** object used for spessasynth's logging system */
export interface spessasynthLoggingIntfc {
  info?: boolean, warning?: boolean
}
/**
   object passed around from:
   main.mts → fileWriter_worker.mts → toFile function
*/
export interface progressBuffersIntfc<
  T extends SharedArrayBuffer = SharedArrayBuffer
> {
  amountToRender: T, renderedAmount: T, percentageDone: T
}

export interface addEventParamIntfc {
  eventType: NodeJS.Signals | toFileSignalNames | "stdoutExit",
  func?: addEventFunc
}
export type toFileSignalNames =
  | "toFileSIGTSTP" | "toFileSIGTERM"
  | "toFileSIGQUIT" |  "toFileSIGINT"
/** options property for toFileObject */
export type toFileOptionsObject = (
  & basetoStdoutOptionsObject
  & Required<Pick<perSongOptions, "fileOutputs">> & {
     [
       key in Exclude<fileModeOptionsKeys, "fileOutputs">
     ]: perSongOptions[key]
  }
)
/** toFile's object argument */
export interface toFileObject {
   options: toFileOptionsObject,
   spessasynthLogging: spessasynthLoggingIntfc,
   createNewFileNameAnyway: boolean,
   index: number,
   progressBuffers: progressBuffersIntfc,
   FO_CONSTANTS: FO_CONSTANTS
}
/** General properties of createReadable's object parameter */
export type createReadableBaseObjParam = Pick<
  perSongOptions,
  "hardStop" | "loopFade" | "loopFadeDuration" | "loopFadeInterpolation"
> & {
   sampleCount: initSpessaSynthObj["sampleCount"],
   seq: initSpessaSynthObj["seq"], synth: initSpessaSynthObj["synth"],
   /** wavFunctions' getData */
   getData: typeof getData,
   isf32le?: boolean, startFading: getSampleCountObj["startFading"]
}
/** File mode version of createReadableBaseObjParam */
export interface createReadableFileModeObjParam extends createReadableBaseObjParam {
   index: toFileObject["index"],
   /** if it should skip updating the progress */
   doNotRepeat?: boolean,
   progressBuffers: toFileObject["progressBuffers"]
}
/** General | file mode of createReadable's object parameter */
export type createReadableObjectParameters =
  createReadableBaseObjParam & Partial<createReadableFileModeObjParam>

/** General properties for preparedDestination's 1st object argument */
type prepDestBaseObjParam = Pick<
  perSongOptions,
  "dryRun" | "sampleRate" | "effects" | "format"
> & {
  isPCM: boolean, midi?: basicMIDIRequiredTuple[1],
  loadingAnimation?: loadingAnimationProcType,
  loadingAnimationCleanupFunc?: loadingAnimationCleanupFuncType,
  getWavHeader: typeof getWavHeader | false,
  promisesOfPrograms: promisesOfProgramsType,
  isVerboseLevelSet?: boolean
}
/** Server version of prepDestBaseObjParam */
export interface prepDestServerObjParam extends prepDestBaseObjParam {
  res: ServerResponse, mpv: ChildProcess,
  /** if startPlayer's range header has been used */
  specificRange?: boolean, length: number
}
/** Stdout version of prepDestBaseObjParam */
export interface prepDestStdoutObjParam extends prepDestBaseObjParam {
  lengthOfFiles: number[], midiFile?: perSongOptions["midiFile"]
}
/**
  General & player mode | stdout mode
  for preparedDestination function's 1st object parameter
*/
export type prepareDestinationObjParam =
  prepDestBaseObjParam & Partial<
    prepDestStdoutObjParam & prepDestServerObjParam
  >

/*
  ——— RETURN VALUES ———
*/
/**
  Where the readable should be connected
  Could be:
    - process.stdout;
    - dry-run stream;
    - new & real file (?);
    - child_process's stdin;
*/
export type whereToConnectType = (
  | typeof process.stdout | ReturnType<typeof fs.createWriteStream>
  | ChildProcessWithoutNullStreams["stdin"]
)
/** All pipingFunction types */
export namespace pipingFunctions {
  /** @private */
  type _commonStdout = (
    whereToConnect: whereToConnectType,
    end: boolean, noPipe?: boolean
  ) => readStreamType | void;

  /** @private stdout arrow function types */
  export type _stdout = (() => readStreamType | void) | _commonStdout
  /** @private file mode version of {@link pipingFunctions._stdout} */
  export type _fileMode = (
    | (() => void) | _commonStdout
    | ((whereToConnect?: whereToConnectType, end?: boolean) => void)
  )
  /** @private Only server specific arrow function type */
  export type _serverMode = _commonStdout
  /** All internal arrow functions that can be used for addPipingFunction */
  export type _all = _stdout | _fileMode | _serverMode

  /** Stdout function used to connect readStream to {@link whereToConnectType} */
  export type stdout = (
    whereToConnect: whereToConnectType, end: boolean
  ) => typeof whereToConnect;
  /** File mode variant of {@see pipingFunctions.stdout} */
  export type fileMode = () => ReturnType<_fileMode>
  /** Server mode variant of {@see pipingFunctions.stdout} */
  export type serverMode = (
    | ((
      whereToConnect: ChildProcessWithoutNullStreams["stdin"],
      end: true
    ) => ReturnType<_stdout>)
    | ((
      whereToConnect: whereToConnectType,
      end: true, noPipe?: boolean
    ) => ReturnType<_stdout>)
  )

  /** All piping function types combined */
  export type all = stdout | fileMode | serverMode
}

/** ffmpegArgs's returned object */
export interface ffmpegArgsObj<T extends string[] = string[]> {
  flac: T, mp3: T, opus: T,
  [key: string]: T
}
/** tuple returned by initSpessaSynth when onlySampleCount | onlyDuration is passed */
export type basicMIDIRequiredTuple = [sampleCount: number, midi: BasicMIDI]
/** getSampleCount's returned object */
export interface getSampleCountObj {
  loopDetectedInMidi: boolean,
  durationInSeconds: number,
  sampleCount: number, startFading: number | undefined
}
/** initSpessaSynth's returned object */
export interface initSpessaSynthObj {
  seq: SpessaSynthSequencer, synth: SpessaSynthProcessor,
  midi: BasicMIDI,
  sampleCount:       getSampleCountObj["sampleCount"],
  durationInSeconds: getSampleCountObj["durationInSeconds"],
  startFading:       getSampleCountObj["startFading"]
}
/** A tuple for removing values from variables */
export type blackHoleTuple = [] & { [key: string]: void }
type cleanupPromiseType = Promise<
  (Awaited<Promise<blackHoleTuple>> | Awaited<promisesOfProgramsType[0]>)[]
>
/** General toStdout function's return type */
export type toStdoutArrayAll = [
  pipingFunction: (
    | pipingFunctions.stdout | pipingFunctions.serverMode
    | undefined
  ),
  cleanupPromiseType
];
/** General toStdout function's return type */
export type toStdoutArray = [
  pipingFunction: Exclude<toStdoutArrayAll[0], pipingFunctions.serverMode>,
  cleanupPromiseType
];
/** toStdout's return type for server mode */
export type toServerArray = [
  pipingFunction: pipingFunctions.serverMode | undefined,
  toStdoutArray[1]
]
/** toFile's return type */
export type toFileArray = [
  fileOutputs: Required<NonNullable<perSongOptions["fileOutputs"]>>,
  pipingFunction: (pipingFunctions.fileMode | undefined)[],
  cleanupPromiseType
];

type maybePrepDestTupleValues = Partial<[
  dryRunStream:   ReturnType<typeof fs.createWriteStream>,
  stdoutHeader:   Uint8Array,
  convertProcess: ChildProcessWithoutNullStreams
]>
export namespace prepareDestinationReturnValue {
  export type stdout = [
    ...maybePrepDestTupleValues,
    destination: whereToConnectType
  ]
  export type server =
    | ChildProcess | ServerResponse
    | [res: ServerResponse, stdoutHeader?: Uint8Array]

  export type all = stdout | server
}


import type { effectsListType } from "../mainFunctions.mts"
import type { Options } from "../../utils/utils.mts"

/** If T is perSongOptions, make V a list or not */
type pSO<T = string, V = unknown> = (
  T extends "perSongOptions"
    ? V : V[]
)
export type ExtractSetType<T extends Set<string> | Set<string>[]> = (
  T extends Set<infer Type> | Set<infer Type>[]
    ? Type : never
)
export type gettingAsyncSetTimeout = typeof setTimeout & {
  [key in symbol]: typeof setTimeout.__promisify__
}

/** General properties available for all modes inside {@link perSongOptions} */
export type nonSpecificProperties =
  | "loopAmount" | "loopStart"       | "loopEnd"
  | "volume"     | "channelVolume"   | "drumsVolume" | "reverbVolume"
  | "effects"    | "externalEffects" | "sampleRate"  | "loopFade"
  | "loopFadeStart" | "loopFadeDuration" | "loopFadeInterpolation"
  | "hardStop"

/** {@link perSongOptions} exclusive properties for file mode */
export type fileModeOptionsKeys =
  | "fileOutputs" | "noProgress" | "progressDelay" | "showUsage"

/** {@link perSongOptions} exclusive properties for server mode */
export type serverModeOptionsKeys = "daemon"

/** Available file formats */
export type formats =
  | ("pcm" | "s16le")     | "f32le"
  | ("wav" | "wave" | "") | "flac"  | "mp3" | "opus"

/** Creates an object that contains all keys set to true */
type Booleans<T extends string> = {
  [K in T]: true
}
/**
 * Same as {@link Booleans} but also uses {@link pSO}
 * @template {string}  T          value to pass to pSO
 * @template {string}  TT         property names
 * @template {boolean} [KT=false] if it's a union or not
 */
type Numbers<T extends string, TT extends string, KT extends boolean = false> = {
  [K in TT]: (
    KT extends true
      ? pSO<T, number | string> : pSO<T, number>
  )
}
/**
 * @internal _options public property inside the class Options
 * @template {"perSongOptions" | "allOptions"} T perSongOptions or allOptions version
 */
export type _optionsObject<
  T extends "perSongOptions" | "allOptions" = "allOptions"
> = Partial<
  Booleans<
    | "loopFade"
    | "confirmation" | "showUsage"
    | "noTable"      | "toStdout"
    | "noProgress"   | "daemon"
  >
  & Numbers<T,
    | "volume"     | "reverbVolume"  | "drumsVolume"
    | "loopAmount" | "loopFadeStart" | "loopFadeDuration"
  >
  & Numbers<T, "loopStart" | "loopEnd" | "loopFadeInterpolation", true>
  & {
    /**
      Just like a normal loop but at the end
      it does 1 more then immediately fades away
    */
    loopFade: true,   verboseLevel:  number,
    format:  formats, fileOutputs:   string[], progressDelay: number,
    effects:  pSO<T, effectsListType>, maxThreads:  number,
    /** number in case of stdout, number[] for all other modes */
    sampleRate: number | number[],
    /** A list of volumes per channel */
    channelVolume: pSO<T, number[]>,
    /** if it should not smooth out the end */
    hardStop: pSO<T, boolean>,
    /** if it uses an external program or a builtin */
    externalEffects: pSO<T, boolean>
  }
>;
/** @internal only used inside Options classes and functions inside utils/ */
export type _dynamicOptionsObject = _optionsObject & { [key: string]: any }

export type dryRunType = "\\\\.\\nul" | "/dev/null"
// Just the keys, no index signatures
export type allOptionalOptionsKeys = keyof {
  [K in keyof allOptions as string extends K ? never : K]: allOptions[K]
} | "stdoutEffects" | "stdoutReverbVolume"

/**
  Private properties of {@link Options} class
  @internal
  @private
*/
interface privateProperties {
  logFilePath?: string, dryRun?: dryRunType,
  files: Set<string>[]
}
/** {@link Options.all} return type */
export interface allOptions extends Readonly<_optionsObject>, Readonly<privateProperties> {
  songIndex?: number
}
/** {@link Options.getOptionsOfSong} return type */
export
interface perSongOptions
extends _optionsObject<"perSongOptions">, Readonly<privateProperties> {
  midiFile:     string, soundfontFile: string | SharedArrayBuffer,
  /** index of the Set/group the song is in */
  indexOfGroup: number, sampleRate?: number
}

/** groups checker's object inside method Options.files */
export interface groupsChecked {
  length: number, [key: number]: boolean | null
}
export interface UnwantedNonZeroErrorExtras {
  exitCode: number,
  stdout?: string[], stderr?: string[]
}

/** Undo readonly modifier */
export type Writeable<T> = { -readonly [P in keyof T]: T[P] };

/** The representation of a normal arrow function with a rest argument */
type restFunction = (...args: any) => any

/** Remove the first argument of a function (usually used for bound functions) */
export type boundFunctionLessFirstArg<T extends restFunction> = (
  T extends (ignored: infer _, ...args: infer P) => any
    ? (...args: P) => ReturnType<T> : never
);
/** Add `this` context type to a function */
export type AddThis<T extends restFunction, U extends object> = (
  (this: U, ...args: Parameters<T>) => ReturnType<T>
);


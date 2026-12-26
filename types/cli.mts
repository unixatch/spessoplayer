import type { ChildProcess } from "node:child_process"
import type { Options } from "../utils/utils.mts"
import type { MainOptions } from "../utils/classes.mts"
import type { AddThis, boundFunctionLessFirstArg } from "./utils/utils.mts"
import type {
  setLoopFadeInterpolation, setLoopParameterTimeValue,
  setLoopParameterValue, actUpOnPassedArgs
} from "../cli.mts"

declare module "../cli.mts" {
  /**
    An object containg methods that use a Set of strings
    to check if a known parameter exists, @see process.argv
  */
  type $_setFunctions = {
    [_K in (
      | "stdout" | "help"
      | "loop"   | "version" | "uninstall"
    )]: (set: Set<string>) => boolean
  }

  /** {@link MainOptions.addIndexedNumberValue} without `name` parameter */
  type $_optionsFuncType = boundFunctionLessFirstArg<
    typeof MainOptions.addIndexedNumberValue
  >

  /** Func parameter type of setLoopParameter inside {@link actUpOnPassedArgs} */
  type $_setLoopParameterFunc =
    | typeof setLoopParameterValue
    | typeof setLoopParameterTimeValue
    | typeof setLoopFadeInterpolation

  /** Narrower {@link $_setLoopParameterFunc} */
  type $_setLoopParameterOptionsFunc =
    | typeof setLoopParameterValue | typeof setLoopParameterTimeValue

  /** setVolumeParameter's func paramater type */
  type $_setVolumeFuncType = AddThis<
    | typeof Options.reverbVolume
    | boundFunctionLessFirstArg<
      | typeof Options.addIndexedNumberValue
      | typeof Options.addIndexedArrayValue
    >,
    typeof Options
  >
}

export type doneFileList = { [key: string]: symbol }
/** The main object used for detecting same basename groups */
export type extLessFiles = { [key: string]: number }
export type loadingAnimationCleanupFuncType = (() => void) | undefined;
export type loadingAnimationProcType = ChildProcess | Deno.ChildProcess | undefined

export interface timeStampMatch extends RegExpMatchArray {
  groups: { optional?: string }
}

export interface setFileObjectParameters {
  /** index of the current function inside setFilePromises */
  indexOfSetFile: number,
  /** extensionless filenames object */
  extLessFiles: { [key: string]: number },
  /** last parameter that has been used last time */
  lastParam?: string,
  lastIndex?: string,
  lastAutomaticFile: string,
  /** if the group separator has been used */
  groupSeparator?: boolean,
  /** file path taken from process.argv */
  arg: string
}
export type setFileReturnType = Promise<void> | void

export interface getArgInfosValue {
  number: number,
  lastIndexNumber: number,
  lastIndexString: string
}
export interface manageVerboseOptionsIntfc<T> {
  DEBUG_LEVEL_SPESSO?: T, DEBUG_FILE_SPESSO?: T,
  debugLevelSpessoMsg: T, debugFileSpessoMsg: T
}

/** fileOutputs enum */
export type FO_CONSTANTS = {
  WAV_INDEX:  0, RAW_INDEX: 1,
  FLAC_INDEX: 2, MP3_INDEX: 3, OPUS_INDEX: 4,
  [key: string]: number
}


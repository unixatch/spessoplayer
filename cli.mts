/*
  Copyright (C) 2026  unixatch

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with spessoplayer.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * @module cli
 */

import {
  WARNING_LVL, INFO_LVL,
  debugMaxLevel,
  formatStrings,
  fromInstant,
  log, Options, sep
} from "./utils/utils.mts"
import type * as $_ from "./types/cli.mts"
import type { SpawnSyncReturns } from "node:child_process"

function endsWithSupportedExtension(arg: string): boolean {
  return (
       arg.endsWith(".opus")  || arg.endsWith(".mp3" )
    || arg.endsWith(".wav" )  || arg.endsWith(".wave")
    || arg.endsWith(".flac")
    || arg.endsWith(".pcm" )
    || arg.endsWith(".s16le") || arg.endsWith(".f32le")
  );
}
//                                 [HH:]MM:SS.sss
const ISOTimestamp = /(?<optional>(?:\d{2}:)*)*\d{2}:\d{2}(\.\d)*/;
const argFinders: $_setFunctions = {
  stdout: set => set.has("-"),
  help(set) {
    return (
      set.has("--help")
      || set.has("/help")
      || set.has("-h") || set.has("/h")
      || set.has("/?")
    );
  },
  loop(set) {
    return (
      set.has("--loop")
      || set.has("/loop")
      || set.has("-l") || set.has("/l")
    );
  },
  version(set) {
    return (
      set.has("--version") || set.has("/version")
      || set.has("-V") || set.has("/V")
    );
  },
  uninstall(set) {
    return (
      set.has("--uninstall") || set.has("/uninstall")
      || set.has("-u") || set.has("/u")
    );
  }
};

/** Retrieves the first 20 bytes of a file */
async function get20BytesFromFile(path: string): Promise<string | never> {
  const {
    promise: readPromise,
    resolve, reject
  } = Promise.withResolvers();

  fs.createReadStream(path, { start: 0, end: 20 })
    .on("data", resolve)
    .once("error", ({code, message, errno}: NodeJS.ErrnoException) => {
      let messageToPrint;
      switch (code) {
        case "EACCES":
          messageToPrint = `Can't open '${dimRed+path+red}' because permissions aren't enough`;
          break;
        case "EISDIR":
          messageToPrint = `Can't directly read directory '${dimRed+path+red}'`;
          break;
        case "ENOENT":
          messageToPrint = `Can't open '${dimRed+path+red}' because it doesn't exist`;
          break;
        case "EPERM":
          messageToPrint = `Can't read '${dimRed+path+red}' because it requires elevated permissions to do so`;
          break;

        default:
          messageToPrint = `Quitting because ${underline+message}`;
      }
      console.error(formatStrings.errorText, messageToPrint)
      reject(process.exit(errno))
    })
  return (await (readPromise as Promise<Buffer>))?.toString();
}
/**
 * Manages/handles verbose options
 * @return {Promise<Boolean|undefined>} true if verboseLevel is set, false otherwise or void if it has found an env variable
 */
async function manageVerboseOptions({
  DEBUG_LEVEL_SPESSO,  DEBUG_FILE_SPESSO,
  debugLevelSpessoMsg, debugFileSpessoMsg
}: $_.manageVerboseOptionsIntfc<string>): Promise<[boolean, string[]]> {
  const newArguments = newArgs;
  let isVerboseLevelSet: string | undefined,
      newArgumentsLength = newArguments.length;

  // +++ verboseLevel section +++
  if (!DEBUG_LEVEL_SPESSO) verboseLevelBlock: {
    let indexOfVerboseLevel = newArguments.indexOf("-v");
    // -1 + 1 = 0, false so keep chaining
    // if not -1 then it stops chaining
    indexOfVerboseLevel+1
    || (indexOfVerboseLevel = newArguments.indexOf("--verbose"))+1
    || (indexOfVerboseLevel = newArguments.indexOf("/v"))+1
    || (indexOfVerboseLevel = newArguments.indexOf("/verbose"))+1

    if (indexOfVerboseLevel === -1) break verboseLevelBlock;

    isVerboseLevelSet = newArguments[indexOfVerboseLevel];
    const indexOfNextArg = indexOfVerboseLevel+1;
    const argumentOfParameter = Number(
      newArguments[indexOfNextArg]
    );
    const notANumber = Number.isNaN(argumentOfParameter);
    await setVerboseLevel(
      !notANumber
        ? (delete newArguments[indexOfNextArg], argumentOfParameter)
        : undefined
    )
    newArguments.splice(indexOfVerboseLevel, notANumber ? 1 : 2)
  } else log(INFO_LVL, debugLevelSpessoMsg)

  // +++ logFile section +++
  if (DEBUG_FILE_SPESSO) return (
    log(INFO_LVL, debugFileSpessoMsg),
    [Boolean(isVerboseLevelSet), newArguments]
  );
  newArgumentsLength = newArguments.length;
  let indexOfEqualSign;
  for (let index = 0; index < newArgumentsLength; ++index) {
    const {
      [index]: argvString,
      [index]: { 0: firstChar } = ""
    } = newArguments;
    if (!argvString) continue;

    if (firstChar !== "-" && firstChar !== "/") continue;
    if (
      !(argvString.startsWith("--log-file") && (indexOfEqualSign = 10)) &&
      !(argvString.startsWith("/log-file" ) && (indexOfEqualSign = 9 )) &&
      !(argvString.startsWith("-lf") && (indexOfEqualSign = 3)) &&
      !(argvString.startsWith("/lf") && (indexOfEqualSign = 3))
    ) continue;

    if (!isVerboseLevelSet) await setVerboseLevel(String(INFO_LVL))
    setLogFilePath(
      argvString[indexOfEqualSign] !== undefined
        ? argvString.slice(indexOfEqualSign + 1)
        : undefined
    )
    newArguments.splice(index, 1)
    break;
  }
  return [
    Options.getValue("verboseLevel") !== undefined,
    newArguments
  ];
}
const setFilePromises: ReturnType<typeof setFile>[] = [];
export const FO_CONSTANTS: $_.FO_CONSTANTS = {
  WAV_INDEX:  0, RAW_INDEX: 1,
  FLAC_INDEX: 2, MP3_INDEX: 3, OPUS_INDEX: 4
};
const newArgs = process.argv.slice(2);
/**
 * Sets necessary variables in Options class for main.mts
 * @param {Boolean}  [isVerboseLevelSet] - if logging is enabled or not
 * @return {Promise<Array<ChildProcess | undefined, () => void | undefined>>} process that renders the loading animation
 * @throws {ReferenceError} - if the next argument doesn't exist
 */
const actUpOnPassedArgs = async (
  args?: typeof process.argv, isVerboseLevelSet?: boolean
): Promise<[$_.loadingAnimationProcType, $_.loadingAnimationCleanupFuncType]> | never => {
  let lastParam: string | undefined,
      lastIndex: string | undefined;
  const newArguments = args?.slice(2) ?? newArgs,
        newArgumentsSet: Set<string> = new Set(newArguments);

  if (newArguments.length === 0 || argFinders.help(newArgumentsSet)) {
    await help()
    process.exit()
  }
  if (argFinders.version(newArgumentsSet)) {
    await version()
    process.exit()
  }
  if (argFinders.uninstall(newArgumentsSet)) {
    await uninstall()
    process.exit()
  }
  let loadingAnimation:            $_.loadingAnimationProcType,
      loadingAnimationCleanupFunc: $_.loadingAnimationCleanupFuncType;
  if (!isVerboseLevelSet) loadingAnimationBlock: {
    const isWindows  = process.platform === "win32",
          executable = !isWindows ? "sh" : "cmd.exe";
    const script = (
      !isWindows
        ? [import.meta.dirname       + "/loadingAnimation.sh" ]
        : ["/k", import.meta.dirname + "/loadingAnimation.cmd"]
    );
    loadingAnimationCleanupFunc = () => {
      // Deno.spawn throws an error when trying to close
      // an already closed process so let's ignore it
      try {
        loadingAnimation?.kill()
      } catch (error) {
        if (!(error instanceof TypeError)
            && (error as Error).message !== "Child process has already terminated") {
          console.error(error)
        }
      }
    };
    process.on("exit", loadingAnimationCleanupFunc)
    // Deno.spawn doesn't have windowsHide
    // so use node on windows
    if (typeof Deno !== "undefined" && !isWindows) {
      loadingAnimation = Deno.spawn(executable, {
        args: script,
        stdin: "null", stdout: "null"
      });
      break loadingAnimationBlock;
    }
    const { spawn } = await import("node:child_process");
    loadingAnimation = spawn(
      executable, script,
      {stdio: ["ignore", "ignore", "inherit"], windowsHide: true}
    );
  }

  /**
   * Checks if the argument has an index attached to it
   * and maybe updates lastIndex variable with its index
   * then gives back just the basic name of the parameter
   * @param {String} arg      argument to check
   * @return {(String|false)} parameter's name without initials and index
   *                          or false if it's not a valid parameter
   */
  const manageParam = (arg: string): string | false => {
    const noInitials = (
      arg[0] === "-" && arg.slice(arg[1] === "-" ? 2 : 1)
    ) || (
      arg[0] === "/" &&
      process.platform === "win32" && arg.slice(1)
    );
    if (!noInitials) return noInitials;

    const index = noInitials.lastIndexOf(":");
    return (
      index > 0
        ? noInitials.slice(
            //                        excludes : ↓
          0, (lastIndex = noInitials.slice(index+1), index)
        )
        : noInitials
    );
  };
  const clearLastVariables = () => {
    lastParam = undefined;
    lastIndex = undefined;
  };
  const stdoutFileModeConflictError = (): never => {
    console.error(
      formatStrings.errorText,
      "Can't use both stdout and file mode at the same time"
    )
    process.exit(1)
  };
  const setFileOutputs = (type: string, index: number, arg: string): void | never => {
    isStdout ??= argFinders.stdout(newArgumentsSet);
    if (isStdout) stdoutFileModeConflictError()
    if (Options.getValue("daemon")) {
      log(WARNING_LVL,
        `Ignoring ${arg} since daemon mode is enabled`
      )
      return;
    }
    Options.addIndexedStringValue("fileOutputs", index, arg)
    log(INFO_LVL, "Set file output to " + type)
  };
  /**
   * Handles loop parameters
   * that use time values or just numbers
   * @param {String}   name           name of the loop parameter
   * @param {String}   nextArg        argument that comes right after arg
   * @param {Function} func           function that has to be run for setting the value
   * @param {Boolean}  [nameRequired] if it's needed to pass the Options' method
   * @param {Function} [optionsFunc]  Options' method
   */
  const setLoopParameter = (
    name: string, nextArg: string, func: $_setLoopParameterFunc,
    nameRequired?: boolean,
    optionsFunc?: $_optionsFuncType
  ): ReturnType<typeof func> | void => {
    loopExists ??= argFinders.loop(newArgumentsSet);
    if (!loopExists) {
      log(WARNING_LVL, `Skipping ${name} because loop isn't set`)
      return;
    }
    return (
      nameRequired
        ? (func as $_setLoopParameterOptionsFunc).call(undefined,
          name, nextArg, lastIndex,
          optionsFunc as $_optionsFuncType
        )
        : (func as typeof setLoopFadeInterpolation)(nextArg, lastIndex)
    );
  };
  /**
   * Runs the logic that comes before setFile is run
   * @param {String} arg file to check and maybe run
   */
  const runSetFile = (arg: string): void => {
    if (doneFileList[arg] === doneSymbol
        && lastParam !== "input") return;
    doneFileList[arg] = doneSymbol;

    setFilePromises.push(
      setFile({
        indexOfSetFile: indexOfSetFile++,
        extLessFiles,
        lastParam, lastIndex,
        groupSeparator,
        lastAutomaticFile, arg
      })
    )
    if (!lastParam) lastAutomaticFile = arg;
    groupSeparator &&= undefined;
  };
  const doneFileList: $_.doneFileList = Object.create(null),
        doneSymbol = Symbol("ALREADY_DONE");

  const extLessFiles: $_.extLessFiles = Object.create(null);
  {
    // Loads extLessFiles with only basenames of the files.
    // Also code block just because of length variable
    const length = process.argv.length;
    for (let i = 2; i < length; ++i) {
      const element = process.argv[i];
      if (element[0] === "-" || element[0] === "/"
        || endsWithSupportedExtension(element)) continue;

      const startOfExt = element.lastIndexOf(".");
      if (startOfExt === -1 || startOfExt === 0) continue;

      const noExt = element.substring(0, startOfExt);
      extLessFiles[noExt] = extLessFiles[noExt] + 1 || 1;
    }
  }

  const newArgumentsLength = newArguments.length;
  let isStdout, loopExists, fileExists,
      indexOfSetFile = 0,
      lastAutomaticFile: string,
      groupSeparator: boolean | undefined;

  global.fs ??= await import("node:fs");
  const { existsSync } = fs;
  for (let i = 0; i < newArgumentsLength; ++i) {
    let {
        [i]: arg,
      [i+1]: nextArg
    } = newArguments;
    const isParam = manageParam(arg);
    if (isParam) { arg = isParam; lastParam = "param"; }

    switch (arg) {
      case "-": {
        if (Options.getValue("fileOutputs")) stdoutFileModeConflictError()
        Options.addBooleanValue("toStdout", true)
        log(INFO_LVL, "Set stdout mode")
        break;
      }
      case !lastParam && arg: {
        let supportedExtension = true;
        const extension = arg.substring(arg.lastIndexOf(".") + 1);
        switch (extension) {
          case "wav":  case "wave":
          case "flac": case "mp3": case "opus": {
            const index = (
              extension === "wave"
                ? "WAV_INDEX"
                : extension.toUpperCase() + "_INDEX"
            );
            setFileOutputs(
              extension, FO_CONSTANTS[index], arg
            )
            break;
          }
          case "pcm": case "s16le": case "f32le":
            setFileOutputs(
              extension, FO_CONSTANTS["RAW_INDEX"], arg
            )
            break;

          default: supportedExtension = false;
        }
        if (!supportedExtension
            && existsSync(arg) || (fileExists = false)) {
          runSetFile(arg)

          if (
            !nextArg ||
            nextArg    === "|" ||
            nextArg[0] === "-" || // Parameters
            nextArg[0] === "/" ||
            endsWithSupportedExtension(nextArg) // File output
          ) break;
          if (!existsSync(nextArg)) { i++; break; }

          runSetFile(nextArg); i++
        }
        break;
      }
      case "|": { groupSeparator = true; break; }
      case "ask": case "confirm":
      case "a":   case "c": {
        Options.addBooleanValue("confirmation", true)
        log(INFO_LVL, "Set confirmation flag")
        break;
      }
      case "table": case "tbl": {
        switch (nextArg) {
          default:
          case "true": case "1":
            Options.addBooleanValue("table", true)
            break;
          case "false": case "0":
            Options.addBooleanValue("table", false)
            break;
        }
        log(INFO_LVL, "Set table flag")
        break;
      }
      case "no-progress": case "np": {
        Options.addBooleanValue("noProgress", true)
        log(INFO_LVL, "Set no-progress flag")
        break;
      }
      case "daemon": case "D": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        if (!isStdout) {
          Options.addBooleanValue("daemon")
          log(INFO_LVL, "Set daemon mode")
          break;
        }
        log(WARNING_LVL,
          "Ignoring daemon flag since stdout mode is enabled"
        )
        break;
      }
      case "dry-run": case "test": case "null":
      case "dr":      case "t":    case "0": {
        Options.addStringValue("dryRun")
        log(INFO_LVL, "Set dry-run mode")
        break;
      }
      case "max-threads": case "threads":
      case "mt":          case "T": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        if (!isStdout) {
          setMaxThreads(nextArg)
        } else {
          log(WARNING_LVL,
            "Ignoring threads flag since stdout mode is enabled"
          )
        }
        i++
        break;
      }
      case "show-usage": case "U": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        if (!isStdout) {
          Options.addBooleanValue("showUsage", true)
          log(INFO_LVL, "Set show-usage flag")
          break;
        }
        log(WARNING_LVL,
          "Ignored show-usage flag since stdout mode is enabled"
        )
        break;
      }
      // Stdout format must be of only 1 kind
      // otherwise players like mpv won't read the output correctly
      case "format": case "f": {
        setFormat(nextArg); i++
        break;
      }
      case "progress-delay": case "d": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        if (!isStdout) {
          setProgressDelay(nextArg)
          i++; break;
        }
        log(WARNING_LVL,
          "Ignored progress-delay flag since stdout mode is enabled"
        )
        // In case the user passed a number
        if (!Number.isNaN(Number(nextArg))) i++
        break;
      }
      case "input": case "i": {
        if (
          !nextArg ||
          nextArg    === "|" ||
          nextArg[0] === "-" || // Parameters
          nextArg[0] === "/" ||
          endsWithSupportedExtension(nextArg) // File output
        ) {
          console.error(
            formatStrings.errorText,
            "Missing a necessary argument"
          )
          process.exit(1)
        }
        lastParam = "input";
        if (!existsSync(nextArg)) { i++; break; }

        runSetFile(nextArg); i++
        break;
      }
      case "song-index": case "skip-to": case "idx": {
        const integer = parseInt(nextArg);
        if (Number.isNaN(integer)) {
          console.error(
            formatStrings.failedCliParamWithArg,
            `[${arg}]:`, maybeTruncate(nextArg), "isn't a valid integer"
          )
          process.exit(1)
        }
        Options.addNumberValue("songIndex", integer)
        log(INFO_LVL, "Set song-index to " + nextArg)
        break;
      }
      case "volume": case "vol": {
        setVolumeParameter(
          "volume", nextArg, lastIndex,
          Options.addIndexedNumberValue
            .bind(Options, "volume")
        )
        i++; break;
      }
      case "drums-volume": case "dvol": {
        setVolumeParameter(
          "drums-volume", nextArg, lastIndex,
          Options.addIndexedNumberValue
            .bind(Options, "drumsVolume")
        )
        i++; break;
      }
      case "channel-volume": case "cvol": {
        setVolumeParameter(
          "channel-volume", nextArg, lastIndex,
          Options.addIndexedArrayValue
            .bind(Options, "channelVolume")
        )
        i++; break;
      }
      case "sample-rate": case "r": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        setSampleRate(nextArg, lastIndex, isStdout)
        i++
        break;
      }
      case "reverb-volume": case "rvb": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        const isExternal = Options.externalEffectProcesser(Number(lastIndex));
        if (isExternal === true) {
          // Can't choose both
          // because they'd overlap each other
          log(WARNING_LVL,
            "Ignored reverb-volume flag at index " +
             lastIndex + " since effects flag has been used"
          )
          i++; break;
        }
        setVolumeParameter(
          "reverb-volume", nextArg, lastIndex,
          Options.reverbVolume as $_setVolumeFuncType
        )
        i++; break;
      }
      case "effects": case "e": {
        isStdout ??= argFinders.stdout(newArgumentsSet);
        const isExternal = Options.externalEffectProcesser(Number(lastIndex));
        if (isExternal === false) {
          // Can't choose both
          // because they'd overlap each other
          log(WARNING_LVL,
            "Ignored effects flag at index " + lastIndex
            + " since a builtin effect option has been used " +
              "(e.g. reverb-volume)"
          )
          i++; break;
        }
        setEffects(nextArg, lastIndex)
        i++
        break;
      }
      case "no-smooth-end": case "hard-stop":
      case "nose":          case "hs": {
        const number = Number(lastIndex);
        isStdout ??= argFinders.stdout(newArgumentsSet);
        const isExternal = Options.externalEffectProcesser(number);
        if (isExternal === false) {
          // This is because it'd sound weird
          // if it cuts off the effect at the end
          log(WARNING_LVL,
            "Ignored no-smooth-end flag at index "
            + lastIndex +
            " since a builtin effect option has been used " +
              "(e.g. reverb-volume)"
          )
          break;
        }
        Options.addIndexedBooleanValue("hardStop", number)
        log(INFO_LVL,
          "Set no-smooth-end flag at index " + lastIndex
        )
        break;
      }
      case "loop": case "l": {
        setLoopParameterValue(
          "loop", nextArg, lastIndex,
          Options.addIndexedNumberValue
            .bind(Options, "loopAmount")
        )
        i++; break;
      }
      case "loop-start": case "ls": {
        setLoopParameter(
          "loop-start", nextArg,
          setLoopParameterTimeValue, true,
          Options.addIndexedNumberValue
            .bind(Options, "loopStart")
        )
        i++; break;
      }
      case "loop-end": case "le": {
        setLoopParameter(
          "loop-end", nextArg,
          setLoopParameterTimeValue, true,
          Options.addIndexedNumberValue
            .bind(Options, "loopEnd")
        )
        i++; break;
      }
      case "loop-fade": case "lF": {
        loopExists ??= argFinders.loop(newArgumentsSet);
        if (!loopExists) {
          log(WARNING_LVL,
            "Skipping loop-fade because loop isn't set"
          )
          break;
        }
        Options.addBooleanValue("loopFade", true)
        log(INFO_LVL, "Set loop-fade flag")
        break;
      }
      case "loop-fade-start": case "lFs": {
        setLoopParameter(
          "loop-fade-start", nextArg,
          setLoopParameterValue, true,
          Options.addIndexedNumberValue
            .bind(Options, "loopFadeStart")
        )
        i++; break;
      }
      case "loop-fade-duration": case "lFd": {
        setLoopParameter(
          "loop-fade-duration", nextArg,
          setLoopParameterValue, true,
          Options.addIndexedNumberValue
            .bind(Options, "loopFadeDuration")
        )
        i++; break;
      }
      case "loop-fade-interpolation": case "lFi": {
        setLoopParameter(
          "loop-fade-interpolation", nextArg,
          setLoopFadeInterpolation
        )
        i++; break;
      }
      // Skip verboseLevel, logFilePath
      // and spessasynthLogging flags
      case "verbose": case "v": {
        const nextArgument = Number(nextArg);
        // If it also has been provided a valid argument
        if (!Number.isNaN(nextArgument)) i++
        break;
      }
      case "log-file": case "lf":
      case (
        arg.startsWith("log-file") || arg.startsWith("lf")
      ) && arg: break;
      case "enable-spessasynth-logging":
      case "enable-spessasynth-warn-logging":
      case "enable-spessasynth-info-logging": break;

      default: {
        if (!isVerboseLevelSet) {
          loadingAnimation?.kill()
          process.stderr.write("\x1b[K")
        }
        const fileDetection = fileExists === false && arg[0] !== "-";
        let errorText = (
          fileDetection
            ? yellow+`'${underline+normalYellow + arg + normal+yellow}'`
            : red+`'${ underline+dimRed + arg + normal+red }'`
        );
        if (fileDetection) {
          errorText += ` doesn't exist${normal}`;
          console.error(errorText)
        } else {
          errorText += ` is an invalid parameter${normal}\n`
          await help({ errorText })
        }
        process.exit()
      }
    }
    if (lastParam || lastIndex) clearLastVariables()
  }
  /*
    Adds files to the list asynchronously/in parallel
    by chaining each function to the previous one
    so that they stay syncronized and up to date.

    This means there's no performance loss because of
    the async nature of them and it remains in
    a sequential order regardless of execution timings.

    (e.g. sort order is the same like in process.argv
     because each returned Promise waits before
     actually adding the file)
  */
  await Promise.all(await Promise.all(setFilePromises))
  if (!Options.areGroupsValid()) {
    if (!isVerboseLevelSet) {
      loadingAnimation?.kill()
      process.stderr.write("\x1b[K")
    }
    const infos = Options.getConfirmationTable();
    if (!infos) {
      console.error(formatStrings.errorText, "Some groups are invalid")
      process.exit(1)
    }
    const table = Options.getValue("table");
    // Buffer all the text
    process.stderr.cork()

    // Remove valid groups and keep broken ones
    for (let i = 0; i < infos.length; ++i) {
      if (Options.groupsChecked?.[i]) {
        if (table) delete infos[i]
        continue
      }
      if (table) continue

      // no console.table section
      const invalidGroup = infos[i];
      if (invalidGroup) console.error(
        `index ${normalYellow}%d${normal}:`, i, invalidGroup
      )
    }
    // Printing invalid groups
    if (table) {
      const customConsole = (
        typeof Deno !== "undefined"
          ? new (await import("node:console")).Console(process.stderr)
          : new console.Console(process.stderr)
      );
      customConsole.table(infos)
    }
    console.error(formatStrings.errorText, "Some groups are invalid");

    // Flush the buffered  text
    process.stderr.uncork()
    process.exit(1)
  }
  return [loadingAnimation, loadingAnimationCleanupFunc];
}

/**
 * Checks for the same basename as the path given inside process.argv
 * @param {String}                 path         full file path to compare with another one
 * @param {Object<String, Number>} extLessFiles list of duplicated files without extensions
 * @inner
 * @private
 * @memberof module:cli
 * @return {Boolean} - whether or not it has found a similar file inside process.argv
 */
const checkForIdenticalName = (
  path: string, extLessFiles: $_.extLessFiles
): boolean => {
  const startOfExt = path.lastIndexOf(".");
  return extLessFiles[
    startOfExt === -1 ? path : path.substring(0, startOfExt)
  ] > 1;
}
/**
 * Returns either a new Promise or attaches a .then Promise to an older one
 * @param {Number}   indexOfSetFile index of the current setFile instance
 * @param {Function} func           function to run within a Promise
 * @inner
 * @private
 * @memberof module:cli
 * @return {(Promise|undefined)} - a new Promise that'll fulfill when the given function returns
 */
const createSetFilePromise = (
  indexOfSetFile: number, func: () => void
): $_.setFileReturnType => {
  const lastSetFilePromise = setFilePromises[indexOfSetFile-1];
  return lastSetFilePromise?.then(func) ?? func();
}
/**
 * Generates a generic log message used inside setFile
 * @param {Boolean} type    file type
 * @param {String}  msgArg  filename
 * @param {Number}  [index] group index of the file
 * @inner
 * @private
 * @memberof module:cli
 * @return {String} generic log message
 */
const getSetFileMessage = (
  type: boolean, msgArg: string, index?: number
): string => {
  const typeOfFile = type ? "midi" : "soundfont";
  return `Set ${typeOfFile} file to "${msgArg}" at index ${index}`;
}
/** Sets a supported file inside a group in Options class */
const setFile = async ({
  indexOfSetFile, extLessFiles,
  lastParam, lastIndex,
  groupSeparator,
  lastAutomaticFile, arg
}: $_.setFileObjectParameters): Promise<$_.setFileReturnType> => {
  // Prevents any parameter getting here and
  // doing any undefined behaviour
  if (lastParam && lastParam !== "input") return;

  const fileMagicNumber = await get20BytesFromFile(arg);
  let typeOfFile: boolean;
  switch (true) {
    case fileMagicNumber.includes("MThd"):
      typeOfFile = true;
      break;
    case fileMagicNumber.includes("sfbk"):
    case fileMagicNumber.includes("DLS"):
      typeOfFile = false;
      break;

    default:
      // Incompatible file
      return;
  }

  const inputIndex = Number(lastIndex ?? 0);
  // Manual addition
  if (lastIndex || lastParam) {
    return createSetFilePromise(indexOfSetFile, async () => {
      let setOfFiles:        Set<string> | undefined,
          needsToBeReplaced: boolean     | undefined;
      const files = Options.all.files;

      // Replaces the last soundfont it can reach if it needs to
      if (!typeOfFile && files?.[inputIndex]) {
        setOfFiles = files[inputIndex];
        const fileMagicNumber = (
          setOfFiles instanceof Set
            ? await get20BytesFromFile(setOfFiles.getIndex(0))
            : ""
        );
        if (fileMagicNumber.length) needsToBeReplaced = (
          fileMagicNumber.includes("sfbk")
          || fileMagicNumber.includes("DLS")
        );
      }
      Options.files(inputIndex, arg, !typeOfFile, needsToBeReplaced)
      log(INFO_LVL,
        needsToBeReplaced
          ? `Replaced soundfont file from "${
              setOfFiles!.getIndex(0)
            }" to "${arg}" at index ${inputIndex}`
          : getSetFileMessage(typeOfFile, arg, inputIndex)
      )
    });
  }

  // --- Automatic addition of files section ---
  return createSetFilePromise(indexOfSetFile, () => {
    /*
      This is how the algorithm for the automatic grouping works
      Twin file/group = same basename files of different types (.mid|.sf2)
                      arg
                       ↓
          has an added/existing twin file?
            ↓                          ↓
           yes                         no
           ↓                            ↓
      add it to its group        check in the list
                                        ↓
                                    found it?
                                  ↓           ↓
                                 yes          no
                               ↓                 ↓
                    create a new group    check lastAutomaticFile
                      and add it to it              |
                                                    ↓
                                                it exists?
                                              ↓            ↓
                                             yes           no
                                            ↓               |
                            found it in added files?        |
                             ↓                   ↓          |=--|
                            yes                 no              |
                             ↓                   |              ↓
                   is it in a twin group?        |=–––→ check if it's a twin group
                     ↓                ↓                   ↓                     ↓
                    yes               no                it is                it's not
                     |                 |                  |                     ↓
                     |                 |                  |             add it to the last
            |-------=|=----------------|-----------------=|             available Set
            |                          |
            ↓                          |=---------=|
    exists a normal group?                         ↓
      |                |                group separator exists?
      ↓                ↓               ↓                       ↓
     yes              no -=|          yes                      no
      |                    |           |                       ↓
      |                    |           |                    add it to
      |                    |=---------=|=--------=|         the last group
   is arg a soundfont?                            |
    ↓            ↓                                |
   yes           no ------------=|                |
     ↓                           ↓                ↓
   Does the group            add to that      add a new group
   already have one? → no →  group            and add to it
       ↓                                             ↑
      yes ------------------------------------------=|

    */
    const startOfExt = arg.lastIndexOf(".");
    const foundIndex = Options.searchAddedFile(
      startOfExt === -1
        ? arg : arg.substring(0, startOfExt),
      typeOfFile
    );
    if (typeof foundIndex === "number") {
      Options.files(foundIndex, arg, !typeOfFile)
      log(INFO_LVL, getSetFileMessage(typeOfFile, arg, foundIndex))
      return;
    }
    if (checkForIdenticalName(arg, extLessFiles)) {
      const amountOfGroups = Options.amountOfGroups;
      Options.files(amountOfGroups, arg, !typeOfFile)
      log(INFO_LVL,
        getSetFileMessage(typeOfFile, arg, amountOfGroups)
      )
      return;
    }
    let autoGroupChecked,
        lastKnownGroupIndex = Options.lastKnownGroupIndex ?? 0;
    if (lastAutomaticFile) automaticFileCheck: {
      const startOfExt = lastAutomaticFile.lastIndexOf(".");
      let indexOfGroup = Options.searchAddedFile(
        startOfExt === -1
          ? lastAutomaticFile
          : lastAutomaticFile.substring(0, startOfExt)
      );
      if (typeof indexOfGroup !== "number") break automaticFileCheck;

      if (Options.isAutomaticBasenameGroup(
        extLessFiles, indexOfGroup
      )) {
        autoGroupChecked = null;
        lastKnownGroupIndex = (
          Options.lastRegularGroupIndex !== undefined
            ? Options.lastRegularGroupIndex
            : lastKnownGroupIndex + 1
        );
        break automaticFileCheck;
      }
      lastKnownGroupIndex = groupSeparator ? ++indexOfGroup : indexOfGroup;
    }
    if (
      autoGroupChecked === undefined &&
      Options.isAutomaticBasenameGroup(
        extLessFiles, lastKnownGroupIndex
      )
    ) {
      lastKnownGroupIndex = (
        Options.lastRegularGroupIndex !== undefined
          ? Options.lastRegularGroupIndex
          : lastKnownGroupIndex + 1
      );
    }
    Options.lastRegularGroupIndex = (
      !typeOfFile && Options.isLastRegularGroupOccupied()
        ? ++lastKnownGroupIndex : lastKnownGroupIndex
    );
    Options.files(lastKnownGroupIndex, arg, !typeOfFile)
    log(INFO_LVL,
      getSetFileMessage(typeOfFile, arg, lastKnownGroupIndex)
    )
  });
  // --- END of automatic addition of files section ---
}
/** Checks if the given number is an actual number */
const isRealNumber = (number: unknown, checkForInfinity?: boolean): boolean => {
  const isNumber = typeof number === "number" && !Number.isNaN(number);
  return (
    checkForInfinity
      ? isNumber && Math.abs(number) !== Infinity
      : isNumber
  );
};
/** Translates the given strings into useful values */
const getArgInfos = (arg: string, lastIndex?: string): $_.getArgInfosValue => ({
  number: Number(arg),
  lastIndexNumber: Number(lastIndex),
  lastIndexString: lastIndex ?? "0"
});
const maybeTruncate = (string?: string) => (
  string && string?.length > 20
    ? string.substring(0, 20) + "..."
    : string ?? "no argument"
);
// Error/invalid strings/messages
const invalidNumberString       = "isn't a valid number",
      invalidTimeFormat         = "isn't a valid number/ISO time format string/miditick",
      negativeNumberErrorString = "must be above or equal to 0",
      invalidVolumeString       = "isn't a valid number/dB/percentage";

/**
 * Sets a loop parameter value for:
 * - loop;
 * - loop-fade-start;
 * - loop-fade-duration;
 * @param {String}   name name of the parameter
 * @param {Function} func Options' dedicated parameter function
 */
const setLoopParameterValue = (
  name: string, arg: string,
  lastIndex: string | undefined,
  func: $_optionsFuncType
): void | never => {
  const argInfos = getArgInfos(arg, lastIndex);
  const { lastIndexNumber, lastIndexString } = argInfos;
  let number = argInfos.number;

  // loop-fade-start only
  if (name === "loop-fade-start" && Number.isNaN(number)) {
    func.call(Options, lastIndexNumber, 1)
    log(INFO_LVL, `Set ${name} to 1 at ${lastIndex} index`)
    return;
  }
  // Negative conversion
  if (number < 0) {
    log(WARNING_LVL,
      `Converted ${
        underline+number+endUnderline
      } to 0 because it was negative`
    )
    number = 0;
  }

  if (Math.abs(number) === Infinity) {
    console.error(
      formatStrings.failedCliParam,
      `[${name}|${lastIndexString}]: Can't use infinity, sorry`
    )
    process.exit(1)
  }
  if (isRealNumber(number)) {
    func.call(Options, lastIndexNumber, number)
    log(INFO_LVL, `Set ${name} to ${number} at ${lastIndex} index`)
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    `[${name}|${lastIndexString}]:`,
    maybeTruncate(arg), invalidNumberString
  )
  process.exit(1)
}
/**
 * Sets the Options.loopFadeInterpolation variable
 * @param {String} arg - the loop fade duration amount in seconds
 */
const setLoopFadeInterpolation = (arg: string, lastIndex?: string): void | never => {
  const argInfos = getArgInfos(arg, lastIndex);
  const { number, lastIndexNumber, lastIndexString } = argInfos;

  // Out of range error check
  if (number < 0 || number > 3) {
    console.error(
      formatStrings.failedCliParamWithArg,
      `[loop-fade-interpolation|${lastIndexString}]:`,
      maybeTruncate(arg),
      "is out of range of valid interpolation types"
    )
  }

  let type;
  switch (arg) {
    case "linear": case "1":
      type = "linear";
      break;
    case "sine":   case "2":
      type = "sine";
      break;
    case "quad":   case "3":
      type = "quad";
      break;

    default:
      console.error(
        formatStrings.failedCliParamWithArg,
        `[loop-fade-interpolation|${lastIndexString}]:`,
        maybeTruncate(arg), "is an invalid interpolation type"
      )
      process.exit(1)
  }
  Options.addIndexedStringValue(
    "loopFadeInterpolation", lastIndexNumber, type
  )
  log(INFO_LVL, `Set loop-fade-interpolation to ${arg} at ${lastIndex} index`)
}
/**
 * Sets a loop parameter that uses seconds or a time format
 * @param {String}   name name of the parameter
 * @param {Function} func Options' dedicated parameter function
 */
const setLoopParameterTimeValue = (
  name: string, arg: string,
  lastIndex: string | undefined,
  func: $_optionsFuncType
): void | never => {
  const {
    number, lastIndexNumber, lastIndexString
  } = getArgInfos(arg, lastIndex);

  // Normal number/seconds
  if (isRealNumber(number, true) && !(number < 0)) {
    func.call(Options, lastIndexNumber, number)
    log(INFO_LVL, `Set ${name} to ${number} at ${lastIndex} index`)
    return;
  }
  const timeStampMatch = arg.match(ISOTimestamp);
  if (timeStampMatch) {
    // ISO Time format checks
    const {
      groups: {optional: optionalTime}
    } = timeStampMatch as $_.timeStampMatch;
    if (optionalTime?.length! > 3) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[${name}|${lastIndexString}]:`,
        maybeTruncate(arg), "isn't a valid ISO time string"
      )
      process.exit(1)
    }
    if (!optionalTime) arg = "00:"+arg;

    // Format translation to seconds
    let argAsADate = fromInstant?.(`1970-01-01T${arg}Z`).epochMilliseconds;
    argAsADate ??= Date.parse(`1970T${arg}Z`);

    const seconds = argAsADate / 1000;
    func.call(Options, lastIndexNumber, seconds)
    log(INFO_LVL, `Set ${name} to ${seconds} at ${lastIndex} index`)
    return;
  }
  // Miditicks format
  let midiTicksPrefixLength;
  if (arg[0] === "@")                    midiTicksPrefixLength = 1;
  else if (arg.startsWith("mt="))        midiTicksPrefixLength = 3;
  else if (arg.startsWith("miditicks=")) midiTicksPrefixLength = 10;

  if (midiTicksPrefixLength) {
    // parseInt can fail with like 74$ or 74%
    // so Number is required to detect those cases
    const miditicks = Number(
      arg.substring(midiTicksPrefixLength) || undefined
    );
    if (Number.isNaN(miditicks)) {
      console.error(formatStrings.failedCliParamWithArg,
        formatStrings.failedCliParamWithArg,
        `[${name}|${lastIndexString}]:`,
        arg, "is not a valid miditick"
      )
      process.exit(1)
    }

    func.call(Options, lastIndexNumber,
      "@" + (miditicks >> 0) // Forces an integer
    )
    log(INFO_LVL, `Set ${name} to ${arg} at ${lastIndex} index`)
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    `[${name}|${lastIndexString}]:`,
    maybeTruncate(arg), invalidTimeFormat
  )
  process.exit(1)
}
/**
 * Sets the Options.sampleRate variable
 * @param {String}  arg      - the sample rate to set
 * @param {Boolean} isStdout - if it's stdout mode
 */
const setSampleRate = (
  arg: string, lastIndex: string | undefined, isStdout: boolean
): void | never => {
  const {
    number, lastIndexNumber, lastIndexString
  } = getArgInfos(arg, lastIndex);

  if (number < 0) {
    console.error(
      formatStrings.failedCliParam,
      `[sample-rate|${lastIndexString}]: ${negativeNumberErrorString}`
    )
    process.exit(1)
  }
  if (isRealNumber(number, true)) {
    if (isStdout) {
      Options.addNumberValue("sampleRate", number)
      log(INFO_LVL, `Set sample-rate for all to ${number} because output is stdout`)
      return;
    }
    Options.addIndexedNumberValue(
      "sampleRate", lastIndexNumber, number
    )
    log(INFO_LVL, `Set sample-rate to ${number} at ${lastIndex} index`)
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    `[sample-rate|${lastIndexString}]:`, maybeTruncate(arg),
    invalidNumberString
  )
  process.exit(1)
}
/**
 * Simply changes how the program should log
 * @param {(String | Number)} arg - the level of how much it should log
 */
const setVerboseLevel = async (arg?: string | number): Promise<void> => {
  const isFromUser = arg !== undefined;
  // Default
  arg ??= INFO_LVL;
  const number = Number(arg);
  global.fs ??= await import("node:fs");

  if (
    isRealNumber(number)
    && !(number < 0 && number > debugMaxLevel)
  ) {
    Options.addNumberValue("verboseLevel", number)
    log(INFO_LVL,
      isFromUser
        ? `Set verbose level to ${number}`
        : "Set default verbose level"
    )
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    "[verbose]:", maybeTruncate(String(arg)), invalidNumberString
  )
  process.exit(1)
}
/**
 * Sets the Options.format variable for use in stdout mode
 * @param {String} arg - the format to use (similar to ffmpeg's -f)
 */
const setFormat = (arg: string): void | never => {
  switch (arg) {
    case "wav": case "wave": {
      Options.addStringValue("format", "wave")
      log(INFO_LVL, "Set stdout format to 'wave'")
      return;
    }
    case "flac":
    case "opus":
    case "mp3": {
      Options.addStringValue("format", arg)
      log(INFO_LVL, `Set stdout format to '${arg}'`)
      return;
    }
    case "s16le": case "f32le":
    case "pcm": {
      const formatToUse = (arg === "f32le") ? "f32le" : "pcm";
      Options.addStringValue("format", formatToUse)
      log(INFO_LVL, `Set stdout format to "${formatToUse}"`)
      return;
    }
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    "[format]:", maybeTruncate(arg), "isn't a valid format"
  )
  process.exit(1)
}
/** All effects available to SoX */
let regexListOfEffects: RegExp;
/**
  Practically equivalent to .trim().replace(/ * (.)/g, " $1") but faster
  since there's no need for regex and it's a single invocation
*/
let normalizeTo1Space: (arg: string) => string;
/**
 * Applies effects from the user's string passed through --effects
 * @param {String} arg - the comma-separeted string to parse
 */
const setEffects = (arg: string, lastIndex?: string): void | never => {
  const _regexListOfEffects = regexListOfEffects ??= new RegExp(
    "allpass|band|bandpass|bandreject|bass|bend|biquad" +
    "|chorus|channels|compand|contrast|dcshift|deemph|delay" +
    "|dither|divide|downsample|earwax|echo|echos|equalizer" +
    "|fade|fir|firfit|flanger|gain|highpass|hilbert|input" +
    "|ladspa|loudness|lowpass|mcompand|noiseprof|noisered" +
    "|norm|oops|output|overdrive|pad|phaser|pitch|rate|remix" +
    "|repeat|reverb|reverse|riaa|silence|sinc|spectrogram" +
    "|speed|splice|stat|stats|stretch|swap|synth|tempo" +
    "|treble|tremolo|trim|upsample|vad|vol"
  );
  // Does it even have a valid effect name?
  if (!_regexListOfEffects.test(arg)) {
    console.error(
      formatStrings.failedCliParamWithArg,
      `[effects|${lastIndex ?? "0"}]:`, `"${maybeTruncate(arg)}"`,
      "doesn't contain a valid effect name"
    )
    process.exit(1)
  }
  const listMarkerExists = arg.includes(";");

  // Parsing of the string
  type effectsListType = import("./types/mainFunctions.mts").effectsListType
  normalizeTo1Space ??= string => {
    const length = string.length;
    let newString = "";

    for (let i = 0; i < length; ++i) {
      switch (string[i]) {
        case "\t": case "\n": // Whitespace characters
        case "\v": case "\f":
        case "\r": case  " ":
          continue;

        default:
          // Found normal character
          newString += string[i];

          // Whitespace character right beside it?
          //   → convert it to a space
          switch (string[i+1]) {
            case "\t": case "\n":
            case "\v": case "\f":
            case "\r": case  " ":
              newString += " ";
          }
      }
    }
    return newString;
  };
  const list: effectsListType = [],
        trimmedArg = normalizeTo1Space(arg),
        length = trimmedArg.length;

  // Parser
  let listIndex = 0;
  for (let i = 0; i < length; ++i) {
    const firstSpace = trimmedArg.indexOf(" ", i);

    let firstSemiColon: number | undefined,
        values: string,
        name = trimmedArg.substring(i, firstSpace);

    // Is the name valid?
    if (!_regexListOfEffects.test(name)) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[effects|${lastIndex ?? "0"}]:`, `"${maybeTruncate(arg)}"`,
        "is not a valid effects list"
      )
      process.exit(1)
    }

    // No semi-colons anywhere, not a list
    if (!listMarkerExists) {
      values = trimmedArg.substring(firstSpace + 1);
      i = length;
    } else {
      // It's a list
      firstSemiColon = trimmedArg.indexOf(";", firstSpace + i)
      // No more semi-colons found
      if (firstSemiColon === -1) {
        values = trimmedArg.substring(firstSpace + 1);
        i = length;
      } else {
        // Normal case
        values = trimmedArg.substring(firstSpace + 1, firstSemiColon);
        i = firstSemiColon + 1;
      }
    }

    // Contains an effect name as value
    if (_regexListOfEffects.test(values)) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[effects|${lastIndex ?? "0"}]: Cannot use`,
        `"${maybeTruncate(values.match(_regexListOfEffects)![0])}"`,
        `\b, an effect name, inside ${
          underline+bold + name + endUnderline+endBold
        }'s values`
      )
      process.exit(1)
    }
    list[listIndex++] = {
      effect: name as import("./types/mainFunctions.mts").SoxEffectNames,
      // NOTE: SoX expects multiple arguments as values
      values: values?.split(" ")
    };
  }

  Options.effects(Number(lastIndex), list)
  log(INFO_LVL,
    "Set list of SoX effects as", JSON.stringify(list, undefined, 2),
    `at index ${lastIndex}`
  )
}
/**
 * Sets a volume parameter
 * @param {String}   name name of the parameter
 * @param {Function} func Options' dedicated parameter function
 */
const setVolumeParameter = (
  name: string, arg: string,
  lastIndex: string | undefined, func: $_setVolumeFuncType
): void | never => {
  let chanVolArray: number[] | [] | undefined,
      chanVolIndex: number   | undefined;
  const isChannelVolume = name === "channel-volume";

  if (isChannelVolume) {
    chanVolArray = Options.getIndexedValue<"channelVolume">(
      "channelVolume", Number(lastIndex)
    ) ?? [];
    const sepIndex = arg.indexOf(",");
    chanVolIndex = Number(arg.substring(0, sepIndex) || undefined);
    if (chanVolIndex < 0 || Number.isNaN(chanVolIndex)) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[${name}|${lastIndex ?? "0"}]:`, arg,
        Number.isNaN(chanVolIndex)
          ? `\b, channel index isn't valid (undefined/not an integer)`
          : `\b, channel index ${chanVolIndex} must be above or equal to 0`
      )
      process.exit(1)
    }
    arg = arg.substring(sepIndex+1);
  }
  const {
    number, lastIndexNumber, lastIndexString
  } = getArgInfos(arg, lastIndex);

  if (arg.endsWith("dB")) {
    const dB = Number(arg.substring(0, arg.indexOf("dB")));

    // Failed to convert to a valid number
    if (Number.isNaN(dB)) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[${name}|${lastIndexString}]:`, maybeTruncate(arg),
        invalidVolumeString
      )
      process.exit(1)
    }
    let dBNumber: number | number[] = (
      10**(dB/(name === "reverb-volume" ? 20 : 10))
    );

    if (isChannelVolume) dBNumber = (
      chanVolArray![chanVolIndex!] = dBNumber,
      chanVolArray as number[]
    )
    func.call(Options, lastIndexNumber, dBNumber)
    log(INFO_LVL,
      isChannelVolume
        ? `Set ${name} of channel ${chanVolIndex} to ${chanVolArray![chanVolIndex!]} at ${lastIndex} index`
        : `Set ${name} to ${dBNumber} at ${lastIndex} index`
    )
    return;
  }
  if (arg.endsWith("%")) {
    const percentage = Number(arg.substring(0, arg.indexOf("%")));

    // Failed to convert to a valid number
    if (Number.isNaN(percentage)) {
      console.error(
        formatStrings.failedCliParamWithArg,
        `[${name}|${lastIndexString}]:`, maybeTruncate(arg),
        invalidVolumeString
      )
      process.exit(1)
    }
    let toFloat: number | number[] = percentage / 100;

    if (isChannelVolume) toFloat = (
      chanVolArray![chanVolIndex!] = toFloat,
      chanVolArray as number[]
    )
    func.call(Options, lastIndexNumber, toFloat)
    log(INFO_LVL,
      isChannelVolume
        ? `Set ${name} of channel ${chanVolIndex} to ${chanVolArray![chanVolIndex!]} at ${lastIndex} index`
        : `Set ${name} to ${toFloat} at ${lastIndex} index`
    )
    return;
  }
  // Negative error
  if (number < 0) {
    console.error(
      formatStrings.failedCliParamWithArg,
      `[${name}|${lastIndexString}]:`, maybeTruncate(arg),
      negativeNumberErrorString
    )
    process.exit(1)
  }
  if (isRealNumber(number, true)) {
    func.call(
      Options, lastIndexNumber,
      isChannelVolume
        ? (
          chanVolArray![chanVolIndex!] = number,
          chanVolArray as number[]
        )
        : number
    )
    log(INFO_LVL,
      isChannelVolume
        ? `Set ${name} of channel ${chanVolIndex} to ${chanVolArray![chanVolIndex!]} at ${lastIndex} index`
        : `Set ${name} to ${number} at ${lastIndex} index`
    )
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    `[${name}|${lastIndexString}]:`, maybeTruncate(arg),
    invalidVolumeString
  )
  process.exit(1)
}
/**
 * Sets the Options.maxThreads variable
 * @param {String} arg - number of threads to set
 */
const setMaxThreads = async (arg: string): Promise<void> => {
  const number = Number(arg);
  if (
    isRealNumber(number)
    && number <= (await import("node:os")).availableParallelism() * 2
    && number >= 1
  ) {
    Options.addNumberValue("maxThreads", number)
    log(INFO_LVL, `Set max-threads to ${number}`)
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    "[max-threads]:", maybeTruncate(arg),
    "is out of range of valid numbers of threads"
  )
  process.exit(1)
}
/**
 * Sets the Options.progressDelay variable
 * @param {String} arg - delay to set
 */
const setProgressDelay = (arg: string): void | never => {
  const number = Number(arg);

  // Default
  if (Number.isNaN(number)) {
    Options.addNumberValue("progressDelay", 500)
    log(INFO_LVL, `Set progress-delay to 500`)
    return;
  }
  if (isRealNumber(number, true) && number >= 50) {
    Options.addNumberValue("progressDelay", number)
    log(INFO_LVL, `Set progress-delay to ${number}`)
    return;
  }
  console.error(
    formatStrings.failedCliParamWithArg,
    "[progress-delay]:", maybeTruncate(arg),
    "is out of range of valid numbers of milliseconds"
  )
  process.exit(1)
}
/**
 * Sets the file path to the log file
 * @param {String} [arg] - Path to the log file
 */
const setLogFilePath = (arg?: string): void => {
  const pathToUse = arg || "./spesso.log";
  Options.addStringValue("logFilePath", pathToUse)
  log(INFO_LVL, `Set log-file path to ${pathToUse}`)
}
/** Runs uninstall.mts and uninstall spessoplayer */
const uninstall = async () => {
  const { execSync } = await import("node:child_process");
  const uninstallScriptPath = `${import.meta.dirname}${sep}uninstall.mts`;
  const isGloballyInstalled = /spessoplayer/.test(execSync("npm ls -g").toString());

  try {
    log(INFO_LVL, `Launched ${uninstallScriptPath}`)
    execSync(`node ${uninstallScriptPath}`, {stdio: "inherit"})
  } catch ({status}: any) {
    switch (status as SpawnSyncReturns<Buffer>["status"]) {
      case 0: break;
      case 2: process.exit(status);

      default:
        console.error(
          formatStrings.errorText,
          `[uninstall]: Uninstallation interrupted with error ${status}`
        )
        process.exit(status)
    }
  }
  log(INFO_LVL, "Uninstalling spessoplayer")
  execSync(
    `npm uninstall ${isGloballyInstalled ? "-g" : ""} spessoplayer`,
    { cwd: ".", stdio: "inherit" }
  )
}
/**
 * Shows the help text
 * @param {String} [errorObject.errorText=""] - error text that should be printed before helpText
 */
const help = async (
  { errorText = "" }: { errorText: string } = Object.create(null)
): Promise<void> => {
  const optional = (text: string, squareBrackets = true) => (
    squareBrackets
      ? normal+"["+dimGray+text+normal+"]"
      : normal+dimGray+text+normal
  );
  const grayBoldText = (text: string) => dimGrayBold+text+normal;
  let multilineMode = 0;
  const multiLine = (text: string) => {
    const lines = text.split("\n"),
          lengthOfLines = lines.length;
    for (let i = 0; i < lengthOfLines; ++i) {
      lines[i] = (
        !multilineMode
          ? italics+lines[i]
          : dimGray+italics+lines[i]+normal
      );
    }
    return (multilineMode ||= 1, lines.join("\n"));
  };
  const param = (
    text: string[], secondText: string[],
    complete?: boolean
  ): string => {
    const length = complete ? text.length : secondText.length;
    for (let i = 0; i < length; ++i) {
      text[i] &&= green+text[i]+normal;
      secondText[i] &&= green+secondText[i]+normal;
    }
    const spaceForSecondText = " ".repeat(5);
    return (
      text.join(", ") + ",\n" +
      spaceForSecondText + secondText.join(", ")
    );
  };

  const tableOptionalValue = `${normal}[${optional("true", false)}|${optional("false", false)}|${optional("1", false)}|${optional("0", false)}${normal}]${green}`;
  const helpText = `${underline}spessoplayer${normal}
  ${grayBoldText("A midi converter that uses spessasynth_core to generate the data")}

  Usage:
    ${bold}spessoplayer ${optional("options")} <midi> <soundfont> ${optional("outFile")}

  Ways to add files:
    There are 2 main ways to add files:
      - Using the ${dimGreen}input${normal} parameter with/without an index;
      - Using the group separator (${dimGreen}\\|${normal} or ${dimGreen}"\|"${normal});

    First option is for when you need to
    really force the order of groups

    Second option is more suitable for most common cases
    and you should it try first when
    the automatic order is not good enough

    Here some examples:
    ${multiLine(
    `  song.mid song2.mid soundfontfile.sf2

      song.mid song2.mid soundfontfile.sf2
      \\| another_song.mid another_song2.mid another_soundfont.sf2

      -i song.mid -i song2.mid -i soundfontfile.sf2
      -i:2 song.mid -i:2 song2.mid -i:2 soundfontfile.sf2`
    )}

  Parameter Indexes:
    Each parameter can take an optional index
    that points to each song's index (${optional(":n")})

    The only exception is the input parameter
    which instead points to a group index
    (e.g. midi.mid and sf.sf2 as group 0 and so on)

    If no index is provided, it can be:
      ${underline}0${normal} or the ${underline}last index${normal} of the parameter

    ${normalYellow+italics}NOTE${normal}: Some options in stdout mode don't let you
    choose an index because it'd break audio players,
    like for example sample-rate

  Available parameters:
    ${param(
      ["--song-index"+" "+grayBoldText("index"),
       "/song-index"+" "+grayBoldText("index"),
       "--skip-to"+" "+grayBoldText("index"),
       "/skip-to"+" "+grayBoldText("index")],
      ["-idx"+" "+grayBoldText("index"),
       "/idx"+" "+grayBoldText("index")], true // does all 4
    )}:
      ${multiLine("Skips to the provided song index")}

    ${param(
      ["--input"+optional(":n")+" "+grayBoldText("file"),
       "/input"+optional(":n")+" "+grayBoldText("file")],
      ["-i"+optional(":n")+" "+grayBoldText("file"),
       "/i"+optional(":n")+" "+grayBoldText("file")]
    )}:
      ${multiLine("Takes the following file and puts it in the list by n")}

    ${param(
      ["--volume"+optional(":n")+" "+grayBoldText("amount"),
       "/volume"+optional(":n")+" "+grayBoldText("amount")],
      ["-vol"+optional(":n")+" "+grayBoldText("amount"),
       "/vol"+optional(":n")+" "+grayBoldText("amount")]
    )}:
      ${multiLine(
      `Volume to set (default: 100%)

      Available formats:
        - dB (example -10dB)
        - percentages (example 70%)
        - decimals (example 0.9)`
      )}

    ${param(
      ["--drums-volume"+optional(":n")+" "+grayBoldText("amount"),
       "/drums-volume"+optional(":n")+" "+grayBoldText("amount")],
      ["-dvol"+optional(":n")+" "+grayBoldText("amount"),
       "/dvol"+optional(":n")+" "+grayBoldText("amount")]
    )}:
      ${multiLine(
      `Volume to set for the drum channel
      Same formats as volume`
      )}

    ${param(
      ["--channel-volume"+optional(":n")+" "+grayBoldText("index,amount"),
       "/channel-volume"+optional(":n")+" "+grayBoldText("index,amount")],
      ["-cvol"+optional(":n")+" "+grayBoldText("index,amount"),
       "/cvol"+optional(":n")+" "+grayBoldText("index,amount")]
    )}:
      ${multiLine(
      `Volume to set for a specific channel (${underline+grayBoldText("index")+endUnderline+dimGray+italics}ed instrument)
      Same formats as volume`
      )}

    ${param(
      ["--reverb-volume"+optional(":n")+" "+grayBoldText("amount"),
       "/reverb-volume"+optional(":n")+" "+grayBoldText("amount")],
      ["-rvb"+optional(":n")+" "+grayBoldText("amount"),
       "/rvb"+optional(":n")+" "+grayBoldText("amount")]
    )}:
      ${multiLine(
      `Volume to set for reverb
      Same formats as volume but with different results
      because it's a builtin effect
        (confilcts with --effects) (default: none)`
      )}

    ${param(
      ["--effects"+optional(":n")+" "+grayBoldText("effects_list"),
       "/effects"+optional(":n")+" "+grayBoldText("effects_list")],
      ["-e"+optional(":n")+" "+grayBoldText("effects_list"),
       "/e"+optional(":n")+" "+grayBoldText("effects_list")]
    )}:
      ${multiLine('Adds any effects that SoX provides (e.g "reverb; fade 1")')}

    ${param(
      ["--no-smooth-end"+optional(":n"),
       "/no-smooth-end"+optional(":n"),
       "--hard-stop"+optional(":n"),
       "/hard-stop"+optional(":n")],
      ["-nose"+optional(":n"), "/nose"+optional(":n"),
       "/hs"+optional(":n"),   "/hs"+optional(":n")]
    )}:
      ${multiLine(`Disables the gradual/smooth effect
      that is added at the end of the song
      (confilcts with a builtin effect such as reverb-volume)`)}

    ${param(
      ["--loop"+optional(":n")+" "+grayBoldText("amount"),
        "/loop"+optional(":n")+" "+grayBoldText("amount")],
      ["-l"+optional(":n")+" "+grayBoldText("amount"),
       "/l"+optional(":n")+" "+grayBoldText("amount")]
    )}:
      ${multiLine(
      `Loop x amount of times (default: 0)
        (It might be slow with bigger numbers)`
      )}

    ${param(
      ["--loop-start"+optional(":n")+" "+grayBoldText("time"),
        "/loop-start"+optional(":n")+" "+grayBoldText("time")],
      ["-ls"+optional(":n")+" "+grayBoldText("time"),
       "/ls"+optional(":n")+" "+grayBoldText("time")]
    )}:
      ${multiLine(
      `The loop will start after ${grayBoldText("time")}

      It refers to one of these formats:
        - seconds (example 10)
        - ISO time format (example 00:01:20.245)
        - miditicks (example @1500)`
      )}

    ${param(
      ["--loop-end"+optional(":n")+" "+grayBoldText("time"),
       "/loop-end"+optional(":n")+" "+grayBoldText("time")],
      ["-le"+optional(":n")+" "+grayBoldText("time"),
       "/le"+optional(":n")+" "+grayBoldText("time")]
    )}:
      ${multiLine(
      `The loop will restart at ${grayBoldText("time")+dimGray+italics} from the end

      It uses the same formats as loop-start`
      )}

    ${param(["--loop-fade", "/loop-fade"], ["-lF", "/lF"])}:
      ${multiLine(
      `It does 1 more loop on top of yours
      and then it fades away slowly based on loop-fade-start
        (Doesn't work without the loop parameter turned on)`
      )}

    ${param(
      ["--loop-fade-start"+optional(":n")+" "+grayBoldText("seconds"),
       "/loop-fade-start"+optional(":n")+" "+grayBoldText("seconds")],
      ["-lFs"+optional(":n")+" "+grayBoldText("seconds"),
       "/lFs"+optional(":n")+" "+grayBoldText("seconds")]
    )}:
      ${multiLine(
      "When the loop fade starts (default: 1)"
      )}

    ${param(
      ["--loop-fade-duration"+optional(":n")+" "+grayBoldText("seconds"),
       "/loop-fade-duration"+optional(":n")+" "+grayBoldText("seconds")],
      ["-lFd"+optional(":n")+" "+grayBoldText("seconds"),
       "/lFd"+optional(":n")+" "+grayBoldText("seconds")]
    )}:
      ${multiLine(
      "How much the loop fade should last (default: 4)"
      )}

    ${param(
      ["--loop-fade-interpolation"+optional(":n")+" "+grayBoldText("type"),
       "/loop-fade-interpolation"+optional(":n")+" "+grayBoldText("type")],
      ["-lFi"+optional(":n")+" "+grayBoldText("type"),
       "/lFi"+optional(":n")+" "+grayBoldText("type")]
    )}:
      ${multiLine(
      `What type of interpolation to use for loop-fade
      (default: linear, 1)

      Available fomrats:
        - linear, 1
        - sine,   2
        - quad,   3`
      )}

    ${param(
      ["--sample-rate"+optional(":n")+" "+grayBoldText("samples"),
       "/sample-rate"+optional(":n")+" "+grayBoldText("samples")],
      ["-r"+optional(":n")+" "+grayBoldText("samples"),
       "/r"+optional(":n")+" "+grayBoldText("samples")]
    )}:
      ${multiLine(
      `Sample rate to use (default: 48000)
        (It might be slow with bigger numbers for players like mpv)
        (Some players might downsize it to a smaller frequency)`
      )}

    ${param(
      ["--format "+grayBoldText("format"), "/format "+grayBoldText("format")],
      ["-f "+grayBoldText("format"), "/f "+grayBoldText("format")]
    )}:
      ${multiLine(
      `Format to use for stdout (default: wav)

      Available formats:
        - wav
        - mp3
        - opus
        - flac
        - pcm (f32le)`
      )}

    ${param(
      [
        "--max-threads "+grayBoldText(":n"),
        "/max-threads "+grayBoldText(":n"),
        "--threads "+grayBoldText(":n"),
        "/threads "+grayBoldText(":n")
      ],
      [
        "-mt "+grayBoldText(":n"),
        "/mt "+grayBoldText(":n"),
        "-T "+grayBoldText(":n"),
        "/T "+grayBoldText(":n")
      ]
    )}:
      ${multiLine(
      `Sets the amount of threads to use when writing to files.
      Useful when you don't have much RAM`
      )}

    ${param(["--show-usage", "/show-usage"], ["-U", "/U"])}:
      ${multiLine(
      `Shows RAM usage and CPU time.
      (Only works in file mode)`
      )}

    ${param(
      ["--progress-delay "+grayBoldText("milliseconds"),
       "/progress-delay "+grayBoldText("milliseconds")],
      ["-d "+grayBoldText("milliseconds"), "/d "+grayBoldText("milliseconds")]
    )}:
      ${multiLine(
      `Changes how fast it renders text (default: 500ms)
      (Only works in file mode)
      ${normal+normalYellow+italics}NOTE${dimGray}: Going below the default will hurt performance`
      )}

    ${param(["--no-progress","/no-progress"], ["-np", "/np"])}:
      ${multiLine(
      `Disables progress text rendering
      (Only works in file mode)`
      )}

    ${param(
      ["--ask", "/ask", "--confirm", "/confirm"],
      ["-a", "/a", "-c", "/c"]
    )}:
      ${multiLine("Asks for confirmation before proceeding")}

    ${param(
      ["--table "+tableOptionalValue, "/table "+tableOptionalValue],
      ["-tbl "+tableOptionalValue, "/tbl "+tableOptionalValue])}:
      ${multiLine(
      `When asking for confirmation,
      it'll show the information either in:
        - A table;
        - JSON-like format;`
      )}

    ${param(
      [
        "--dry-run", "/dry-run",
        "--test", "/test",
        "--null", "/null"
      ],
      ["-dr", "/dr", "-t", "/t", "-0", "/0"]
    )}:
      ${multiLine(
      `Runs the program as normal but
      it'll write to /dev/null on unix and \\\\.\\nul on windows.
      Mainly used for testing purposes but
      can be useful when trying to debug with log options`
      )}

    ${param(["--daemon", "/daemon"], ["-D", "/D"])}:
      ${multiLine("Enables daemon mode (also known as a server)")}

    ${param(
      ["--verbose "+grayBoldText("n"), "/verbose "+grayBoldText("n")],
      ["-v "+grayBoldText("n"), "/v "+grayBoldText("n")]
    )}:
      ${multiLine("Sets the verbosity (default: 2)")}

    ${green}--enable-spessasynth${normal}[${optional("-warn", false)}|${optional("-info", false)}]${green}-logging${normal}:
      ${multiLine(
      `Enables spessasynth's logging system,
      basically only used for debugging.

      It can be used in 2 ways:
        - Info and warn enabled
        - Only 1 of the two types enabled`
      )}

    ${param(
      ["--log-file"+optional("=path"), "/log-file"+optional("=path")],
      ["-lf"+optional("=path"), "/lf"+optional("=path")]
    )}:
      ${multiLine(
      `Sets path to the log file (default: ./spesso.log)
        (Meanwhile it writes to file, it also prints to stderr)`
      )}

    ${param(["--uninstall", "/uninstall"], ["-u", "/u"])}:
      ${multiLine("Uninstalls dependencies with confirmation and the entire program")}

    ${param(["--help", "/help"], ["-h", "/h", "/?"])}:
      ${multiLine("Shows this help message")}

    ${param(["--version", "/version"], ["-V", "/V"])}:
      ${multiLine("Shows the installed version")}
  `;

  const { env: { PAGER } } = process;

  // Stdout/stderr, one or both aren't a tty or
  // PAGER environment variable isn't set
  if (!process.stdout.isTTY || !process.stderr.isTTY || !PAGER) {
    if (errorText) console.error(errorText)
    return console.log(helpText);
  }

  // Maybe cleans up still existing loading text
  process.stderr.write("\x1b[K")
  const { spawnSync } = await import("node:child_process");
  const PAGERArguments = PAGER.trim().split(/ +/),
        [PAGERCommand] = PAGERArguments.splice(0, 1);

  spawnSync(
    PAGERCommand, PAGERArguments,
    {
      stdio: ["pipe", process.stderr.fd, "ignore"],
      input: (errorText && errorText+"\n")+helpText
    }
  )
}
/** Shows the version number taken from package.json */
const version = async () => {
  const fs = await import("node:fs");
  const packageJSONPath = `${import.meta.dirname}${sep}package.json`;
  const { version: versionNumber } = JSON.parse(fs.readFileSync(packageJSONPath).toString());

  log(INFO_LVL, `Taken version number from ${packageJSONPath}`)
  //             ↓ Cleans up potential loading text
  console.log(`\x1b[K${green + versionNumber + normal}`)
}

export {
  manageVerboseOptions,
  actUpOnPassedArgs, Options
}
export type {
  setLoopParameterValue, setLoopParameterTimeValue,
  setLoopFadeInterpolation
}


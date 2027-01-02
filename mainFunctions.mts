#!/usr/bin/env node
/*
  Copyright (C) 2027  unixatch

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
 * @module mainFunctions
 */

import type {
  BasicMIDI, BasicSoundBank,
  SpessaSynthProcessor, SpessaSynthSequencer
} from "spessasynth_core"
import type { Readable as ReadableClass } from "node:stream"
import type {
  ChildProcess, ChildProcessWithoutNullStreams
} from "node:child_process"

import type { FO_CONSTANTS, loadingAnimationProcType } from "./types/cli.mts"
import type * as $_ from "./types/mainFunctions.mts"

const {
  getFilename,
  ERROR_LVL, WARNING_LVL,
  INFO_LVL,  DEBUG_LVL,
  formatStrings,
  PlainTime, fromDuration,
  log: tmpLog,
  newFileName,
  asyncSetTimeout,
  ffmpegExitHandler
} = await import("./utils/utils.mts");

let log = tmpLog;
if (global.logThis) {
  log = tmpLog.bind(global.logThis);
  delete global.logThis;
}
let stream:        $_.cachedModules.Stream,
    audioBuffer:   $_.cachedModules.audioBuffer,
    SpessaSynth:   $_.cachedModules.SpessaSynth,
    child_process: $_.cachedModules.ChildProcess,
    lastIndexOfGroup = 0, doneStreaming = false,
    fatalErrors: string[];

type soundFontListType = Array<
  string | Buffer<ArrayBuffer> | SharedArrayBuffer
  | BasicSoundBank
>
const midiList: BasicMIDI[] = [],
      soundFontList: soundFontListType = [];

/**
 * Simply returns an object containing
 * ffmpeg's arguments in all supported formats
 */
function ffmpegArgs(outFile = "pipe:1", withoutBasics = false): $_.ffmpegArgsObj {
  const BASIC_FFMPEG_ARGS = !withoutBasics ? [
    "-loglevel", "error",
    "-nostdin", // Necessary because of spawn and no shell
    "-hide_banner",
    "-i", "-"
  ] : [];
  return {
    flac: BASIC_FFMPEG_ARGS.concat([
      "-f", "flac",
      "-compression_level", "12",
      outFile
    ]),
    opus: BASIC_FFMPEG_ARGS.concat([
      "-f",   "opus",
      "-b:a", "256000",
      "-vbr", "constrained",
      outFile
    ]),
    mp3: BASIC_FFMPEG_ARGS.concat([
      "-f",  "mp3",
      "-aq", "0",
      outFile
    ])
  };
}
async function formatManager(obj: $_.formatObjectFileMode & {
  readStream: $_.readStreamType<"fileMode">
}): Promise<
  $_.pipingFunctions.fileMode
>
/** Server only properties for formatManager */
async function formatManager(obj: $_.formatObjectServer & {
  readStream: $_.readStreamType
}): Promise<
  $_.pipingFunctions.serverMode
>
/** Stdout mode */
async function formatManager(obj: $_.formatObjectStdout): Promise<
  $_.pipingFunctions.stdout
>
/** Manager for all type of formats */
async function formatManager({
  format = true,
  readStream, rawReadStream,
  res, dryRun,
  effects, createNewFileNameAnyway,
  fileOutputs, FO_CONSTANTS,
  stdoutHeader,
  promisesOfPrograms,
  outFile
}: $_.formatObjectParameters): Promise<$_.pipingFunctions.all> | never {
  if (readStream === undefined && rawReadStream === undefined) {
    throw new TypeError(
      `One of:
     \r  - readStream
     \r  - rawReadStream
     \ris required for function formatManager`
    )
  }
  /**
   * Error handler for readStream mainly but also for other streams
   * @param {Error} error error object from "error" event
   */
  async function streamErrorHandling(error: NodeJS.ErrnoException) {
    const { code, errno } = error;

    if ((process.argv.includes("-") || fileOutputs)
        && code === "EPIPE") {
      // Needed so that SoX can show its stderr
      await asyncSetTimeout(4)

      if (global.SIGINT) process.exit(130)
      console.error(
        formatStrings.grayedOutText,
        `Closed the program before finishing to render (${code} ${errno})`
      )
      process.exit(errno)
    }
    if (code !== "EPIPE") {
      console.error(error, "\n")
      process.exit(errno)
    }
    log(ERROR_LVL, `Ignored error ${underline+code}`)
  }
  /** No function was passed so it gets created */
  function addPipingFunction(): $_.pipingFunctions._stdout
  /** Similar to the one without arguments */
  function addPipingFunction(func: $_.pipingFunctions._stdout): typeof func
  /** Has almost everything: child process' stdins, write streams, void, etc... */
  function addPipingFunction(func: $_.pipingFunctions._fileMode): typeof func
  /** Very similar to stdout's version but with a ServerResponse included */
  function addPipingFunction(func: $_.pipingFunctions._serverMode): typeof func
  /**
   * Sets a function to pipingFunction variable
   * to be used later on for writing data
   * @param {Function} [func] custom function to set
   * @return {Function} the function that it has been set
   */
  function addPipingFunction(func?: $_.pipingFunctions._all): typeof func {
    return (!func)
      ? pipingFunction = (
        whereToConnect: $_.whereToConnectType,
        end: boolean, noPipe = false
      ): $_.readStreamType | void => {
        if (noPipe) return addErrorEventToDest(
          readStream!.once("error", streamErrorHandling)
        );
        addErrorEventToDest(
          readStream!
            .once("error", streamErrorHandling)
            .pipe(whereToConnect, { end })
        )
      }
      : pipingFunction = func;
  }
  /** readStream as destination */
  function addErrorEventToDest(dest: Extract<
    $_.formatDestType, $_.readStreamType
  >): typeof dest
  /** ChildProcess case */
  function addErrorEventToDest(dest: Extract<
    $_.formatDestType, ChildProcessWithoutNullStreams["stdin"]
  >, altThis: ChildProcess): typeof altThis
  /** General case where it just returns the destination */
  function addErrorEventToDest(dest: $_.formatDestType): typeof dest
  /**
   * Sets the error event handler on the stream at index 0
   * while also avoiding adding an already set handler
   * @param {$_.formatDestType}              dest      where the data goes
   * @param {ChildProcessWithoutNullStreams} [altThis] alternative value to return after setting up the event handler
   * @return {Stream} destination that has been set
   */
  function addErrorEventToDest(
    dest: $_.formatDestType, altThis?: ChildProcess
  ): $_.formatDestType | typeof altThis {
    const finalDest = altThis ?? dest,
          boundFunction = streamErrorHandling.bind(finalDest),
          reversedListOfEvents = dest.listeners("error").reverse();
    return (
      (reversedListOfEvents[0]?.name === boundFunction.name)
        ? finalDest
        : (dest.once("error", boundFunction), finalDest)
    );
  }
  let spawn: $_.cachedModules.ChildProcess["spawn"] | undefined;
  if (format !== "wave" && format !== ""
      && Array.isArray(outFile)) {
    ({ spawn } = child_process ??= await import("node:child_process"));
  }

  const isStdout = format !== true,
        isToFile = format === true;
  let pipingFunction: $_.pipingFunctions._all;
  switch (format) {
    case "wave":
    case (
      typeof outFile === "string"
      && (outFile.endsWith(".wav") || outFile.endsWith(".wave"))
    ): {
      let doneSettingUpMsg = "Done setting up";
      if (isToFile) {
        const newName = newFileName(outFile as string, createNewFileNameAnyway);
        fileOutputs![fileOutputs!.indexOf(outFile as string)] = newName;
        outFile = newName;
        doneSettingUpMsg = "Done setting up wav outFile";
      }
      if (dryRun) {
        outFile = dryRun;
        doneSettingUpMsg = `Done setting up ${(isToFile) ? "wav outFile" : ""} in dry run mode`;
      }

      if (effects) {
        if (isStdout) {
          addPipingFunction()
        } else {
          if (effects) await applyExternalEffects({
            program: "sox",
            stdoutHeader, readStream,
            addErrorEventToDest,
            promisesOfPrograms,
            stdout: "ignore",
            destination: outFile as string, effects
          })
        }
        if (isStdout) log(INFO_LVL, doneSettingUpMsg)
        break;
      }
      if (isToFile) {
        const output = fs.createWriteStream(
          outFile as string,
          {fd: dryRun && fs.openSync(outFile as string, "r+")}
        );
        addPipingFunction((_whereToConnect?: $_.whereToConnectType, end?: boolean) => {
          output.write(stdoutHeader ?? "")
          addErrorEventToDest(
            readStream!
              .once("error", streamErrorHandling)
              .pipe(output, { end })
          )
        })
      } else addPipingFunction()
      log(INFO_LVL, doneSettingUpMsg)
      break;
    }
    case "flac":
    case "opus":
    case "mp3": {
      addPipingFunction()
      log(INFO_LVL, `Done setting up ${format} format${(dryRun) ? " in dry run mode" : ""}`)
      break;
    }
    case Array.isArray(outFile): {
      if (!FO_CONSTANTS) {
        throw new TypeError("FO_CONSTANTS is required in this case")
      }
      type formatsType = {
        [key in 4 | 3 | 2]: string
      } & {
        [key: number | string]: string
      }
      const formatsUsed = [],
            combinedFfmpegArgs: string[] = [];
      const formats: formatsType = {
        [FO_CONSTANTS.OPUS_INDEX]: "opus",
        [FO_CONSTANTS.MP3_INDEX ]: "mp3",
        [FO_CONSTANTS.FLAC_INDEX]: "flac"
      };
      for (const index of outFile as number[]) {
        const actualOutFile = fileOutputs![index];
        if (!actualOutFile) continue;

        const newName = newFileName(actualOutFile, createNewFileNameAnyway);
        fileOutputs![fileOutputs!.indexOf(actualOutFile)] = newName;

        /*
           For dry-run mode it prints to stdout and
           the second argument is just for concatenating
           correctly all ffmpeg arguments
        */
        combinedFfmpegArgs.push(
          ...ffmpegArgs(
            dryRun ? undefined : newName,
            Boolean(combinedFfmpegArgs.length)
          )[formats[index]]
        )
        formatsUsed.push(formats[index])
      }
      const doneSettingUpMsg = `Done setting up ${
        dryRun
          ? formatsUsed.join(", ") + " outFiles in dry run mode"
          : formatsUsed.join(", ") + " outFiles"
      }`;

      const ffmpeg = spawn!(
        "ffmpeg", combinedFfmpegArgs,
        {
          stdio: ["pipe", (dryRun ? "ignore" : "pipe"), "pipe"],
          windowsHide: true
        }
      );
      log(DEBUG_LVL,
        "Spawned ffmpeg with", "-",
        "  " + (ffmpeg.spawnargs.splice(0, 1), ffmpeg.spawnargs)
          .join(" ")
      )

      if (effects) {
        await applyExternalEffects({
          program: "sox",
          stdoutHeader, readStream,
          addErrorEventToDest,
          promisesOfPrograms,
          stdout: ffmpeg.stdin!, effects
        })
        log(INFO_LVL, doneSettingUpMsg)
        break;
      }
      ffmpeg.stderr!.on("data", data => {
        (fatalErrors ??= []).push(data.toString())
      })
      promisesOfPrograms.push(
        new Promise<number>((resolve, reject) => {
          ffmpeg
            .once("exit", (exitCode: number) => {
              log(DEBUG_LVL, "Ffmpeg exited")
              ffmpegExitHandler.call({ stderr: fatalErrors }, exitCode, resolve)
            })
            .once("error", reject)
        })
      )
      log(DEBUG_LVL, "Added ffmpeg promise")

      addPipingFunction(() => {
        ffmpeg.stdin!.write(stdoutHeader)
        addErrorEventToDest(
          readStream!
            .once("error", streamErrorHandling)
            .pipe(ffmpeg.stdin!),
          ffmpeg
        )
      })
      log(INFO_LVL, doneSettingUpMsg)
      break;
    }
    case "pcm": case "s16le": case "f32le":
    case (
      typeof outFile === "string" && (
        outFile.endsWith(".s16le")
        || outFile.endsWith(".f32le")
        || outFile.endsWith(".pcm")
      )
    ): {
      if (isToFile) {
        const newName = newFileName(outFile as string, createNewFileNameAnyway);
        fileOutputs![fileOutputs!.indexOf(outFile as string)] = newName;
        outFile = newName;
      }
      if (dryRun) outFile = dryRun;

      let output;
      if (isToFile) {
        if (effects) {
          output = (
            await applyExternalEffects({
              program: "sox",
              stdoutHeader, readStream,
              addErrorEventToDest,
              promisesOfPrograms,
              rawMode: (
                (outFile as string).endsWith(".s16le") ||
                (outFile as string).endsWith(".pcm")
                  ? "s16" : "f32"
              ),
              destination: outFile as string, effects
            })
          )[0].stdin;
        }
        output ??= fs.createWriteStream(
          outFile as string,
          {fd: dryRun && fs.openSync(outFile as string, "r+")}
        );
      } else {
        output = res ?? process.stdout;
        if (dryRun) output = fs.createWriteStream(dryRun, {fd: fs.openSync(dryRun, "r+")});
      }
      log(INFO_LVL,
        isStdout
          ? "Done setting up" + ((dryRun) ? " dry run" : "")
          : "Done setting up pcm outFile" + ((dryRun) ? " in dry run mode" : "")
      )
      addPipingFunction((whereToConnect: $_.whereToConnectType, end: boolean, noPipe = false) => {
        const rawStream = rawReadStream ?? readStream;
        if (noPipe) return addErrorEventToDest(
          readStream!.once("error", streamErrorHandling)
        );
        addErrorEventToDest(
          rawStream!
            .once("error", streamErrorHandling)
            .pipe(whereToConnect ?? output, { end })
        )
      })
      break;
    }

    // default is only used for toStdout
    default: {
      if (isToFile) break;

      const doneSettingUpMsg = "Done setting up" + ((dryRun) ? " dry run" : "");
      addPipingFunction((whereToConnect: $_.whereToConnectType, end: boolean, noPipe = false) => {
        type _destType = typeof whereToConnect | import("node:http").ServerResponse
        const destination: _destType = (
          effects
            ? whereToConnect
            : (res ?? whereToConnect)
        );
        if (noPipe) return addErrorEventToDest(
          readStream!.once("error", streamErrorHandling)
        );
        addErrorEventToDest(
          readStream!
            .once("error", streamErrorHandling)
            .pipe(destination, { end })
        )
      })
      log(INFO_LVL, doneSettingUpMsg)
    }
  }
  return pipingFunction!;
}
/**
 * Calculates the sample count to use
 * @param {object} sampleCountObjectParameters
 * @return {object} object containing loopDetectedInMidi and sampleCount
 */
function getSampleCount({
  midi,
  sampleRate = 48000,
  loopAmount,
  loopStart = midi.midiTicksToSeconds(midi.loop.start),
  loopEnd, hardStop,
  loopFade, loopFadeStart = 1, loopFadeDuration = 4,
}: $_.sampleCountObjectParameters): $_.getSampleCountObj {
  // Spessasynth loop detection
  const loopDetectedInMidi = midi.loop.start > 0;
  if (loopDetectedInMidi) {
    loopStart = midi.midiTicksToSeconds(midi.loop.start);
    loopEnd = midi.midiTicksToSeconds(midi.loop.end);
  }

  let sampleCount,
      durationInSeconds = midi.duration;
  if (loopAmount && loopAmount > 0) {
    const end = (
      !loopDetectedInMidi
        ? durationInSeconds - (loopEnd ?? 0)
        : loopEnd
    );
    const durationWithoutLoopPoints = end! - loopStart;
    if (loopFade) loopAmount++

    durationInSeconds += durationWithoutLoopPoints * loopAmount;
    if (loopFade) {
      // Cut the last loop
      // except the loopFade delay and duration
      durationInSeconds -= (
        durationWithoutLoopPoints - loopFadeStart - loopFadeDuration
      );
    }
    sampleCount = Math.ceil(
      //                                                 Padding ↓
      sampleRate * (
        durationInSeconds + (hardStop === true || loopFade ? 0 : 2)
      )
    );
  }
  sampleCount ??= Math.ceil(
    sampleRate * (
      durationInSeconds + (hardStop === true || loopFade ? 0 : 2)
    )
  );
  log(DEBUG_LVL, "Sample count set to " + sampleCount)

  return {
    loopDetectedInMidi,
    durationInSeconds,
    sampleCount, startFading: loopFade && (
      (durationInSeconds - loopFadeDuration) * sampleRate
    )
  };
}
/** Pretty print SpessaSynth errors */
function prettyLogSpessaSynthErrors(
  {name: eName, message: eMessage}: {name: string, message: string},
  filename: string
): null {
  let message;
  switch (eName) {
    case "SyntaxError":
      message = " is malformed because: ";
      break;

    case "Error":
    default:
      message = " failed to load because: ";
  }
  log(ERROR_LVL,
    red+underline + filename + normal+red,
    message,
    normalRed + eMessage
  )
  return null;
}
/** onlyDuration was passed & enabled (file mode) */
async function initSpessaSynth(obj: $_.initObjFileModeParam & {
  onlyDuration: true
}): Promise<$_.getSampleCountObj["durationInSeconds"] | null>

/** Complete file mode */
async function initSpessaSynth(obj: $_.initObjFileModeParam): Promise<
  $_.initSpessaSynthObj | null
>

/** onlySampleCount &| basicMIDIRequired enabled */
async function initSpessaSynth(obj: $_.initObjectBaseParam & {
  onlySampleCount: true, basicMIDIRequired: boolean
}): Promise<
  | $_.basicMIDIRequiredTuple
  | $_.getSampleCountObj["sampleCount"] | null
>

/** onlySampleCount enabled + basicMIDIRequired's default */
async function initSpessaSynth(obj: $_.initObjectBaseParam & {
  onlySampleCount: true
}): Promise<$_.basicMIDIRequiredTuple | null>

/** Complete and normal, any other mode than file mode */
async function initSpessaSynth(obj: $_.initObjectParameters): Promise<
  $_.initSpessaSynthObj | null
>
/**
 * Initializes all the required variables for spessasynth_core usage
 * @return {Promise<object|Array<number | BasicMIDI>|Number|null>} initSpessaSynthObj or an array or the sampleCount or null if it fails
 */
async function initSpessaSynth({
  loopAmount = 0,
  volume = 100/100,
  drumsVolume, channelVolume,
  midiFile, soundfontFile,
  sampleRate = 48000,
  externalEffects, reverbVolume,
  loopStart, loopEnd,
  loopFade, loopFadeStart = 1, loopFadeDuration = 4,
  index, indexOfGroup,
  isToFile = false,
  onlySampleCount = false, onlyDuration = false,
  basicMIDIRequired = true, spessasynthLogging, hardStop = false
}: $_.initObjectParameters): Promise<
  $_.initSpessaSynthObj | $_.basicMIDIRequiredTuple
  | number | null
> {
  const {
    BasicMIDI,
    SoundBankLoader,
    SpessaSynthProcessor,
    SpessaSynthSequencer,
    SpessaLog, MIDI_DRUM_CHANNEL
  } = SpessaSynth ??= await import("spessasynth_core");
  if (onlySampleCount || onlyDuration || isToFile) {
    const { info, warning } = spessasynthLogging;
    if (info    !== undefined) SpessaLog.infoEnabled = info;
    if (warning !== undefined) SpessaLog.warnEnabled = warning;
  }

  let midi: BasicMIDI;
  try {
    midi = (
      (onlyDuration || isToFile)    // @ts-expect-error node's Buffers in this way don't cause issues
        ? BasicMIDI.fromArrayBuffer(fs.readFileSync(midiFile)) // @ts-expect-error
        : midiList[index] ??= BasicMIDI.fromArrayBuffer(fs.readFileSync(midiFile))
    );
  } catch (error) {
    return prettyLogSpessaSynthErrors(
      (error as SyntaxError | RangeError), midiFile
    );
  }
  const infiniteLoopStart = Math.abs(midi.loop.start) === Infinity && "start";
  if (infiniteLoopStart || Math.abs(midi.loop.end) === Infinity) {
    log(WARNING_LVL,
      midiFile,
      `has a loop ${infiniteLoopStart || "end"} of Infinity which is wrong, skipping...`
    )
    return null;
  }
  if (!midi.duration) {
    log(WARNING_LVL,
      midiFile, "has a duration of 0 seconds, skipping..."
    )
    return null;
  }
  if (midi.duration <= .2) {
    log(WARNING_LVL,
      midiFile,
      "has a duration <= 200 ms, looping will be disabled"
    )
  }

  if (!onlySampleCount && !onlyDuration) {
    // Memory cleanup
    if (midiList.length) delete midiList[index-1];
    const {
      [lastIndexOfGroup]: lastIndex,
      [indexOfGroup]:     currentIndex
    } = soundFontList;

    if (lastIndex !== currentIndex) {
      delete soundFontList[lastIndexOfGroup];
      lastIndexOfGroup = indexOfGroup;
    }
    soundFontList[indexOfGroup] ??= (
      isToFile ? soundfontFile : fs.readFileSync(soundfontFile as string)
    );
  }
  // Handles @<miditicks> syntax
  let areMidiTicks_Start, areMidiTicks_End;
  if (typeof loopStart === "string") {
    areMidiTicks_Start = true;
    loopStart = Number(loopStart.substring(1));
  }
  if (typeof loopEnd === "string") {
    areMidiTicks_End = true;
    loopEnd = Number(loopEnd.substring(1));
  }
  const {
    sampleCount,
    durationInSeconds,
    loopDetectedInMidi, startFading
  } = getSampleCount({
    midi,
    sampleRate,
    loopAmount,
    loopStart: (
      areMidiTicks_Start
        ? midi.midiTicksToSeconds(loopStart!) : loopStart
    ),
    loopEnd: (
      areMidiTicks_End
        ? midi.midiTicksToSeconds(loopEnd!) : loopEnd
    ),
    hardStop, loopFade, loopFadeDuration, loopFadeStart
  });
  if (onlySampleCount) return (
    basicMIDIRequired
      ? [sampleCount, midi] : sampleCount
  );
  if (onlyDuration) return durationInSeconds;

  if (loopStart! > 0 && !loopDetectedInMidi) {
    // ((midi.timeDivision * midi.tempoChanges[0].tempo)/60) * loopStart;
    midi.loop.start = (
      areMidiTicks_Start
          // Miditicks format
        ? loopStart!
        : midi.secondsToMIDITicks(loopStart!)
    );
  }
  if (loopEnd && loopEnd !== midi.duration && !loopDetectedInMidi) {
    // (midi.duration - loopEnd) * (midi.tempoChanges[1].tempo/60) * midi.timeDivision;
    midi.loop.end = (
      areMidiTicks_End
          // Miditicks format
        ? midi.secondsToMIDITicks(midi.duration) - loopEnd
        : midi.secondsToMIDITicks(midi.duration - loopEnd)
    );
  }
  // Save the SoundFont2 class to soundFontList so that
  // it's a reference and not a copy next time
  if (Buffer.isBuffer(soundFontList[indexOfGroup])
      || soundFontList[indexOfGroup] instanceof SharedArrayBuffer) {
    try {                                                           // @ts-expect-error
      soundFontList[indexOfGroup] = SoundBankLoader.fromArrayBuffer(soundFontList[indexOfGroup]);
    } catch (error) {
      return prettyLogSpessaSynthErrors(
        (error as Error),
        typeof soundfontFile !== "string"
          ? `${midiFile}'s soundbank` : soundfontFile
      );
    }
  }
  const synth = new SpessaSynthProcessor(sampleRate, {
    eventsEnabled: false,
    effectsEnabled: hardStop === true ? false : externalEffects === false
  });
  synth.setSystemParameter("gain", volume)
  // Drum channel volume change
  if (drumsVolume !== undefined) {
    let foundDrums = (
      synth.midiChannels[MIDI_DRUM_CHANNEL].drumChannel
        ? MIDI_DRUM_CHANNEL : undefined
    );
    if (!foundDrums) for (const c of synth.midiChannels) {
      if (c.drumChannel) { foundDrums = c.channel; break; }
    }
    synth.midiChannels[foundDrums ?? MIDI_DRUM_CHANNEL]
      .setSystemParameter("gain", drumsVolume)
  }
  // Channel volume change
  if (channelVolume !== undefined) {
    for (const i in channelVolume) {
      const indexedVolume = channelVolume[i];
      if (indexedVolume === undefined) continue;

      synth.midiChannels[i]
        .setSystemParameter("gain", indexedVolume)
    }
  }
  if (externalEffects === false) {
    synth.setSystemParameter("reverbGain", reverbVolume!)
  }
  synth.soundBankManager.addSoundBank(
    soundFontList[indexOfGroup] as BasicSoundBank,
    "main"
  )
  // Awaits possible soundbank decompression
  await synth.ready
  const seq = new SpessaSynthSequencer(synth);
  try {
    seq.loadNewSongList([midi])
    seq.loopCount = loopAmount;
    if (loopFade) seq.loopCount++
    seq.play();
  } catch (error) {
    return prettyLogSpessaSynthErrors(
      (error as Error), midiFile
    );
  }

  log(INFO_LVL, "Finished setting up SpessaSynth")
  return {
    seq, synth,
    midi,
    sampleCount, durationInSeconds,
    startFading
  }
}
/**
 * Applies effects using SoX
 * @param {module:typeDefinitions~effectsObjectParams} effectsObjectParams
 * @return {Promise<Array<ChildProcess,Array>>} array containing SoX's process and the array of promises for both ffmpeg and SoX processes
 *
 * @example
 * applyExternalEffects({ program: "sox", stdoutHeader, readStream })
 */
async function applyExternalEffects<T extends string>(
  {
    program,
    stdoutHeader, readStream,
    addErrorEventToDest,
    promisesOfPrograms,
    stdout = process.stdout,
    destination = "-", effects,
    sampleRate = 48000, rawMode, sendEOF = true
  }: $_.effectsObjectParams<T>
): Promise<[ChildProcessWithoutNullStreams, Promise<unknown>[]]> {
  /*
    ffmpeg
      -i -
      -i parking-garage-response.wav
      -lavfi "afir,volume=70"
      -f wav
        pipe:1
  */
  const { spawn } = child_process ??= await import("node:child_process");

  // Inserts the effect arguments directly
  const soxArgs: string[] = [];
  for (const { effect, values } of effects as $_.effectsListType) {
    if (values) {
      soxArgs.push(effect, ...values)
      continue
    }
    soxArgs.push(effect)
  }

  if (rawMode) {
    // Raw support, here's an example:
    //   sox -r 48000 -c 2 -e floating-point -t f32 -L - \
    //       -t wav - reverb 60
    soxArgs.unshift(
      "--type", rawMode,
      "--encoding", (rawMode === "f32") ? "floating-point" : "signed-integer",
      "--rate", `${sampleRate}`, "--channels", "2",
      "--endian", "little", "-",
      "--type", rawMode, destination
    )
  } else {
    soxArgs.unshift(
      "--type", "wav", "-",
      "--type", "wav", destination
    )
  }
  const sox = spawn(program, soxArgs, {
    detached: true, windowsHide: true
  });
  // ↑ For SIGINT event to work, sometimes...
  log(DEBUG_LVL,
    "Spawned SoX with", "-",
    "  " + (sox.spawnargs.splice(0, 1), sox.spawnargs)
      .join(" ")
  )

  // Prettier SoX error/warning messages
  sox.stderr.on("data", (data: Buffer): void => {
    const stringOfError = data.toString();
    // Do not print if these strings are found in stringOfError
    if (
      stringOfError.includes("sox FAIL")
        && stringOfError.includes("Connection reset by peer\n")
      || stringOfError.includes("sox WARN")
        && stringOfError.includes("can't seek")
    ) return;

    const [
      numbers,
      overridableDefaults,
      wrongValue,
      failText,
      yellowWarnText,
      optionalParameters,
      optionalParametersPatch
    ] = [
      /(-*[0-9]+(?:ms|dB|%|q)*)/g,
      /(\] |\) )(\[)([\w-]*)/g,
      /(parameter )(`\w*')/g,
      /.*(sox FAIL \w*)/g,
      /.*(sox WARN \w*)/g,
      /(\[[ \w|-]*\])/g,
      /m\[0m/g
    ];
    console.error(
      stringOfError
        .replace(numbers, `${normalYellow}$1${normal}`)
        .replace(overridableDefaults, `$1$2${dimGrayBold}$3${normal}`)
        .replace(wrongValue, `$1${green}$2${normal}`)
        .replace(failText, `${red}$1${normal}`)
        .replace(yellowWarnText, `\n${yellow}$1${normal}`)
        .replace(optionalParameters,`${gray}$1${normal}`)
        .replace(optionalParametersPatch, "\x1b[0m")
    )
  })
  // Sox's promise
  promisesOfPrograms.push(
    new Promise<number>((resolve, reject): void => {
      sox.once("exit", (exitCode: number) => {
        if (!exitCode) {
          log(DEBUG_LVL, "SoX exited successfully")
          return resolve(exitCode);
        }
        reject([
          `sox child_process closed with ${exitCode}\n`,
          exitCode
        ]);
      })
      .once("error", reject)
    })
      .catch(([reason, exitCode]) => {
        log(DEBUG_LVL, reason)
        process.exit(exitCode)
      })
  )
  log(DEBUG_LVL, "Added SoX promise")

  // Write the header first if possible
  if (stdoutHeader && !rawMode) sox.stdin.write(stdoutHeader)

  // Maybe pipe SoX's stdout to another process' stdin/stream
  if (stdout !== "pipe") sox.stdout.pipe(
    stdout as NodeJS.WriteStream, { end: sendEOF }
  )

  // Handle the given readStream if it exists
  addErrorEventToDest?.(
    readStream?.pipe?.(sox.stdin)
      ?? sox.stdin
  )
  log(INFO_LVL, "Finished setting up SoX")
  return [sox, promisesOfPrograms];
}
/** Normal case for toFileSignalNames */
function addEvent(obj: {
  eventType: $_.toFileSignalNames, func: $_.addEventFunc
}): boolean
/** Normal signals are ok */
function addEvent(obj: {
  eventType: NodeJS.Signals | "stdoutExit", func?: undefined
}): boolean | void
/**
 * Adds events to process
 * @param  {Object}   eventObjectParameters
 * @param  {String}   eventObjectParameters.eventType the type of event to add
 * @param  {Function} [eventObjectParameters.func]    optional function for eventType "exit"
 * @return {(Boolean|Promise<Boolean>)} if it has added the event successfully or not
 * @example
 * addEvent({ eventType: "SIGINT" })
 */
function addEvent({ eventType, func }: $_.addEventParamIntfc): boolean | void {
  /**
   * Adds an event,
   * then it checks if it actually has been added
   * @inner
   * @private
   * @memberof module:mainFunctions
   * @param {String}   eventTypeTocheck event to add and check
   * @param {Function} funcToAdd        function to add and check
   * @return {Boolean} true if it has been added or false otherwise
   */
  function addAndCheckEvent<T extends "exit" | NodeJS.Signals>(
    eventTypeTocheck: T, funcToAdd: $_.addEventFunc<T>
  ): boolean {
    return (
      process
        .on(eventTypeTocheck, funcToAdd)
        .listeners(eventTypeTocheck)
        .includes(funcToAdd)
    );
  }
  switch (eventType) {
    case "toFileSIGTSTP": case "toFileSIGTERM":
    case "toFileSIGQUIT": case "toFileSIGINT":
      if (!(func instanceof Function)) {
        throw new TypeError(`${eventType} needs a function`)
      }
    case "toFileSIGTSTP": {
      return addAndCheckEvent("SIGTSTP", func as $_.addEventFunc<"SIGTSTP">);
    }
    case "toFileSIGTERM": {
      return addAndCheckEvent("SIGTERM", func as $_.addEventFunc<"SIGTERM">);
    }
    case "toFileSIGQUIT": {
      return addAndCheckEvent("SIGQUIT", func as $_.addEventFunc<"SIGQUIT">);
    }
    case "toFileSIGINT": {
      return addAndCheckEvent("SIGINT", func as $_.addEventFunc<"SIGINT">);
    }
    case "SIGINT": {
      return addAndCheckEvent("SIGINT", () => {
        console.error(
          formatStrings.grayedOutText,
          "\nClosed with Ctrl+c"
        )
        global.SIGINT = true;
        if (process.argv.includes("-")) process.exit(130)
      });
    }
    case "stdoutExit": {
      // This event is only for node specifically
      if (process.argv0 !== "node") return;

      return addAndCheckEvent("exit", () => {
        if (!doneStreaming && !global.SIGINT) return;

        // Necessary for programs like mpv
        // (e.g. input controls don't work without this)
        fs.close(process.stdin.fd)
        fs.close(process.stdout.fd)
        fs.close(process.stderr.fd)
      });
    }
  }
}
/** Stdout case scenario */
function createReadable(
  Readable: typeof ReadableClass,
  obj: $_.createReadableBaseObjParam
): InstanceType<typeof ReadableClass>
/** file mode case scenario */
function createReadable(
  Readable: typeof ReadableClass,
  obj: $_.createReadableFileModeObjParam
): InstanceType<typeof ReadableClass>
/**
 * Creates a Readable stream given the variables needed
 * @param {Readable} Readable         Readable stream function
 * @param {object}   createReadableObjectParameters
 * @return {Readable} a Readable
 */
function createReadable(Readable: typeof ReadableClass, {
  sampleCount, index,
  seq, synth,
  getData, isf32le,
  doNotRepeat,
  hardStop, loopFade,
  loopFadeDuration = 4, loopFadeInterpolation,
  startFading,
  progressBuffers
}: $_.createReadableObjectParameters): InstanceType<typeof ReadableClass> | never {
  if (typeof startFading !== "number" && startFading !== undefined) {
    throw new TypeError(
      "startFading must be a number, " +
      `but instead received ${startFading}`
    )
  }
  type seqMididataExists = typeof seq & {
    midiData: NonNullable<typeof seq.midiData>
  }
  // Creates the variable without losing "this" context
  const {
    midiData: { midiTicksToSeconds: tmpMTS }
  } = seq as seqMididataExists;
  const midiTicksToSeconds = tmpMTS.bind(seq.midiData);

  /**
   * Sets the rendered amount of seconds
   * with loops accounted for when they start
   * @param {Progress} progress
   * @inner
   * @private
   * @memberof module:main
   */
  function setRenderedAmount(progress: Progress) {
    const {
      loopCount, currentTime: SCurrentTime,
      midiData: {
        loop: { start: loopStart }
      }
    } = seq as seqMididataExists;

    // Change in loopCount
    if (lastLoopCount !== loopCount) {
      lastCompletelyRenderedSeconds = progress.renderedAmount;

      const currentTime = SCurrentTime - midiTicksToSeconds(loopStart);
      progress.updateProgress(lastCompletelyRenderedSeconds + currentTime)

      lastLoopCount = loopCount;
      return;
    }
    // Use the last completely rendered seconds
    // since the last completed loop
    if (lastCompletelyRenderedSeconds) {
      const currentTime = SCurrentTime - midiTicksToSeconds(loopStart);
      progress.updateProgress(lastCompletelyRenderedSeconds + currentTime)
      return;
    }

    progress.updateProgress(SCurrentTime)
  }
  const CHANGE_IN_VOLUME     = .015,
        EASEOUTQUAD_STRENGTH = 1.25,
        EASEOUTSINE_STRENGTH = 2.25;
  /**
   * Calculates the new volume when fading
   * @return {Number} new volume
   */
  function calculateFade() {
    const {
      systemParameters: { gain }
    } = synth;
    const percentage = gain / loopFadeDuration;

    switch (loopFadeInterpolation) {
      case "sine": case 2:
        return gain - (
          CHANGE_IN_VOLUME *
          Math.sin(percentage * (Math.PI / EASEOUTSINE_STRENGTH))
        );
      case "quad": case 3:
        return gain - (
          -CHANGE_IN_VOLUME * percentage
          * (percentage - EASEOUTQUAD_STRENGTH)
        );

      default:
      case "linear": case 1:
        return gain - CHANGE_IN_VOLUME * percentage;
    }
  }
  /** Combines raw Float32Arrays into 1 */
  function getInterleavedFloat32Data([left, right]: Float32Array[]): Buffer {
    const length = left.length,
          bufferLength = length * 2 * 4,
          buffer = Buffer.alloc(bufferLength);

    let currentSample = 0;
    for (let i = 0; i < length; ++i) {
      buffer.writeFloatLE(left[i],  currentSample++ << 2)
      buffer.writeFloatLE(right[i], currentSample++ << 2)
    }
    return buffer;
  }

  let textRenderingIndex = 0,
      lastBytes = false,
      filledSamples = 0,
      lastCompletelyRenderedSeconds: number | 0,
      lastLoopCount = seq.loopCount,
      smoothEndingAmount: number;
  const startSmoothEnding = sampleCount - (2.5 * synth.sampleRate),
        BUFFER_SIZE = 128,
        left = new Float32Array(BUFFER_SIZE),
        right = new Float32Array(BUFFER_SIZE),
        stereoChannels = [left, right],
        progress = (
          (progressBuffers)
            ? new Progress(undefined, index, progressBuffers)
            : undefined
        );

  const readStream = new Readable({
    read() {
      const bufferSize = Math.min(BUFFER_SIZE, sampleCount - filledSamples);
      if (loopFade) loopFadeBlock: {
        if (synth.systemParameters.gain <= .001 || (
              seq.midiData!.duration.toPrecision(3) === seq.currentTime.toPrecision(3)
              && !seq.loopCount
           )) {
          return this.push(null);
        }

        if (filledSamples < startFading!) break loopFadeBlock;
        // Start of fade
        synth.setSystemParameter("gain", calculateFade())
      }
      if (!hardStop && !loopFade && filledSamples > startSmoothEnding) {
        let {
          systemParameters: { effectsEnabled, reverbGain }
        } = synth;
        let sample_rate;
        if (!smoothEndingAmount) sample_rate = (
          synth.soundBankManager.soundBankList[0]
            .soundBank.samples[0].sampleRate
        );

        if (!effectsEnabled) {
          synth.setSystemParameter("gsDelayGain", 0, true)
          synth.setSystemParameter("chorusGain" , 0, true)
          synth.setSystemParameter("reverbGain" , 0, true)
          synth.setSystemParameter("effectsEnabled", true) // ← Updates channels
        }
        // @ts-expect-error sample_rate being undefined is fine
        smoothEndingAmount ??= sample_rate < 15000 ? 1 : 1.78;
        if (reverbGain < smoothEndingAmount) {
          synth.setSystemParameter("reverbGain" , reverbGain += .02, true)
          synth.setSystemParameter("chorusGain" , reverbGain, true)
          synth.setSystemParameter("gsDelayGain", reverbGain) // ← Updates channels
        }
      }
      if (!lastBytes) {
        seq.processTick()
        synth.process(left, right, 0, bufferSize)
        filledSamples += bufferSize;
      }

      if (progress) toFileTextRendering: {
        textRenderingIndex++
        if (!lastBytes) {
          if (textRenderingIndex % 100 !== 0) break toFileTextRendering;
        }

        if (doNotRepeat) break toFileTextRendering;
        setRenderedAmount(progress)
        progress.updateProgress(
          (progress.renderedAmount / progress.amountToRender) * 100,
          "percentageDone"
        )
      }

      if (lastBytes) return this.push(null);
      if (filledSamples >= sampleCount) lastBytes = true;

      const data = (
        isf32le
          ? getInterleavedFloat32Data(stereoChannels)
          : getData(stereoChannels)
      );
      // Clean up old data for both channels
      left.fill(0, 0, BUFFER_SIZE)
      right.fill(0, 0, BUFFER_SIZE)
      return this.push(data)
    }
  });
  log(DEBUG_LVL, `Created Readable for ${(!progress) ? "toStdout" : "toFile"}`)
  return readStream;
}
/** Server mode variant */
async function toStdout(obj: $_.toStdoutOptionsObject & {
  res: import("node:http").ServerResponse
}): Promise<$_.toServerArray | null> | never
/** Normal mode */
async function toStdout(
  obj: $_.toStdoutOptionsObject
): Promise<$_.toStdoutArray | null> | never
/**
 * Reads the generated samples from spessasynth_core
 * and spits them out to stdout
 * @param {Object}         toStdoutObjectParameters
 * @param {Number}         toStdoutObjectParameters.index        index of the song
 * @param {ResponseServer} [toStdoutObjectParameters.res]        optional ResponseServer
 * @param {module:typeDefinitions~toStdoutOptionsObject}  toStdoutObjectParameters.toStdoutOptionsObject
 * @throws {ReferenceError} if some required files are missing
 * @return {Promise<module:typeDefinitions~toStdoutArray>} toStdoutArray
 */
async function toStdout({
  index, res,
  options, options: { format = "" },
  spessasynthLogging
}: $_.toStdoutOptionsObject): Promise<$_.toStdoutArrayAll | null> | never {
  if (!options.midiFile || !options.soundfontFile) {
    throw new ReferenceError("Missing some required files")
  }
  log(INFO_LVL, "Started toStdout")

  const initSpessaSynthObj = await initSpessaSynth({
    index, ...options, spessasynthLogging
  });
  if (initSpessaSynthObj === null) return null;
  let {
    seq, synth, sampleCount, startFading
  }: $_.initSpessaSynthObj = initSpessaSynthObj;

  if (!res && !process.listenerCount("exit")) {
    addEvent({ eventType: "stdoutExit" })
    log(DEBUG_LVL, "Added event exit")
  }
  const { getData } = audioBuffer ??= await import("./wavFunctions.mts");
  const {
    promises: { finished },
    Readable
  } = stream ??= await import("node:stream");

  doneStreaming &&= false;
  let readStream = createReadable(Readable, {
    sampleCount,
    seq, synth,
    getData, isf32le: format === "f32le",
    hardStop: options.hardStop,
    loopFade: options.loopFade,
    loopFadeDuration: options.loopFadeDuration,
    loopFadeInterpolation: options.loopFadeInterpolation,
    startFading
  });

  let promisesOfPrograms: $_.promisesOfProgramsType = [];
  let pipingFunction = await formatManager({
    format, readStream, res,
    ...options,
    promisesOfPrograms
  });
  log(DEBUG_LVL, "Finished creating the stdout promise")
  return [
    pipingFunction,
    Promise.all([
      finished(readStream, { cleanup: true })
        .then(() => {
          doneStreaming = true;
          synth!
            .soundBankManager.soundBankList.splice(0)
          synth!.destroy()
          return [
            promisesOfPrograms, pipingFunction,
            sampleCount, readStream,
            seq, synth
          ] = [] as $_.blackHoleTuple;
        }),
      ...promisesOfPrograms // If there are any
    ])
  ];
}

/**
 * Reads the generated samples from spessasynth_core
 * and renders them to a wav file
 * @param {Object}      toFileObjectParameters
 * @param {Boolean}     toFileObjectParameters.spessasynthLogging      if it should print spessasynth's logs
 * @param {Boolean}     toFileObjectParameters.createNewFileNameAnyway if it's necessary to create a new file name
 * @param {Number}      toFileObjectParameters.index                   index of the song
 * @param {Object}      toFileObjectParameters.progressBuffers         progress shared buffers used by Progress class
 * @param {module:typeDefinitions~toFileOptionsObject} toFileObjectParameters.toFileOptionsObject
 * @param {Object} toFileObjectParameters.FO_CONSTANTS
 * @throws {ReferenceError} - if some required files are missing
 * @return {Promise<module:typeDefinitions~toFileArray>} array that contains the fileOutputs array and a promise
 */
async function toFile({
  spessasynthLogging,
  createNewFileNameAnyway, index,
  progressBuffers,
  options, options: {
    fileOutputs,
    fileOutputs: { length: foLength }
  },
  FO_CONSTANTS
}: $_.toFileObject): Promise<$_.toFileArray | null> | never {
  if (!options.midiFile || !options.soundfontFile || !foLength) {
    throw new ReferenceError("Missing some required files")
  }
  log(INFO_LVL, "Started toFile")
  const { WAV_INDEX, RAW_INDEX } = FO_CONSTANTS,
        hasf32le = fileOutputs[RAW_INDEX]?.endsWith(".f32le");
  const onlyFloat = (
    hasf32le &&
    !fileOutputs[WAV_INDEX] && foLength === 2
  );
  type maybe<T = unknown, B = 1> = B extends 1 ? T : T | undefined
  type tmpVars<T = unknown> = [
    Uint8Array | undefined,
    typeof import("./wavFunctions.mts").getWavHeader | undefined,
    typeof import("./wavFunctions.mts").getData,
    maybe<SpessaSynthSequencer, T>, maybe<SpessaSynthProcessor, T>,
    maybe<number, T>,               $_.initSpessaSynthObj["startFading"],
    BasicMIDI | undefined
  ]
  let stdoutHeader: tmpVars[0],
      getWavHeader: tmpVars[1],     getData:          tmpVars[2],
      seq:          tmpVars<1>[3],  synth:         tmpVars<1>[4],
      seqFloat:     tmpVars[3],     synthFloat:       tmpVars[4],
      sampleCount:  tmpVars<1>[5],  sampleCountFloat: tmpVars[5],
      startFading:  tmpVars[6],     midi:             tmpVars[7];
  const initSpessaSynthObjParam = {
    index, ...options,
    spessasynthLogging, isToFile: true
  };
  if (!onlyFloat) {
    const initSpessaSynthObj = await initSpessaSynth(initSpessaSynthObjParam);
    if (initSpessaSynthObj === null) return null;
    ({
      seq, synth, sampleCount, startFading, midi
    } = initSpessaSynthObj);
    ({
      getWavHeader, getData
    } = audioBuffer ??= await import("./wavFunctions.mts"))
  }
  if (hasf32le) {
    const initSpessaSynthObj = await initSpessaSynth(initSpessaSynthObjParam);
    if (initSpessaSynthObj === null) return null;
    ({
      seq: seqFloat,
      synth: synthFloat,
      sampleCount: sampleCountFloat,
      startFading
    } = initSpessaSynthObj);
  }

  const {
    promises: { finished },
    Readable
  } = stream ??= await import("node:stream");

  if (!onlyFloat) {
    stdoutHeader = getWavHeader!({
      length: sampleCount!, numChannels: 2
    }, options.sampleRate, {
      title: getFilename(options.midiFile),
      tracksAmount: midi!.tracks.length,
      timeDivision: midi!.timeDivision,
      tempoChanges: midi!.tempoChanges
    });
    log(DEBUG_LVL, "Created header file", "-", " ", stdoutHeader)
  }

  let readStream: false | $_.readStreamType = (
    !onlyFloat
    && createReadable(Readable, {
      sampleCount: sampleCount!,
      seq: seq!, synth: synth!,
      getData: getData!,
      index, progressBuffers,
      hardStop: options.hardStop,
      loopFade: options.loopFade,
      loopFadeDuration: options.loopFadeDuration,
      loopFadeInterpolation: options.loopFadeInterpolation,
      startFading
    })
  );
  let rawReadStream: false | $_.readStreamType = (
    hasf32le
    && createReadable(Readable, {
      sampleCount: sampleCountFloat!,
      seq: seqFloat!, synth: synthFloat!,
      getData: getData!, isf32le: hasf32le,
      index, progressBuffers,
      doNotRepeat: readStream && true,
      hardStop: options.hardStop,
      loopFade: options.loopFade,
      loopFadeDuration: options.loopFadeDuration,
      loopFadeInterpolation: options.loopFadeInterpolation,
      startFading
    })
  );
  let promisesOfPrograms: $_.promisesOfProgramsType = [],
      pipingFunctions: ($_.pipingFunctions.fileMode | undefined)[] = [];
  const addFunction = async (outFile?: string | FO_CONSTANTS): Promise<void> => {
    const isf32le = (outFile as string | undefined)?.endsWith(".f32le");
    pipingFunctions!.push(
      await formatManager({
        readStream:    isf32le ? undefined     : readStream as $_.readStreamType,
        rawReadStream: isf32le ? rawReadStream as $_.readStreamType :  undefined,
        ...options,
        createNewFileNameAnyway,
        stdoutHeader,
        promisesOfPrograms: promisesOfPrograms!,
        FO_CONSTANTS: !outFile ? FO_CONSTANTS : undefined,
        outFile: outFile as string | undefined ?? (
          outFile = {...FO_CONSTANTS},
          // @ts-expect-error
          delete outFile.WAV_INDEX,
          // @ts-expect-error
          delete outFile.RAW_INDEX,
          Object.values(outFile) as number[]
        )
      })
    )
  };
  if (fileOutputs[WAV_INDEX] !== undefined) {
    await addFunction(fileOutputs[WAV_INDEX])
  }
  if (fileOutputs[RAW_INDEX] !== undefined) {
    await addFunction(fileOutputs[RAW_INDEX])
  }
  for (let foIndex = 2; foIndex < foLength; ++foIndex) {
    if (fileOutputs[foIndex]) await addFunction()
  }

  const finishedOptions = { cleanup: true };
  return [
    fileOutputs,
    pipingFunctions,
    Promise.all([
      Promise.all([
        rawReadStream && finished(rawReadStream, finishedOptions),
        readStream    && finished(readStream,    finishedOptions)
      ])
        .then(() => {
          synth
            ?.soundBankManager?.soundBankList.splice(0)
          synthFloat
            ?.soundBankManager?.soundBankList.splice(0)
          synth?.destroy()
          synthFloat?.destroy()
          if (seq) seq.songs.length = 0;
          if (seqFloat) seqFloat.songs.length = 0;
          return [
            sampleCount, sampleCountFloat,
            stdoutHeader,
            readStream, rawReadStream,
            seq, synth,
            seqFloat, synthFloat,
            pipingFunctions, promisesOfPrograms
          ] = [] as $_.blackHoleTuple;
        }),
      ...promisesOfPrograms // if there are any
    ])
  ];
}
/**
 * A class that rappresents the toFile progress
 */
class Progress {
  /** Total count of songs available */
  public amountOfSongs: ConstructorParameters<typeof Progress>[0];

  /** Rendered amount of seconds as float */
  #renderedAmount: $_renderedAmount;

  /** Total amount of seconds to render */
  #amountToRender: $_amountToRender;

  /**
    Basically {@link $_.progressBuffersIntfc.renderedAmount} but
    as a float percentage
  */
  #percentageDone: $_percentageDone;

  /**
    A normal Date class that
    could be used inside {@link Progress.updateProgress}
  */
  #date?: Date;

  /** song's index */
  #index: ConstructorParameters<typeof Progress>[1];

  /**
    Start amount of characters to remove from the time format,
    used inside {@link Progress.updateProgress}
  */
  #removeAmount: $_removeAmount;

  /** Seconds: in seconds or milliseconds? */
  readonly #toSecondsN:  $_toSecondsN  = PlainTime ? 1 : 1000;

  /** Hours: in seconds or milliseconds? */
  readonly #hourN:       $_hourN       = PlainTime ? 3600 : 3600000;

  /** Amount to remove without hours */
  readonly #hourLessYes: $_hourLessYes = PlainTime ? 3 : 14;

  /** Amount to remove with hours included */
  readonly #hourLessNo:  $_hourLessNo  = PlainTime ? 0 : 11;

  /** Creates a partial or complete Progress class */
  constructor(
    amountOfSongs: number | undefined, index: number | undefined,
    {amountToRender, renderedAmount, percentageDone}: $_.progressBuffersIntfc
  ) {
    if (amountOfSongs !== undefined && index !== undefined) {
      throw new Error("amountOfSongs and index shouldn't be defined together")
    } else if (amountOfSongs === undefined && index === undefined) {
      throw new ReferenceError("Neither amountOfSongs or index were defined")
    }
    if (!Number.isInteger(index) && index !== undefined) {
      throw new TypeError("index must be an integer or undefined")
    }
    if (!Number.isInteger(amountOfSongs) && amountOfSongs !== undefined) {
      throw new TypeError("amountToRender must be an integer or undefined")
    }
    this.#index = index;
    this.amountOfSongs = amountOfSongs;

    this.#amountToRender = new Float32Array(amountToRender);
    this.#renderedAmount = new Float32Array(renderedAmount);
    this.#percentageDone = new Float32Array(percentageDone);
    if (!PlainTime) this.#date = new Date(0);
  }
  /** Do the sum of all numbers in the array */
  #sum(array: Float32Array): number | never {
    if (!this.amountOfSongs) {
      throw new TypeError("amountOfSongs is needed to do the sum of all")
    }
    let sumOfAll = 0;
    for (let i = 0; i <= this.amountOfSongs; ++i) {
      const number = array[i];
      if (number) sumOfAll += number;
    }
    return sumOfAll;
  }
  /**
   * Gives the percentage done only
   * if it has the necessary informations
   */
  get percentageText(): string | never {
    if (this.#index !== undefined) {
      throw new TypeError("percentageText must only be used in the main thread")
    }
    return yellow + (
      this.#sum(this.#percentageDone).toFixed(2)
    ) + normal + "%";
  }
  /**
   * Gives the amount of minutes rendered
   * alongside the total to do only if it has the necessary informations
   */
  get minutesRenderedText(): string | never {
    if (this.#index !== undefined) {
      throw new TypeError("minutesRenderedText must only be used in the main thread")
    }

    this.#removeAmount ??= (
      (this.#amountToRender[0] * this.#toSecondsN) < this.#hourN
        ? this.#hourLessYes
        : this.#hourLessNo
    );
    const renderedAmountNumber = (
      Math.floor(
        this.#sum(this.#renderedAmount)! * 100
      ) / 100 * this.#toSecondsN
    );
    if (PlainTime) return (
      magenta
        // Gets the ISO time format
        + PlainTime.add(fromDuration!(`PT${renderedAmountNumber}S`))
            .toString().substring(this.#removeAmount)
      + `${normal} / ${brightMagenta}`

        + PlainTime.add(
            fromDuration!(`PT${this.#amountToRender[0].toFixed(3)}S`)
          )
            .toString().substring(this.#removeAmount)
      + `${normal} | `
    );

    return (
      magenta
        // Gets the full ISO format and keeps the time part
        + (this.#date!.setTime(renderedAmountNumber), this.#date)!
            .toISOString().substring(this.#removeAmount, 23)
      + `${normal} / ${brightMagenta}`

        + (this.#date!.setTime(this.#amountToRender[0] * 1000), this.#date)!
            .toISOString().substring(this.#removeAmount, 23)
      + `${normal} | `
    );
  }
  /**
   * Updates the progress number of renderedAmount
   * by the provided index passed to the constructor
   * @param {Number} newNumber new value to replace with
   * @param {String} typeOfArray type of array to update
   * @throws {TypeError} - if trying to update with a full shared array
   */
  updateProgress(newNumber: number, typeOfArray = "renderedAmount"): void | never {
    if (this.#index === undefined) {
      throw new TypeError("song's index is required to update the progress")
    }

    switch (typeOfArray) {
      case "renderedAmount":
        this.#renderedAmount[this.#index] = newNumber;
        break;
      case "percentageDone":
        this.#percentageDone[this.#index] = newNumber;
        break;
    }
  }
  /** Adds to amountToRender */
  addToAmountToRender(newNumber: number): void {
    this.#amountToRender[0] += newNumber;
  }
  /** Gives the amount of minutes to render */
  get amountToRender(): number | 0 {
    return this.#amountToRender[0];
  }
  /** Gives the amount of minutes rendered of a song */
  get renderedAmount(): number | never {
    if (this.#index === undefined) {
      throw new TypeError("song's index is required to get the rendered amount")
    }
    return this.#renderedAmount[this.#index];
  }
}
/**
 * Reads the generated samples from spessasynth_core
 * and plays them using mpv
 */
async function startPlayer(
  Options: $_OptionsClassValue, spessasynthLogging: $_.spessasynthLoggingIntfc,
  loadingAnimation?: loadingAnimationProcType, isVerboseLevelSet?: boolean
): Promise<never> {
  const {
    sampleRate, format,
    songIndex, daemon: daemonMode
  } = Options.all;
  const isPCM = (
    format === "pcm"   ||
    format === "f32le" || format === "s16le"
  );
  const getWavHeader = (
    !isPCM && (await import("./wavFunctions.mts")).getWavHeader
  );
  const { spawn }        = child_process ??= await import("node:child_process"),
        { createServer } = await import("node:http");

  let relistenFunction: () => void,
      closing: boolean, mpv: ChildProcess,
      port = 3000, failedAttempts = 0;
  const server = createServer(),
        listOfURLs = [],
        promisesOfPrograms: $_.promisesOfProgramsType = [];

  process.on("SIGUSR1", () => {
    closing = true; mpv?.kill()

    server.close((): void | never => {
      if (process.platform === "win32") {
        return spawn(
          process.argv0, process.argv.slice(1),
          { stdio: "inherit", detached: true }
        )
          .on("spawn", process.exit)
          .unref();
      }
      process.execve?.(
        process.argv[0], process.argv
      )
      throw new Error("execve doesn't exists")
    })
  })
  server.on("error", ({code, errno, message}: NodeJS.ErrnoException) => {
    if (code !== "EADDRINUSE") {
      console.error(formatStrings.errorText, message)
      process.exit(errno)
    }
    if (failedAttempts++ > 50) {
      console.error(formatStrings.errorText,
        "Failed to open the server too many times, quitting..."
      )
      process.exit(errno)
    }

    log(WARNING_LVL,
      `[Server]: port ${port++} already in use, trying another one...`
    )
    setTimeout(
      relistenFunction ??= () => {
        server.listen({ host: "localhost", port })
      }, 200
    )
  })
  server.on("request", async (req, res): Promise<void | never> => {
    const fullUrl = new URL(req.url as string, `http://localhost:${port}`);
    const index = fullUrl.searchParams.get("index");

    // Handles other types of requests
    switch (fullUrl.pathname) {
      case "/song-amount":
        res.end(`${Options.amountOfSongs}`)
        return
      case "/song-index-range":
        res.end(`0-${Options.amountOfSongs - 1}`)
        return

      default:
        if (index === null) {
          res.end()
          return
        }
    }
    promisesOfPrograms.length &&= 0;
    const realIndex = Number(index),
          options = Options.getOptionsOfSong(realIndex);
    const arrayValue = await initSpessaSynth({
      index: realIndex, ...options,
      onlySampleCount: true,
      spessasynthLogging
    });
    if (arrayValue === null) {
      res.statusCode = 204;
      res.flushHeaders()
      res.end()
      return
    }
    const [length, midi] = arrayValue;

    let [rangeStart, rangeEnd]: string[] | number[] | "" = (
      // Skip "bytes=" and get the numbers
      // if it's possible to do so
      req.headers.range
        ?.slice(6).split("-") ?? ""
    );
    rangeStart = Number(rangeStart);
    //    In case it's not specified ↓
    rangeEnd   = Number(rangeEnd || "_");
    const specificRange = (
      !Number.isNaN(rangeEnd) || rangeStart > 0
    );
    let destination, header: Uint8Array | undefined;
    destination = await prepareDestination({
      ...options, isPCM, res, mpv, length, midi,
      getWavHeader, promisesOfPrograms, specificRange
    }, false);
    if (Array.isArray(destination)) {
      [destination, header] = destination;
    }

    const toStdoutValue = await toStdout({
      index: realIndex,
      options, res, spessasynthLogging
    });
    if (toStdoutValue === null) return;
    const [ func, readStreamPromise ] = toStdoutValue;

    type cpwns = ChildProcessWithoutNullStreams
    let stream = (
      (destination as cpwns)?.stdin
        ? func?.((destination as cpwns)?.stdin, true)
        : func?.(destination as typeof res, true, specificRange)
    );
    if (!specificRange) {
      await readStreamPromise
      await Promise.all(promisesOfPrograms)

      res.end()
      return
    }

    // Managing Range request
    let bytesWritten = 0, bytesDone = 0;
    const amountOfBytesToWrite = rangeEnd - rangeStart;
    stream = stream ?? (destination as cpwns)?.stdout;

    // Maybe manage the header
    // if it exists
    if (header) headerWriteBlock: {
      const headerLength = header.length;
      if (rangeStart > headerLength) break headerWriteBlock;

      const actualHeader = header.subarray(rangeStart, rangeEnd);
      bytesWritten += actualHeader.length;
      res.write(actualHeader)
      if (bytesWritten >= amountOfBytesToWrite) { res.end(); return }
    }

    let beyondRangeStart: boolean, startBytes: number;
    // If it goes beyond the header
    stream.on("data", (data: Uint8Array) => {
      // Skip until rangeStart is reached or it's equal
      if (!beyondRangeStart &&
          (bytesDone += data.length) < rangeStart) return;
      beyondRangeStart ||= true;

      // Inside range
      const endBytes = amountOfBytesToWrite - bytesWritten;
      const dataToWrite = data.subarray(
        startBytes ?? (startBytes = 0, rangeStart),
        endBytes
      );
      bytesWritten += dataToWrite.length;
      res.write(dataToWrite)

      if (bytesWritten >= amountOfBytesToWrite) {
        stream.removeAllListeners("data")
        res.end()
      }
    })
  })
  await new Promise(resolve => {
    server.listen({ host: "localhost", port })
      .on("listening", resolve)
  })
  const amountOfSongs = Options.amountOfSongs;
  if (daemonMode) {
    loadingAnimation?.kill()
    if (!isVerboseLevelSet) console.error(
      formatStrings.grayedOutText,
      "Started server on port " + port + "\n"
      + "Available indexes: " + (
        amountOfSongs === 1
          ? "0" : "0-"+(amountOfSongs-1)
      )
    )
    log(INFO_LVL,
      "Started server on port " + port, "-",
      "Available indexes: " + (
        amountOfSongs === 1
          ? "0" : "0-"+(amountOfSongs-1)
      )
    )
    process.on("SIGINT",  () => process.exit(130))
    if (process.argv0 === "node") {
      process.on("SIGTERM", () => {
        // Needed otherwise it messes up terminal input/output
        // (see _stty echo_ and _stty icrnl_)
        fs.close(0); fs.close(1); fs.close(2)
        process.exit()
      })
    }

    await new Promise(resolve => server.on("close", resolve))
    process.exit()
  }
  const baseUrl = `http://localhost:${port}/song`;
  for (let i = 0; i < amountOfSongs; ++i) {
    const filename = encodeURI(
      getFilename(Options.getSongName(i))
        .replaceAll(" ", "_")
    );
    listOfURLs.push(`${baseUrl}?index=${i}&name=${filename}`)
  }

  const isPcm = (
    format === "f32le"
    || format === "pcm" || format === "s16le"
  );
  const mpvArgs = [
    "-ytdl=no", // so that it doesn't retry twice
    "--prefetch-playlist=yes",
    ...listOfURLs
  ];
  // Hides Content-Length mismatch error
  if (!isPcm && format !== "wave") mpvArgs.push("--msg-level=ffmpeg=fatal")
  if (isPCM) mpvArgs.push(
    "--demuxer=rawaudio",
    "--demuxer-rawaudio-format="+(format === "f32le" ? "floatle" : "s16le"),
    "--demuxer-rawaudio-rate="+(sampleRate ?? 48000),
    "--demuxer-rawaudio-channels=2"
  )
  if (songIndex) mpvArgs.push(`--playlist-start=${songIndex}`)

  mpv = spawn("mpv", mpvArgs, { stdio: "inherit" });
  mpv.once("spawn", () => loadingAnimation?.kill())

  await new Promise((resolve, reject) => {
    mpv.once("exit", (code, signal) => {
      switch (code) {
        case 0:
        case 4:
        case code === null && signal === "SIGINT" && code:
          resolve(code)
          break;

        case 2:
        default:
          reject([code, signal])
      }
    })
  })
    // Required because otherwise it can't exit
    .then(exitCode => !closing && process.exit(exitCode as number | null))
    .catch(async ([code, signal]) => {
      const errno = (code === null)
        ? (await import("node:util")).convertProcessSignalToExitCode(signal)
        : code;
      console.error(
        formatStrings.errorText,
        `mpv exited with ${errno}/${signal}`
      )
      process.exit(errno)
    })
  console.error(formatStrings.errorText, "How did you get here?")
  process.exit(1)
}
/** Server mode */
async function prepareDestination(
  obj: $_.prepDestServerObjParam, isStdout: false
): Promise<$_.prepareDestinationReturnValue.server>
/** Stdout mode */
async function prepareDestination(
  obj: $_.prepDestStdoutObjParam, isStdout: true
): Promise<$_.prepareDestinationReturnValue.stdout>
/**
 * Prepares the destination for stdout and player modes,
 * while also maybe managing needed child processes
 * @param {Object}         obj
 * @param {Boolean}        obj.isVerboseLevelSet           if logging is explicitly enabled
 * @param {ChildProcess}   [obj.mpv]                       child process of mpv
 * @param {BasicMIDI}      obj.midi                        midi file used in the header
 * @param {ChildProcess}   obj.loadingAnimation            script that prints the loading animation
 * @param {Number}         obj.length                      length of the song in samples
 * @param {Number[]}       obj.lengthOfFiles               same as before but multiples ones
 * @param {Promise[]}      obj.promisesOfPrograms          list of promises for programs when they exit
 * @param {Boolean}        obj.specificRange               if it's a range http header to handle
 * @param {Boolean}        isStdout                        if it's stdout mode or player/daemon mode
 * @return {Readable} the destination, where all the data must go
 * @throws {UnwantedNonZeroError} if ffmpeg exits with a non-zero status code
 */
async function prepareDestination(
  {
    isVerboseLevelSet, isPCM, res, mpv, midi,
    loadingAnimation, loadingAnimationCleanupFunc,
    dryRun, length, lengthOfFiles,
    getWavHeader, midiFile,
    sampleRate, format,
    promisesOfPrograms,
    effects, specificRange
  }: $_.prepareDestinationObjParam, isStdout: boolean
): Promise<$_.prepareDestinationReturnValue.all> | never {
  let effectsProcess:   ChildProcessWithoutNullStreams | undefined,
      converterProcess: ChildProcessWithoutNullStreams | undefined,
      fatalErrors:      string[],
      dryRunStream:     ReturnType<typeof fs.createWriteStream> | undefined;
  if (isStdout) {
    if (effects) {
      throw new TypeError("effects property was passed in stdout mode")
    }
    dryRunStream = (
      dryRun &&
      fs.createWriteStream(dryRun,
        {fd: fs.openSync(dryRun, "r+")}
      )
    );
  }

  let stdoutHeader:            Uint8Array | undefined,
      transferEncodingHandler: ((data: Buffer) => void) | undefined;
  const needsConvertion = (
    format === "mp3" || format === "opus"
    || format === "flac"
  );

  // Maybe create the header
  if (!isPCM) {
    const sumOfLengths = (
      isStdout
        ? (index: number, previous: number) => index + previous
        : undefined
    );
    const wavMetadata = Object.create(null,
      // Just to create at least one ICMT INFO chunk
      { _: {value: null, enumerable: true, configurable: true} }
    );
    if (midiFile) {
      delete wavMetadata._;
      wavMetadata.title = getFilename(midiFile);
      wavMetadata.tracksAmount = midi!.tracks.length;
      wavMetadata.tempoChanges = midi!.tempoChanges;
      wavMetadata.timeDivision = midi!.timeDivision;
    }

    type realGetWavHeader = Exclude<typeof getWavHeader, false>
    stdoutHeader = (getWavHeader as realGetWavHeader)(
      {
        length: (
          isStdout
            ? lengthOfFiles!.reduce(sumOfLengths!, 0)
            : length!
        ),
        numChannels: 2
      }, sampleRate ?? 48000, wavMetadata
    );
  }
  // server only callback
  if (!isStdout && (needsConvertion || effects) && !specificRange) {
    // Necessary because otherwise the runtime
    // doesn't write the length in hex before the data
    // (HTTP 1.1 transfer-encoding requirement)
    transferEncodingHandler = data => {
      if (res!.writableEnded) return;
      res!.write(data)
    }
  }

  if (needsConvertion) {
    const { spawn } = child_process ??= await import("node:child_process");
    converterProcess = spawn("ffmpeg",
      ffmpegArgs()[format],
      {
        stdio: [
          "pipe",
          (!isStdout && "pipe" || dryRunStream) ?? process.stdout,
          "pipe"
        ], windowsHide: true
      }
    ) as ChildProcessWithoutNullStreams;
    log(DEBUG_LVL,
      "Spawned ffmpeg with", "-",
      "  " + (converterProcess.spawnargs.splice(0, 1), converterProcess.spawnargs)
        .join(" ")
    )
    // server only callback
    if (!isStdout && !specificRange) {
      converterProcess.stdout.on("data", transferEncodingHandler!)
    }
    converterProcess.stderr.on("data", data => {
      (fatalErrors ??= []).push(data.toString())
    })
    promisesOfPrograms.push(
      new Promise<void>((resolve) => {
        converterProcess!.once("exit", (exitCode: number): void | never => {
          if (!exitCode) {
            log(DEBUG_LVL, "Ffmpeg exited")
            return resolve();
          }
          ffmpegExitHandler.call({ stderr: fatalErrors }, exitCode)
        })
      })
    )
  }
  // Cleans up "Starting..." message if needed
  if (isStdout && !isVerboseLevelSet) {
    process.removeListener("exit", loadingAnimationCleanupFunc!)
    loadingAnimation?.kill()
    process.stderr.write("\x1b[K")
  }
  // If it needs effects
  if (effects) {
    [effectsProcess] = await applyExternalEffects({
      program: "sox",
      stdoutHeader,
      stdout: converterProcess?.stdin ?? dryRunStream ?? "pipe",
      rawMode: (
        isPCM
          ? format !== "pcm" && format?.substring(0, 3) as "s16" || "s16"
          : false
      ), promisesOfPrograms, effects,
      addErrorEventToDest: (
        (dest: ChildProcessWithoutNullStreams["stdin"]) => (
          dest.on("error", () => mpv?.kill())
        )
      )
    });
    // server only callback
    if (!converterProcess && !specificRange) {
      effectsProcess.stdout.on("data", transferEncodingHandler!)
    }
    log(INFO_LVL, "Done setting up SoX")
  } else if (needsConvertion) {
    // Or just a conversion/normal processing
    converterProcess!.stdin.write(stdoutHeader)
  }
  if (!isPCM) log(DEBUG_LVL,
    "Created header file", "-", " ", stdoutHeader!
  )

  let destination: (
    | $_.prepareDestinationReturnValue.all
    | $_.whereToConnectType | undefined
  );
  if (specificRange) destination = (
    // Sox or Ffmpeg
    converterProcess ?? effectsProcess
  );
  destination ??= (
    effectsProcess?.stdin      // Sox or
    ?? converterProcess?.stdin // Ffmpeg or
  );
  if (isStdout) {
    destination ??= (
      // dryRun/stdout
      !isPCM && (dryRunStream ?? process.stdout).write(stdoutHeader!),
      dryRunStream ?? process.stdout
    );
  } else {
    // ServerResponse
    destination ??= !specificRange ? (
      !isPCM && res!.write(stdoutHeader), res
    ) : [res!, stdoutHeader];
  }
  return (
    isStdout
      ? [dryRunStream, stdoutHeader, converterProcess, destination as $_.whereToConnectType]
      : destination as $_.prepareDestinationReturnValue.server
  );
}

export {
  ffmpegArgs,
  initSpessaSynth,
  applyExternalEffects,
  addEvent, toStdout,
  toFile, Progress,
  startPlayer, prepareDestination
}


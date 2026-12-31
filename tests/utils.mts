import { globSync } from "node:fs"
import { parse, join } from "node:path"
import "../utils/colors.mts"

export const grayedOutText = gray+"%s"+normal;

interface globs<T extends string[] = string[]> {
  midis: T, soundfonts: T
}
interface globsWithExts {
  midis: [...globs["midis"]],
  soundfonts: [...globs["soundfonts"]]
}

let globs:           globs         | undefined,
    globsWithExts:   globsWithExts | undefined,
    manualMidi:      string        | undefined,
    manualSoundfont: string        | undefined;
if (!process.argv.includes("-h")) {
  globs = {
    midis: globSync("*.mid"),
    soundfonts: globSync("*.sf2")
  };
  // In case it finds nothing, it just quits
  if (!globs.midis.length || !globs.soundfonts.length) {
    const midisOrSoundfontsEmpty = (
      !globs.midis.length ? "globs.midis" : "globs.soundfonts"
    );
    throw new ReferenceError(
      `empty glob list detected (${midisOrSoundfontsEmpty})`
    )
  }
  globsWithExts = {
    midis: [...globs.midis],
    soundfonts: [...globs.soundfonts]
  };
  // Removes extensions for each filename found
  globsWithExts.midis
    .forEach((e, i, a) => a[i] = join(parse(e).dir, parse(e).name))
  globsWithExts.soundfonts
    .forEach((e, i, a) => a[i] = join(parse(e).dir, parse(e).name))

  manualMidi = globs.midis.filter(i => (
    globsWithExts!.soundfonts.find(i2 => (
      join(parse(i).dir, parse(i).name) === i2
    ))
  ))[0];
  if (!manualMidi) throw new TypeError("manualMidi is empty")

  manualSoundfont = globs.soundfonts.filter(i => (
    globsWithExts!.midis.find(i2 => (
      join(parse(i).dir, parse(i).name) === i2
    ))
  ))[0];
  if (!manualSoundfont) throw new TypeError("manualSoundfont is empty")

  // Exclude manualMidi and manualSoundfont
  globs.midis = globs.midis.filter(i => i !== manualMidi);
  globs.soundfonts = globs.soundfonts.filter(i => i !== manualSoundfont);
}

function addOptionalArgumentsToStdout<T extends string[]>(args: T): T {
  if (process.argv.includes("-idx")) args.push("-idx", "1")
  // Confirmation
  if (process.argv.includes("-a"))   args.push("-a")
  if (process.argv.includes("-tbl"))  args.push("-tbl")
  // Format
  if (process.argv.includes("-f"))   args.push("-f", "flac")
  // SoX reverb effect
  if (process.argv.includes("-rvb")) args.push("-rvb", "20")
  // Looping
  if (process.argv.includes("-l"))   args.push("-l", "1")
  // Loop fading
  if (process.argv.includes("-lF"))  args.push("-lF")
  // Loop fading start
  if (process.argv.includes("-lFs")) args.push("-lFs", "3")
  // Loop fading duration
  if (process.argv.includes("-lFd")) args.push("-lFd", "6")
  // Loop fading interpolation
  if (process.argv.includes("-lFi")) args.push("-lFi", "2")
  return args;
}
function addOptionalArgumentsToFile<T extends string[]>(args: T): T {
  if (process.argv.includes("-fo")) args.push(
    "out.flac", "out.mp3", "out.opus",
    "out.pcm"
  )
  if (process.argv.includes("-idx")) args.push("-idx", "1")
  // Confirmation
  if (process.argv.includes("-a"))   args.push("-a")
  if (process.argv.includes("-tbl"))  args.push("-tbl")
  // Progress options
  if (process.argv.includes("-U"))   args.push("-U")
  if (process.argv.includes("-d"))   args.push("-d", "1000")
  if (process.argv.includes("-np"))  args.push("-np")
  // SoX reverb effect
  if (process.argv.includes("-rvb")) args.push("-rvb", "20")
  // Looping
  if (process.argv.includes("-l"))   args.push("-l", "1")
  // Loop fading
  if (process.argv.includes("-lF"))  args.push("-lF")
  // Loop fading start
  if (process.argv.includes("-lFs")) args.push("-lFs", "3")
  // Loop fading duration
  if (process.argv.includes("-lFd")) args.push("-lFd", "6")
  // Loop fading interpolation
  if (process.argv.includes("-lFi")) args.push("-lFi", "2")
  // Threads count
  if (process.argv.includes("-T"))   args.push("-T", "4")
  return args;
}
function addOptionalCliArguments<T extends string[]>(args: T): T {
  // toStdout
  if (process.argv.includes("-"))   args.unshift("-")
  // fileOutputs
  if (process.argv.includes("-fo")) args.unshift(
    "out.wav",
    "out.flac", "out.mp3", "out.opus",
    "out.pcm"
  )
  // logFilePath
  if (process.argv.includes("-lf")) args.push("-lf")
  return args;
}
function generalCliArguments<T extends string>(mode?: T) {
  switch (mode) {
    case "stdout":
    case "toFile":
      return ["--verbose", "--dry-run"];

    default:
      return [
        "-f", "flac",             // format
        "--dry-run",              // Only test
        "--no-progress",
        "--daemon",
        "--song-index", "1",      // Skips to the index
        "--progress-delay", "75", // How fast it renders progress
        "--show-usage",           // RAM usage and CPU time
        "--table", "false",       // Plain files object
        "--confirm",              // confirmation
        "--max-threads", "4",     // threads to use for toFile
        "--loop-fade",            // adds 1 loop on top of loop but only has a fade
        "--verbose"               // verboseLevel, must be the last
      ];
  }
}
const perSongCliArguments = [
  "-r", "48000",  // sampleRate
  "-l", "1",      // loopAmount
  "-vol", "1",    // volume
  "-ls", "1",     // loopStart
  "-le", "40",    // loopEnd
  "-lFs", "3",    // loopFadeStart
  "-lFd", "6",    // loopFadeDuration
  "-lFi", "2",    // loopFadeInterpolation
  "-dvol", "2",   // drumsVolume
  "-cvol", "2,3", // channelVolume
  "-nose"         // hardStop
];

const indexOfE =   process.argv.indexOf("-e"),   // effects
      indexOfRvb = process.argv.indexOf("-rvb"); // reverbVolume
// Adds them in order like it was provided
if (indexOfE !== -1 && indexOfRvb !== -1) {
  let direction: 0 | 1;

  if (indexOfE < indexOfRvb) {
    direction = 0;
    perSongCliArguments.push("-e", "reverb")
  } else {
    direction = 1;
    perSongCliArguments.push("-rvb", "20")
  }
  if (direction) {
    perSongCliArguments.push("-e", "reverb")
  } else perSongCliArguments.push("-rvb", "20")
}
// In case there's only one of them
if (indexOfE !== -1 && indexOfRvb === -1) {
  perSongCliArguments.push("-e", "reverb")
}
if (indexOfRvb !== -1 && indexOfE === -1) {
  perSongCliArguments.push("-rvb", "20")
}

export {
  globs,
  manualMidi, manualSoundfont,
  addOptionalArgumentsToStdout, addOptionalArgumentsToFile,
  addOptionalCliArguments,
  generalCliArguments, perSongCliArguments
}


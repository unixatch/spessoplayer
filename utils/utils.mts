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
 * @module utils/utils
 */

import { MainOptions, EffectsOptions } from "./classes.mts"
import Mixin from "./basic_additions.mts"
import "./colors.mts"
import type { extLessFiles } from "../types/cli.mts"
import type {
  gettingAsyncSetTimeout, dryRunType,
  _dynamicOptionsObject, perSongOptions, allOptions,
  UnwantedNonZeroErrorExtras, groupsChecked, Writeable
} from "../types/utils/utils.mts"

export const sep = process.platform === "win32" ? "\\" : "/";

/**
 * Clears lines from the last line up
 * @param {Number} lineY - line before the cursor in negative
 * @throws {TypeError}   - if it's not a valid number
 * @example
 * // Clears only the last line
 * clearLastLines(-1)
 */
function clearLastLines(lineY: number): void | never {
  if (typeof lineY !== "number" || Number.isNaN(lineY)) {
    throw new TypeError("Didn't give a valid number")
  }
  const absoluteNumber = Math.abs(lineY);
  const upNLines = `\x1b[${absoluteNumber}F`,
        clearScreenDown = "\x1b[0J";

  process.stdout.write(upNLines + clearScreenDown)
}
/**
 * Gets the filename with/without extension
 * @param {String}  path              path to parse
 * @param {Boolean} extensionIncluded if it should keep the extension
 * @return {String} basename
 */
function getFilename(path: string, extensionIncluded?: boolean): string {
  const afterLastSlashIndex = path.lastIndexOf(sep) + 1,
        extStart            = path.lastIndexOf(".");

  return path.substring(
    afterLastSlashIndex,
    //    no ext  ↓       ↓ not a hidden file ↓
    extStart !== -1 && extStart !== afterLastSlashIndex
    && !extensionIncluded
    // Relative paths should not be included
    && !(path.startsWith("."+sep) || path.startsWith(".."+sep))
      ? extStart : undefined
  );
}
/**
 * Gets the dirname of a path
 * @return {String} dirname
 */
function getDirname(path: string): string {
  let dirname: string | undefined;
  const lastSlashIndex = path.lastIndexOf(sep);

  // Root only
  if (lastSlashIndex ===  0) dirname = sep;
  // Doesn't exist
  if (lastSlashIndex === -1) dirname = "";
  return dirname ?? path.substring(0, lastSlashIndex);
}
export const debugMaxLevel = 4;
const debugLevels = Array(debugMaxLevel).keys();
export const {
  0: ERROR_LVL, 1: WARNING_LVL,
  2: INFO_LVL,  3: DEBUG_LVL
} = [...debugLevels];
const LVL_TEXTS = {
  [ERROR_LVL]: "ERROR", [WARNING_LVL]: "WARNING",
  [INFO_LVL]: "INFO",   [DEBUG_LVL]: "DEBUG"
};
const debugLevelSpesso = Number(process.env["DEBUG_LEVEL_SPESSO"]),
      debugFileSpesso  = process.env["DEBUG_FILE_SPESSO"];
const logMessageColors: { [key: string | number]: string } = {
  0: normalRed, 1: normalYellow,
  2: dimGray,   3: dimGray
};
// Temporal API methods if it exists
let nowInstant:   typeof Temporal.Now.instant | undefined,
    fromInstant:  Temporal.InstantConstructor["from"]  | undefined,
    fromDuration: Temporal.DurationConstructor["from"] | undefined,
    PlainTimeConstructor: Temporal.PlainTimeConstructor | undefined;
if (typeof Temporal !== "undefined") ({
  Now:      { instant: nowInstant },
  Instant:  { from: fromInstant   },
  Duration: { from: fromDuration  }, PlainTime: PlainTimeConstructor
} = Temporal);
const PlainTime = PlainTimeConstructor && new PlainTimeConstructor();
export { nowInstant, fromInstant, fromDuration, PlainTime }
/**
 * Logger
 * @example
 *   // 2026-01-01T00:01:01.000Z [100 ms] {INFO_LVL} normal log
 *   log(INFO_LVL, "normal log")
 * @example
 *   // same format like before but with a space
 *   // in the middle of the 2 strings
 *   log(DEBUG_LVL, "log with", "multiple strings")
 * @example
 *   // 2026-01-01T00:01:01.000Z [100 ms] {INFO_LVL} log with
 *   // 2026-01-01T00:01:01.000Z [100 ms] {INFO_LVL} multiple lines
 *   log(WARNING_LVL, "log with", "-", "multiple lines")
 */
function log(
  this: { verboseLevel?: number, logFilePath?: string } | void,
  level: number, ...messages: Array<string | Uint8Array | number>
): void {
  // Time/date
  const time = performance.now().toFixed(2);
  let date = nowInstant?.().toString();
  date ??= new Date().toISOString();

  // Find verboseLevel & logFilePath
  const logOptions = this?.verboseLevel ? this : Options;
  const verboseLevel = (
    logOptions === Options
      ? (logOptions as typeof Options).getValue<"verboseLevel">("verboseLevel")
      : (logOptions as typeof this   )!.verboseLevel
  );
  const logFilePath = (
    logOptions === Options
      ? (logOptions as typeof Options).getValue<"logFilePath">("logFilePath")
      : (logOptions as typeof this   )!.logFilePath
  );

  // If it should print
  if (Number.isNaN(debugLevelSpesso)
      && verboseLevel === undefined) return;
  if (debugLevelSpesso < level || verboseLevel! < level) return;

  // Start of the log message
  const message = [
    (this === logOptions ? "\r" : "") + brightMagenta + date + normal,
    "["+normalYellow+time+" ms"+normal+"]",
    "{"+gray+LVL_TEXTS[level]+normal+"}"
  ];
  if (messages[0] === "Finished printing to stdout") message.unshift("\n")

  // Adds color to user's provided message
  if (messages.includes("-")) {
    const length = messages.length;
    for (let i = 0; i < length; ++i) {
      const needsANewLog = messages[i] === "-";

      if (i > 0 && needsANewLog) message.push(
        "\n"+message[0], message[1], message[2]
      )
      message.push(
        logMessageColors[level]
        + messages[needsANewLog ? ++i : i]
        + normal
      )
    }
  } else {
    message.push(
      logMessageColors[level]
      + messages.join(" ") + normal
    )
  }
  console.error(...message)

  const path = debugFileSpesso || logFilePath;
  if (!path) return;

  // Log to file section
  const messageLength = message.length;

  for (let i = 0; i < messageLength; ++i) {
    const stringToClean = message[i],
          strLength = stringToClean.length;

    // Tries to cleanup the message string
    let cleanString = stringToClean;
    for (let i = 0; i < strLength; ++i) {
      const start = cleanString.indexOf("\x1b");
      if (start === -1) break;

      const end = cleanString.indexOf("m", start);
      if (end === -1) {
        throw new Error(`Unexpected escape sequence found: ${
          cleanString.substring(start).replaceAll("\x1b", "\\x1b")
        }`)
      }

      cleanString = cleanString.replaceAll(
        cleanString.substring(start, end+1), ""
      )
    }
    message[i] = cleanString;
  }
  message.push("\n")
  fs.appendFileSync(path, message.join(" "))
}
export const formatStrings = {
  errorText: red+"%s"+normal,
  warningText: yellow+"%s"+normal,
  grayedOutText: gray+"%s"+normal,
  failedCliParamWithArg: `${normalRed}%s ${underline+bold}%s${normal+normalRed} %s${normal}`,
  failedCliParam: `${normalRed}%s${normal}`
};
/**
 * Returns a new path with a new number (adds 1) at the end of the filename
 * if necessary otherwise it returns the given path
 * @param {String} path - The path to parse and modify if needed
 * @param {Boolean} createAnyway - If it should
 * @example
 * // It'll return out1.wav
 *    newFileName("out.wav")
 * @example
 * // It'll return out2.wav
 *    newFileName("out1.wav")
 * @returns {String} The path, modified or not
 */
function newFileName(path: string, createAnyway = false): string {
  if (!fs.existsSync(path ?? "") && !createAnyway) return path;

  const LIMIT = 900;
  const randomCharCode = () => {
    const randomInteger = Math.floor(Math.random() * LIMIT);

    switch (randomInteger) {
      case randomInteger < 33 && randomInteger:
      //     ↑ whitespace characters ↑
      case 34:  // "
      case 37:  // %
      case 42:  // *
      case 44:  // ,
      case 46:  // .
      case 47:  // /
      case 58:  // :
      case 59:  // ;
      case 60:  // >
      case 61:  // =
      case 62:  // <
      case 63:  // ?
      case 92:  // \
      case 124: // |
        return randomCharCode();

      default:
        return String.fromCharCode(randomInteger);
    }
  };
  let pathDir = getDirname(path);
  if (pathDir !== "" && pathDir !== sep) pathDir += sep;

  // Name without extension
  let pathFileName = getFilename(path);

  // Extension
  const extStart = path.lastIndexOf(".");
  const pathExt = (
    extStart === -1 || extStart === 0
      ? "" : path.substring(extStart)
  );

  let newString = "";
  const MAX_LENGTH = 8;
  for (let i = 0; i < MAX_LENGTH; ++i) newString += randomCharCode();

  pathFileName += "__"+newString+"__";
  path = pathDir + pathFileName + pathExt;

  if (fs.existsSync(path)) return newFileName(path, createAnyway);
  return path;
}
/**
 * Gets sizes asynchronously for all soundfonts in the list
 * @return {Promise<Number[]>} all sizes in MB
 */
async function getSizes(filesList: Set<string>[]): Promise<number[]> {
  const statPromises = [];
  const { promises: { stat: asyncStat } } = fs;

  for (const group of filesList) {
    if (!group) continue;
    const [soundfont] = group;

    statPromises.push(
      asyncStat(soundfont)
        .then(({ size }) => size / 1024**2)
    )
  }
  return await Promise.all(statPromises)
}
/**
 * Gives an estimate of RAM usage for all threads combined
 * @param {Set[]}    filesList    list of groups of files
 * @param {Number[]} fileSizes    list of file sizes
 * @param {Number}   threadsCount threads count
 * @return {Number} estimate
 */
function getUsageEstimate(
  filesList: Set<string>[], fileSizes: number[],
  threadsCount: number
): number {
  const AVG_MODULE_CACHE_MB = 12;
  let index = 0,
      finalSize = 0;
  for (const group of filesList) {
    if (!group) { index++; continue; }

    const size = fileSizes[index],
          [_, ...{ length: midisPerSoundfont }] = group;
    const howManyTimes = (
      (midisPerSoundfont > threadsCount)
        ? threadsCount : midisPerSoundfont
    );
    finalSize += size * howManyTimes * 2;
    index++
  }
  return AVG_MODULE_CACHE_MB * threadsCount + finalSize;
}
const {
  [Symbol.for("nodejs.util.promisify.custom")]
    : asyncSetTimeout
} = setTimeout as gettingAsyncSetTimeout;

/**
 * A class that represents options interpreted by cli.mts
 * @mixes (module:classes~MainOptions|module:classes~EffectsOptions)
 */
class Options extends Mixin(MainOptions, EffectsOptions) {
  /**
   * Last added regular group (no twin/same basenames)
   * @example Options.lastRegularGroupIndex = 2;
   */
  declare public static lastRegularGroupIndex?: number;
  /**
   * Contains all normal options
   * @type {Object}
   */
  static _options: _dynamicOptionsObject = Object.create(null);
  static {
    if (process.platform !== "android") {
      this._options["table"] = true;
    }
  }
  /** If fileOutputs has been created
   * @type {Boolean}
   */
  static fileOutputsExists?: boolean;
  /**
   * Essentially the black hole of computing
   * @type {String}
   */
  static #dryRun?: dryRunType;
  /**
   * Path that will be written for each log
   * @type {String}
   */
  static #logFilePath: string;
  /**
   * Filenames used as output for different formats
   * @type {String[]}
   */
  static #fileOutputs: string[];
  /**
   * Filenames used for composing songs
   * @type {Set[]}
   */
  static #files: Set<string>[];
  /**
   * A list of indexes representing groups that have a soundfont
   * @type {(undefined|Object|null)}
   * @private
   */
  static readonly groupsChecked?: groupsChecked;
  /**
   * How many groups have been created
   * (doesn't include empty slots)
   * @type {Number}
   * @private
   */
  static #addedGroupCount = 0;
  /**
   * @typedef list_Of_Songs
   * @type {Array}
   * @property {Number} index - group index
   * @property {String} file - filename of song
   * @property {String} fileWithoutExt - filename of song without extension
   * @private
   */
  /**
   * List of all songs
   * @type {list_Of_Songs}
   * @private
   */
  static #listOfSongs: Array<number | string> = [];
  /**
   * List of all soundfonts
   * @type {Object<String, Number>}
   * @private
   */
  static #listOfSoundfonts = Object.create(null);

  /**
   * @function #checkValueAndExistence
   * @desc type checker
   * @param {*} value - any kind of value to check
   * @param {String} requiredType - type that must be correct
   * @memberof Options
   * @private
   * @throws {TypeError} - if it's not of valid type
   * @return {Boolean} if it all goes well
   */
  static #checkValueAndExistence(value: any, requiredType: string): true | never {
    if (requiredType !== "array" || !Array.isArray(value)) {
      if (typeof value !== requiredType) {
        throw new TypeError(`${value} is not of type ${requiredType}`)
      }
    }
    return true;
  }
  /**
   * Sets or gives back file related options
   * @param {String}  name     option's name
   * @param {String}  value
   * @param {String}  [index]  index used fileOutputs
   * @param {Boolean} [getter] if logFilePath should return its value
   * @return {String} if it's a getter or fileOutputs' index has been set
   */
  static manageAuxiliaryFileOptions<T extends string, U>(
    name: T, value: U, index?: number, getter?: boolean
  ): U | undefined | never {
    switch (name) {
      case "dryRun":
        this.#dryRun ??= (
          (process.platform === "win32")
            ? "\\\\.\\nul"
            : "/dev/null"
        );
        break;

      case "logFilePath":
        if (getter) return (this.#logFilePath as U);

        this.#checkValueAndExistence(value, "string")
        return (this.#logFilePath as U) = value;

      case "fileOutputs":
        if (index) this.#checkValueAndExistence(index, "number")
        this.#checkValueAndExistence(value, "string")

        this.#fileOutputs ??= [];
        this.fileOutputsExists ??= true;
        return this.#fileOutputs[index!] = value as U & string;

      default:
        throw new TypeError(name+" doesn't exist")
    }
  }
  /** If all groups are valid to be used */
  static areGroupsValid(): boolean {
    return this.#addedGroupCount === this.groupsChecked?.length;
  }
  /**
   * The main method to add a file to the list of Sets
   * @param {Number} index - index of the group of files
   * @param {String} string - file to add
   * @param {Boolean} [isSoundfont=false] - if it's a soundfont, then add as a first element
   * @param {Boolean} [replace=false] - if it should delete the first element before adding the soundfont
   */
  static files(
    index: number, string: string,
    isSoundfont = false, replace = false
  ): void {
    this.#checkValueAndExistence(index, "number")
    this.#checkValueAndExistence(string, "string")
    this.#checkValueAndExistence(isSoundfont, "boolean")
    this.#checkValueAndExistence(replace, "boolean")
    const groups = this.#files ??= [],
          startOfExt = string.lastIndexOf(".");
    const stringWithoutExt = (
      startOfExt === -1
        ? string : string.substring(0, startOfExt)
    );
    groups[index] ??= (this.#addedGroupCount += 1, new Set());

    // It checks that there's at least
    // a soundfont + midi couple at any index
    if (!this.groupsChecked?.[index]) validGroupCheckBlock: {
      (this.groupsChecked as Writeable<groupsChecked>) ??= Object.create(
        null, { length: { value: 0, writable: true } }
      );
      switch (this.groupsChecked![index]) {
        case undefined: default: { // init
          this.groupsChecked![index] ||= isSoundfont ? false : null;
          break validGroupCheckBlock;
        }
        case null: { // a song file
          if (!isSoundfont) break validGroupCheckBlock;
          if (groups[index].size >= 1) break;
          break validGroupCheckBlock;
        }
        case false: { // a soundbank
          if (!isSoundfont) break;
          break validGroupCheckBlock;
        }
      }
      // Switch breaks then
      // it greenlights the group down here
      this.groupsChecked![index] = true;
      this.groupsChecked!.length += 1;
    }

    if (isSoundfont) {
      const oldIndexZero = groups[index].getIndex(0);
      if (replace) groups[index].delete(oldIndexZero)
      groups[index].addLeft(string)

      if (oldIndexZero === groups[index].getIndex(0)) return;
      if (replace) {
        const startOfExt = oldIndexZero.lastIndexOf(".");
        const oldIndexZeroWithoutExt = (
          startOfExt === -1
            ? oldIndexZero : oldIndexZero.substring(0, startOfExt)
        );
        delete this.#listOfSoundfonts[oldIndexZeroWithoutExt]
      }
      this.#listOfSoundfonts[stringWithoutExt] = index;
      return;
    }
    const oldSize = groups[index].size;
    groups[index].add(string)

    if (oldSize === groups[index].size) return;
    const length = this.#listOfSongs.length;
    this.#listOfSongs.push(index, string, stringWithoutExt)
    // @ts-expect-error stringWithoutExt since it's managed like that
    this.#listOfSongs[stringWithoutExt] = this.#listOfSongs[length];
  }
  /**
   * Gives the amount of songs to do
   * @return {Number} the amount
   */
  static get amountOfSongs(): number {
    // Cleanup of a now unused variable
    if (this.lastRegularGroupIndex !== undefined) {
      delete this.lastRegularGroupIndex
    }
    return this.#listOfSongs.length / 3;
  }
  /**
   * Gives the amount of groups
   * @return {Number} the amount
   */
  static get amountOfGroups(): number {
    return this.#files?.length ?? 0;
  }
  /**
   * Gives the filename of the song
   * @param {Number} index index of the song
   * @return {String} the filename without extension
   */
  static getSongName(index: number): string | never {
    const indexOfSongName = index * 3 + 2,
          indexAfterSongName = indexOfSongName + 1;
    if (typeof (this.#listOfSongs[indexAfterSongName]) !== "number"
        && indexAfterSongName < this.#listOfSongs.length) {
      throw new TypeError(`trying to reach the wrong index (${indexOfSongName})`)
    }
    return this.#listOfSongs[indexOfSongName] as string;
  }
  /**
   * Gives the last known group's index that has been added
   * @return {(Number|undefined)} index of the group
   */
  static get lastKnownGroupIndex(): void | number {
    if (!this.#files || !this.#files.length) return;

    return this.amountOfGroups-1;
  }
  /**
   * Gives a compatible list of
   * this.#files for console.table
   * @return {(undefined|Object[])} - undefined if it's undefined or empty,
   *                                  an array of objects that contain a soundfont and its midis
   */
  static getConfirmationTable(): void | object[] {
    if (!this.#files || !this.#files.length) return;

    const table = [],
          listOfFiles = this.#files;
    let indexOfSets = 0;
    for (const setOfFiles of listOfFiles) {
      if (!setOfFiles) { indexOfSets++; continue; }
      const values = [...setOfFiles],
            parsedValues = [],
            MAX_DEEP_LEVEL = 3;

      // Truncate after MAX_DEEP_LEVEL folders deep
      let indexInsideSet = 0;
      for (const v of values) {
        const dirname  = getDirname(v);

        if (!dirname) {
          parsedValues[indexInsideSet++] = v;
          continue;
        }
        const splitDir = dirname.split(sep);
        if (!(splitDir.length > MAX_DEEP_LEVEL)) {
          parsedValues[indexInsideSet++] = v;
          continue;
        }

        const basename = sep + getFilename(v, true);
        splitDir.splice(MAX_DEEP_LEVEL)
        parsedValues[indexInsideSet++] = `${splitDir.join(sep) + sep}...${basename}`;
      }

      const soundfont = parsedValues[0],
            midis = parsedValues.slice(1);
      table[indexOfSets++] = { soundfont, midis };
    }
    return table;
  }
  /**
   * Checks if the last regular group
   * has already a soundfont
   * @return {Boolean} true if it exists or otherwise false
   */
  static isLastRegularGroupOccupied(): boolean {
    const files     = this.#files ??= [],
          lastIndex = this.lastRegularGroupIndex;
    if (!files || lastIndex === undefined) return false;

    const fullName: string | undefined = files[lastIndex]?.getIndex(0);
    if (fullName === undefined) return false;

    const indexOfGroup = this.searchAddedFile(
      fullName.substring(0, fullName.lastIndexOf(".")),
      true
    );
    return (
      // @ts-expect-error indexOfGroup being false since
      //                  it doesn't matter in this case anyway,
      //                  it'll just return false
      //                  (undefined > 1 === false)
      files[indexOfGroup]?.size > 1
      && indexOfGroup === lastIndex
    );
  }
  /**
   * Checks if there's a file somewhere
   * that has exactly the same name as the user needs
   * @param {String} name - basename to search for
   * @param {(Boolean|undefined)} [isAMidiSearching] - if arg inside setFiles is a midi or it needs to search everywhere
   * @return {(Number|false)} the index of the group or false if it didn't find any match
   */
  static searchAddedFile(name: string, isAMidiSearching?: boolean): number | false {
    const soundfontSearch = () => {
      const indexOfGroup = this.#listOfSoundfonts[name];
      return (indexOfGroup !== undefined) ? indexOfGroup : false;
    };
    const midiSearch = () => {
      // @ts-expect-error name since it's managed like that
      const indexOfName = this.#listOfSongs[name];
      return (indexOfName !== undefined) ? indexOfName : false;
    };

    if (isAMidiSearching === undefined) {
      const midiSearchResult = midiSearch();
      return (
        midiSearchResult !== false
          ? midiSearchResult
          : soundfontSearch()
      );
    }
    return (isAMidiSearching) ? soundfontSearch() : midiSearch();
  }
  /**
   * Checks if a group is an automatic basename group
   * @param {Object<String, Number>} extLessFiles - an object that contains duplicates count per file
   * @param {Number}                 indexOfGroup - index of the group
   * @return {(true|false)}
   * @throws {TypeError} - if index is not a number
   */
  static isAutomaticBasenameGroup(
    extLessFiles: extLessFiles, indexOfGroup: number
  ): boolean | void | never {
    if (extLessFiles && extLessFiles["prototype"]) {
      throw new TypeError(
        "extLessFiles must be null prototyped object"
      )
    }
    if (typeof indexOfGroup !== "number") {
      throw new TypeError("index must be a number")
    }
    if (!this.#files) return;
    const group = this.#files[indexOfGroup];

    if (group.size > 2) return false;
    if (group.size < 2) {
      const fileString = group.getIndex(0),
            startOfExt = fileString.lastIndexOf(".");
      const pathUpToName = (
        startOfExt === -1
          ? fileString : fileString.substring(0, startOfExt)
      );
      return extLessFiles[pathUpToName] > 1;
    }

    let startOfExt,
        midi      = group.getIndex(1),
        soundfont = group.getIndex(0);
    midi = midi.substring(
      midi.lastIndexOf(sep) + 1,
      (startOfExt = midi.lastIndexOf(".")) !== -1
        ? startOfExt : midi.length
    );
    soundfont = soundfont.substring(
      soundfont.lastIndexOf(sep) + 1,
      (startOfExt = soundfont.lastIndexOf(".")) !== -1
        ? startOfExt : soundfont.length
    );
    return soundfont === midi;
  }
  /**
   * Creates a new Object similar to this._options but with only
   * the songs' options included
   * @param {Number} index - index of the song
   * @return {Object} an object containing the song's options
   */
  static getOptionsOfSong(index: number): perSongOptions {
    this.#checkValueAndExistence(index, "number")
    type dynamicPerSongOptions = Writeable<
      perSongOptions & { [key: string]: any }
    >
    const songOptionsObject: dynamicPerSongOptions = Object.create(null);
    const actualIndex = index && index * 3;
    const {
      [actualIndex]: indexOfGroup,
      [actualIndex+1]: songFile
    } = this.#listOfSongs;
    if (typeof indexOfGroup !== "number" || typeof songFile !== "string") {
      throw new TypeError("actualIndex failed to get the right offset")
    }
    const group = this.#files[indexOfGroup];

    songOptionsObject["soundfontFile"] = group.getIndex(0);
    songOptionsObject["midiFile"]      = group.get(songFile);
    songOptionsObject["indexOfGroup"]  = indexOfGroup;

    for (const key in this._options) {
      const property = this._options[key];

      if (Array.isArray(property)) {
        songOptionsObject[key] = (
          //               0         or   ↓
          property[property.length-1 && index]
        );
        continue
      }
      songOptionsObject[key] = property;
    }
    if (this.#dryRun) songOptionsObject["dryRun"] = this.#dryRun;
    if (this.#fileOutputs) {
      songOptionsObject["fileOutputs"] = [...this.#fileOutputs];
    }
    return songOptionsObject;
  }

  /**
   * Gives all the data
   * @return {Object} all available options
   */
  static get all(): allOptions {
    const returnObject: Writeable<allOptions> = {
      ...this._options, files: structuredClone(this.#files)
    };
    if (this.#fileOutputs) {
      returnObject.fileOutputs = [...this.#fileOutputs];
    }
    if (this.#dryRun)      returnObject.dryRun = this.#dryRun;
    if (this.#logFilePath) returnObject.logFilePath = this.#logFilePath;

    return Object.freeze(returnObject);
  }
}
/**
 * A class that returns an error
 * based on child_processes' exit codes
 * @param {String}  message           message to show
 * @param {Object?} options           options passed to Error class
 * @param {Object}  stdBuffers
 * @param {Number}  stdBuffers.exitCode exit code of the child process
 * @param {Array}   stdBuffers.stdout   stdout array
 * @param {Array}   stdBuffers.stderr   stderr array
 */
class UnwantedNonZeroError extends Error {
  public exitCode: number;
  public stdout?: string[];
  public stderr?: string[];

  constructor(
    message: string,
    options: ErrorOptions | undefined,
    { exitCode, stdout, stderr }: UnwantedNonZeroErrorExtras
  ) {
    super(message, options)
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}
/**
 * Exit event handler for ffmpeg child_processes
 * @param {Number}   exitCode
 * @param {Function} resolver in case it needs to resolve a promise
 * @return {Number?} maybe the result of the resolver
 * @throws {UnwantedNonZeroError} if the exitCode is non-zero
 */
function ffmpegExitHandler(
  this: { stdout?: string[], stderr?: string[] },
  exitCode: number,
  resolver?: (arg0: number) => void
): number | void | never {
  if (exitCode === 0) return resolver?.(exitCode);

  throw new UnwantedNonZeroError(
    `ffmpeg child_process closed with ${exitCode}`,
    undefined,
    {exitCode, stdout: this.stdout, stderr: this.stderr}
  )
}

export {
  getFilename,
  clearLastLines,
  log,
  newFileName,
  getSizes, getUsageEstimate,
  asyncSetTimeout,
  Options,
  ffmpegExitHandler
}


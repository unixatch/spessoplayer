import type { Options } from "../../utils/utils.mts"
import type { effectsListType } from "../mainFunctions.mts"
import type {
  allOptions, allOptionalOptionsKeys as _optKeys
} from "../utils/utils.mts"

declare module "../../utils/classes.mts" {
  /** addIndexedProperties's list parameter type */
  type listUsedInReverse = Array<
    | string          | number    | boolean
    | effectsListType | undefined
  >

  /** addIndexedProperties's that parameter type */
  type addIndexedPropertiesThat = typeof EffectsOptions & typeof Options

  /**
    setValue/setOrPushValue's this type and
    checkValueAndExistence's that parameter
  */
  type anyKnownClasses =
    | typeof MainOptions | typeof EffectsOptions
    | typeof Options

  /** addIndexedStringValue's value optional parameter */
  type indexedStringValue =
    | string | boolean | effectsListType
    | number | number[]

  /** Equivalent to {@link _optKeys} - 2 alias properties */
  type _optKeys_noExtras = Exclude<_optKeys, "stdoutEffects" | "stdoutReverbVolume">

  /** {@link MainOptions.getValue}'s return value */
  type getValueReturnType<T extends _optKeys_noExtras> =
    Pick<allOptions, T>[T] | never
}


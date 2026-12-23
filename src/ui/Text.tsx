import { Text as RNText, type TextProps } from "react-native";
import { textClass, type TextVariant } from "./text-class";

export type { TextVariant };

export interface SomaTextProps extends TextProps {
  variant?: TextVariant;
  /** Extra NativeWind classes. A colour such as `text-warm` takes the place of the variant's own. */
  className?: string;
}

/** Typography primitive — the shared type scale, matching the web `.t-*` classes. */
export function Text({ variant = "body", className, ...props }: SomaTextProps) {
  return <RNText className={textClass(variant, className)} {...props} />;
}

/**
 * A message for the user, described rather than worded: a translation key plus the values
 * interpolated into it. Logic that finds problems returns these; components translate them.
 */
export interface Message<Key extends string> {
    key: Key;
    params?: Record<string, string>;
}

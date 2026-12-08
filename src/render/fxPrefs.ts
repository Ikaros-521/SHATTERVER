/**
 * Presentation-level effect preferences, mirrored from the save's settings for the draw layer.
 *
 * `Fx` carries its own copies of these for event-driven effects; this module exists for the one
 * draw site that has no `Fx` at hand — the theme painters, which read the paddle straight off the
 * world. `fxSettings()` in app.ts keeps the values in step with the save.
 */
export const fxPrefs = {
  /** The paddle's catch reaction as drawn: its squash. The catch's lights live in `Fx`. */
  paddleFx: true,
};

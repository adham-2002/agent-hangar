/** Live state of an in-app update.
 *
 *  It lives at app level, not inside Settings: the download keeps running when
 *  the user leaves that page, so the indicator has to keep showing it wherever
 *  they go. Nothing here is modal - the ring reports the download while the app
 *  stays usable; only the installer hand-off at the end stops the window
 *  repainting.
 */
export type AppUpdatePhase = "downloading" | "installing";

export interface AppUpdateProgress {
  phase: AppUpdatePhase;
  /** Version being installed, e.g. "1.55.4". */
  version: string;
  /** Share done, 0-100, or null while the size is not known yet. */
  percent: number | null;
  receivedBytes: number;
  totalBytes: number | null;
}

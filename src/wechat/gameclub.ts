/**
 * The game club (游戏圈) — WeChat's built-in community pages, opened in-place through a
 * `PageManager` fed with an `openlink` from the MP console.
 *
 * The link only exists once the club is enabled in the console (see the module comment for the
 * path); until it is filled in here the menu entry stays hidden, so the shell ships safely with
 * the backend not yet opened.
 */

/**
 * The club home page's `openlink`, copied from MP-游戏圈-基础设置's 「游戏内打开」 link (2026-12-22).
 * Keep it exactly as copied — it is an opaque token; the 「微信内/外打开」 H5 URLs are not for the
 * in-game path, and the 「游戏内推荐」 variant is the same page in a promoted style, unused here.
 */
export const GAME_CLUB_OPENLINK: string =
  '-SSEykJvFV3pORt5kTNpS4imRtndiSWxBZDlyKXFsI7Fm1dFiAHlOFPIOWHLiZvYrVnieLcndYbWZ5PTc0E2OmszDfsk9m7PYhhDwNWpScbdN93VcMOPU0jHXlBJtGzTr0dG0NbXBCyrMWCsfAeP55RfKGP8vL6iFldVSZ5MTgMEwLsjY-9Z67Q1RRLsi2ttDWPKB1x7RTBr8TQ_FPGsLYUnlrj3ySa5dq0vB_CtVQxOK8ZgMz6PhPpeO9Y_kZSYYSorOriBFvWFD3J3FE_n6Z6hr_kLhll50i0zblLIx8iX6g9tPW4kQWoduRJ4_Mj4VQsVBngLwkLzfGstGGQ8mQ';

/**
 * Opens the club home page over the game. A no-op when the link is unset or the client's base
 * library predates 2.30.3 (the browser harness has no `createPageManager` either); a failed
 * load/show is dropped the same way — a canvas shell has no toast surface to report it on.
 */
export function openGameClub(): void {
  const create = wx.createPageManager;
  if (!GAME_CLUB_OPENLINK || !create) return;
  const manager = create();
  manager.onClose?.(() => manager.destroy());
  manager
    .load({ openlink: GAME_CLUB_OPENLINK })
    .then(() => manager.show({}))
    .catch(() => {
      /* a bad link or a network failure leaves the game where it was */
    });
}

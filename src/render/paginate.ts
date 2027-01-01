/**
 * Pagination over measured blocks. Pure arithmetic, so it can be tested without a browser.
 *
 * Content flows through a sequence of frames (one per page, or two per page for equal columns).
 */
export interface Item {
  height: number;
  /** Space above, ignored at the top of a frame. */
  gap: number;
  /** Must share a frame with the start of the next item (headings, entry titles). */
  keepNext: boolean;
  breakBefore: boolean;
  /** Number of text lines when the item may be split between lines, otherwise 1. */
  lines: number;
}

/** Lines `from` (inclusive) to `to` (exclusive) of an item. */
export interface Piece {
  item: number;
  from: number;
  to: number;
}

export interface Pagination {
  frames: Piece[][];
  /** Items taller than a whole frame that could not be split. */
  tooTall: number[];
}

/** Fewest lines of a paragraph left at the bottom or carried to the top of a page. */
const MIN_LINES = 2;
/** Absorbs sub-pixel rounding in measured heights. */
const EPSILON = 0.5;

const canSplit = (i: Item) => i.lines >= MIN_LINES * 2;

export function paginate(items: Item[], frameHeight: (frame: number) => number, perPage = 1): Pagination {
  const frames: Piece[][] = [[]];
  const tooTall: number[] = [];
  let y = 0;
  const nextFrame = () => {
    frames.push([]);
    y = 0;
  };

  /** Height needed before the first acceptable break after item `i`. */
  const chain = (i: number): number => {
    let sum = 0;
    while (items[i]!.keepNext && i + 1 < items.length && !items[i + 1]!.breakBefore) {
      sum += items[i]!.height + items[i + 1]!.gap;
      i++;
    }
    const last = items[i]!;
    return sum + (canSplit(last) ? (last.height / last.lines) * MIN_LINES : last.height);
  };

  items.forEach((item, index) => {
    if (item.breakBefore && (y > 0 || frames.length > 1)) {
      if (y > 0) nextFrame();
      while ((frames.length - 1) % perPage) nextFrame();
    }
    const height = () => frameHeight(frames.length - 1) + EPSILON;
    if (y > 0 && y + item.gap + chain(index) > height()) nextFrame();

    const line = item.height / item.lines;
    let from = 0;
    while (from < item.lines) {
      const gap = y > 0 && from === 0 ? item.gap : 0;
      const room = height() - y - gap;
      const rest = item.lines - from;
      if (rest * line <= room) {
        frames.at(-1)!.push({ item: index, from, to: item.lines });
        y += gap + rest * line;
        return;
      }
      const fit = Math.min(Math.floor(room / line), rest - MIN_LINES);
      if (canSplit(item) && (fit >= MIN_LINES || y === 0)) {
        const take = Math.max(1, fit);
        frames.at(-1)!.push({ item: index, from, to: from + take });
        from += take;
        nextFrame();
      } else if (y > 0) {
        nextFrame();
      } else {
        tooTall.push(index);
        frames.at(-1)!.push({ item: index, from, to: item.lines });
        y += item.height;
        return;
      }
    }
  });
  return { frames, tooTall };
}

/** Evens out the columns of the last page, which would otherwise fill the first column completely. */
export function paginateBalanced(items: Item[], frameHeight: (frame: number) => number, perPage: number): Pagination {
  const full = paginate(items, frameHeight, perPage);
  const pages = Math.ceil(full.frames.length / perPage);
  const firstOfLast = (pages - 1) * perPage;
  const limit = frameHeight(firstOfLast);
  let best = full;
  let low = 0;
  let high = limit;
  for (let i = 0; i < 9; i++) {
    const mid = (low + high) / 2;
    const attempt = paginate(items, (f) => (f >= firstOfLast ? mid : frameHeight(f)), perPage);
    if (attempt.frames.length <= pages * perPage && attempt.tooTall.length <= full.tooTall.length) {
      best = attempt;
      high = mid;
    } else low = mid;
  }
  return best;
}

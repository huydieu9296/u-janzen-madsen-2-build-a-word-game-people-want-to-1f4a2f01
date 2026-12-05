// INKWELL — the scorekeeper that only watches. A StatsTracker sits beside a
// game and writes down what happens — words played, targets hit, the best
// combo, how much fresh paint and ink each word cost, blots painted and
// shuffles spent — without ever touching the rules. The game never reads it
// back, so a tracker can be attached, detached or ignored and the board
// plays exactly the same. It holds no imports: it is plain arithmetic and
// counting, and it works the same in the browser and in `node test-game.mjs`.

/**
 * A per-game tally. Every recorder takes the numbers the game already
 * computed for a move and adds them to the running totals; nothing here
 * decides whether a move is legal or what it scores. Call `reset()` to
 * start a fresh tally for a restarted game, and `getSummary()` for a
 * plain object that can be written out as-is.
 */
export class StatsTracker {
  constructor() {
    this.reset();
  }

  /** Wipe every total back to its opening value. */
  reset() {
    /** Words accepted since the tally started. */
    this.wordsPlayed = 0;
    /** Target words found since the tally started. */
    this.targetsHit = 0;
    /** The highest combo multiplier any word reached. */
    this.bestCombo = 0;
    /** Fresh letters painted by accepted words. */
    this.totalFreshPainted = 0;
    /** Ink spent on accepted words, before refunds. */
    this.totalInkSpent = 0;
    /** Ink blot cells painted by accepted words. */
    this.blotsHit = 0;
    /** Times the board was shuffled. */
    this.shuffles = 0;
    /** Accepted words grouped by their length: { "3": 12, "4": 9, ... }. */
    this.wordsByLength = {};
    /** Letters in accepted words, kept so the average stays exact. */
    this.totalLetters = 0;
    /** The longest accepted word, or '' before the first word. */
    this.longestWord = '';
  }

  /**
   * Record one accepted word. `freshCount` is how many letters it painted
   * for the first time, `inkSpent` what the trace cost before any refund.
   * A word that is not a string, or shorter than a real word, is ignored:
   * the tally only ever counts words the rules accepted.
   */
  recordWord(word, freshCount, inkSpent) {
    if (typeof word !== 'string' || word.length < 3) return;
    const fresh = Number.isFinite(freshCount) && freshCount > 0 ? Math.floor(freshCount) : 0;
    const spent = Number.isFinite(inkSpent) && inkSpent > 0 ? Math.floor(inkSpent) : 0;
    this.wordsPlayed += 1;
    this.totalFreshPainted += fresh;
    this.totalInkSpent += spent;
    this.totalLetters += word.length;
    if (word.length > this.longestWord.length) this.longestWord = word;
    const key = String(word.length);
    this.wordsByLength[key] = (this.wordsByLength[key] ?? 0) + 1;
  }

  /**
   * Record a target word: the board's named word, found and accepted.
   * The tally counts the hit; the bonus points and ink stay the game's
   * business, not this tracker's.
   */
  recordTarget(word) {
    if (typeof word !== 'string' || word.length < 3) return;
    this.targetsHit += 1;
  }

  /**
   * Record the combo multiplier a word scored at. Only the peak matters:
   * a smaller multiplier after a bigger one leaves the best untouched.
   */
  recordCombo(multiplier) {
    if (!Number.isFinite(multiplier)) return;
    const whole = Math.floor(multiplier);
    if (whole > this.bestCombo) this.bestCombo = whole;
  }

  /** Record one ink blot cell painted by an accepted word. */
  recordBlot() {
    this.blotsHit += 1;
  }

  /** Record one shuffle of the unpainted letters. */
  recordShuffle() {
    this.shuffles += 1;
  }

  /**
   * Ink spent per accepted word, rounded to two decimals like the fresh
   * average. Zero before the first word: no words, no average.
   */
  inkPerWord() {
    if (this.wordsPlayed === 0) return 0;
    return Math.round((this.totalInkSpent / this.wordsPlayed) * 100) / 100;
  }

  /**
   * Fresh paint per accepted word, rounded to two decimals so the number
   * reads cleanly and stays identical every time the same game is replayed.
   * Zero before the first word: no words, no average.
   */
  averageFreshPerWord() {
    if (this.wordsPlayed === 0) return 0;
    return Math.round((this.totalFreshPainted / this.wordsPlayed) * 100) / 100;
  }

  /** True when nothing has been recorded yet — a fresh or reset tally. */
  isEmpty() {
    return this.wordsPlayed === 0 && this.shuffles === 0;
  }

  /**
   * How many accepted words had exactly `length` letters. Anything that
   * is not a whole length of three or more was never recorded, so it
   * answers zero instead of throwing.
   */
  wordsOfLength(length) {
    if (!Number.isInteger(length) || length < 3) return 0;
    return this.wordsByLength[String(length)] ?? 0;
  }

  /**
   * The tally as a plain object, safe to stringify and to hand to a
   * dossier. The length buckets come back with their keys in numeric
   * order, and the object itself is a fresh copy: changing it afterwards
   * never changes the tracker.
   */
  getSummary() {
    const byLength = {};
    const lengths = Object.keys(this.wordsByLength)
      .map((key) => Number(key))
      .filter((n) => Number.isInteger(n))
      .sort((a, b) => a - b);
    for (const length of lengths) {
      byLength[String(length)] = this.wordsByLength[String(length)];
    }
    return {
      wordsPlayed: this.wordsPlayed,
      targetsHit: this.targetsHit,
      bestCombo: this.bestCombo,
      totalFreshPainted: this.totalFreshPainted,
      totalInkSpent: this.totalInkSpent,
      blotsHit: this.blotsHit,
      shuffles: this.shuffles,
      wordsByLength: byLength,
      averageFreshPerWord: this.averageFreshPerWord(),
      averageInkPerWord: this.inkPerWord(),
      longestWord: this.longestWord,
    };
  }

  /**
   * Fold another tally into this one, as if its games had been played
   * here. Totals add; the best combo and the longest word keep whichever
   * side did better. Useful when a session spans more than one game.
   */
  merge(other) {
    if (!(other instanceof StatsTracker)) return;
    this.wordsPlayed += other.wordsPlayed;
    this.targetsHit += other.targetsHit;
    this.totalFreshPainted += other.totalFreshPainted;
    this.totalInkSpent += other.totalInkSpent;
    this.blotsHit += other.blotsHit;
    this.shuffles += other.shuffles;
    this.totalLetters += other.totalLetters;
    if (other.bestCombo > this.bestCombo) this.bestCombo = other.bestCombo;
    if (other.longestWord.length > this.longestWord.length) {
      this.longestWord = other.longestWord;
    }
    for (const key of Object.keys(other.wordsByLength)) {
      this.wordsByLength[key] = (this.wordsByLength[key] ?? 0) + other.wordsByLength[key];
    }
  }
}

/**
 * A fresh tally, ready to watch one game. The game keeps the instance and
 * calls its recorders as moves happen; when the game ends, `getSummary()`
 * says what the game added up to.
 */
export function createStats() {
  return new StatsTracker();
}

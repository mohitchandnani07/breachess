/**
 * 100% LOCAL-ONLY Password Security Engine.
 * NEVER transmits, logs, or saves any entered password in storage or over the network.
 */

const COMMON_PASSWORDS = new Set([
  '123456', 'password', '12345678', 'qwerty', '123456789', '12345', '1234', '111111',
  '1234567', 'dragon', '123123', 'baseball', 'abc123', 'football', 'monkey', 'letmein',
  'shadow', 'master', '666666', 'qwertyuiop', '123321', 'mustang', '1234567890', 'michael',
  '654321', 'superman', '1qaz2wsx', '7777777', '121212', '000000', 'qazwsx', '123qwe',
  'killer', 'trustno1', 'jordan', 'jennifer', 'zxcvbnm', 'asdfgh', 'hunter', 'buster',
  'soccer', 'harley', 'batman', 'andrew', 'tigger', 'sunshine', 'iloveyou', '2000',
  'charlie', 'robert', 'thomas', 'hockey', 'ranger', 'daniel', 'starwars', 'klaster',
  '112233', 'george', 'computer', 'michelle', 'jessica', 'pepper', '1111', 'zxcvbn',
  '555555', '11111111', '131313', 'freedom', '777777', 'pass', 'maggie', '159753',
  'aaaaaa', 'ginger', 'princess', 'joshua', 'cheese', 'amanda', 'summer', 'love',
  'ashley', 'nicole', 'chelsea', 'biteme', 'matthew', 'access', 'yankees', '987654321',
  'dallas', 'austin', 'thunder', 'taylor', 'matrix', 'admin', 'root', 'welcome', 'india123',
  'password1', 'password123', 'qwerty123', 'letmein123', 'p@ssw0rd', 'passw0rd', 'changeme',
]);

const DICTIONARY_WORDS = [
  'password', 'welcome', 'dragon', 'monkey', 'shadow', 'master', 'secret', 'system',
  'admin', 'secure', 'shield', 'cyber', 'hacker', 'matrix', 'winter', 'summer', 'spring',
  'autumn', 'coffee', 'orange', 'purple', 'silver', 'golden', 'planet', 'rocket', 'bridge',
  'forest', 'garden', 'office', 'school', 'college', 'family', 'friend', 'crypto', 'bitcoin',
  'dollar', 'london', 'paris', 'india', 'mumbai', 'delhi', 'google', 'apple', 'amazon',
  'facebook', 'netflix', 'player', 'hunter', 'killer', 'soccer', 'cricket', 'football',
  'love', 'hello', 'world', 'super', 'power', 'cloud', 'river', 'mountain', 'flower',
];

const PASSPHRASE_WORDS = [
  'amber', 'anchor', 'atlas', 'aurora', 'bamboo', 'beacon', 'breeze', 'canyon',
  'cedar', 'cipher', 'cobalt', 'comet', 'compass', 'coral', 'cosmos', 'crystal',
  'delta', 'drift', 'echo', 'ember', 'falcon', 'fjord', 'flint', 'fossil',
  'galaxy', 'garnet', 'glacier', 'granite', 'harbor', 'horizon', 'indigo', 'island',
  'jasper', 'jigsaw', 'jungle', 'kayak', 'lantern', 'legend', 'lichen', 'lotus',
  'magnet', 'meadow', 'meteor', 'mirror', 'nebula', 'nectar', 'nickel', 'nomad',
  'oasis', 'onyx', 'orchid', 'osprey', 'oxygen', 'pebble', 'phoenix', 'planet',
  'plasma', 'prism', 'quartz', 'quiver', 'raven', 'ripple', 'saffron', 'saturn',
  'scarlet', 'shadow', 'silver', 'sonar', 'spark', 'spruce', 'summit', 'tundra',
  'timber', 'topaz', 'torrent', 'valley', 'vector', 'velvet', 'verge', 'violet',
  'vortex', 'willow', 'zenith', 'zephyr', 'citadel', 'matrix', 'shield', 'quantum',
  'armor', 'beacon', 'canvas', 'dagger', 'enigma', 'frost', 'glyph', 'haven',
];

export type StrengthCategory = 'weak' | 'medium' | 'strong' | 'very-strong';

export interface PasswordAnalysis {
  score: number; // 0-100
  category: StrengthCategory;
  length: number;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  isCommon: boolean;
  dictionaryMatches: string[];
  hasRepeatedChars: boolean;
  hasSequentialPattern: boolean;
  hasKeyboardWalk: boolean;
  hasPredictableDate: boolean;
  estimatedEntropyBits: number;
  crackTimeDisplay: string;
  crackTimeAssumptions: string;
  issues: string[];
  suggestions: string[];
}

function hasSequential(pw: string): boolean {
  const lower = pw.toLowerCase();
  for (let i = 0; i <= lower.length - 3; i++) {
    const a = lower.charCodeAt(i);
    const b = lower.charCodeAt(i + 1);
    const c = lower.charCodeAt(i + 2);
    const isAlnum =
      ((a >= 48 && a <= 57) || (a >= 97 && a <= 122)) &&
      ((b >= 48 && b <= 57) || (b >= 97 && b <= 122)) &&
      ((c >= 48 && c <= 57) || (c >= 97 && c <= 122));
    if (isAlnum && ((b === a + 1 && c === b + 1) || (b === a - 1 && c === b - 1))) {
      return true;
    }
  }
  return false;
}

function hasKeyboardPattern(pw: string): boolean {
  const lower = pw.toLowerCase();
  const walks = ['qwerty', 'asdfgh', 'zxcvbn', 'qazwsx', '1qaz', '2wsx', 'poiuyt', 'lkjhgf', 'mnbvcx'];
  return walks.some((w) => lower.includes(w));
}

function formatCrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Instant';
  if (seconds < 1) return 'Less than 1 second';
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 365) return `${Math.round(days)} days`;
  const years = days / 365.25;
  if (years < 1000) return `${Math.round(years)} years`;
  if (years < 1e6) return `${(years / 1000).toFixed(1)} thousand years`;
  if (years < 1e9) return `${(years / 1e6).toFixed(1)} million years`;
  if (years < 1e12) return `${(years / 1e9).toFixed(1)} billion years`;
  return 'Over 1 trillion years';
}

export function analyzePasswordLocal(password: string): PasswordAnalysis {
  if (!password) {
    return {
      score: 0,
      category: 'weak',
      length: 0,
      hasUpper: false,
      hasLower: false,
      hasNumber: false,
      hasSymbol: false,
      isCommon: false,
      dictionaryMatches: [],
      hasRepeatedChars: false,
      hasSequentialPattern: false,
      hasKeyboardWalk: false,
      hasPredictableDate: false,
      estimatedEntropyBits: 0,
      crackTimeDisplay: '—',
      crackTimeAssumptions: 'Enter a password to evaluate offline brute-force resistance.',
      issues: [],
      suggestions: ['Use at least 12–16 random characters or a 4–6 word passphrase.'],
    };
  }

  const lower = password.toLowerCase();
  const normalizedLeet = lower
    .replace(/@/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/7/g, 't');

  const length = password.length;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const isCommon = COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(normalizedLeet);
  const dictionaryMatches = DICTIONARY_WORDS.filter(
    (w) => w.length >= 4 && (lower.includes(w) || normalizedLeet.includes(w))
  ).slice(0, 5);
  const hasRepeatedChars = /(.)\1\1/.test(password);
  const hasSequentialPattern = hasSequential(password);
  const hasKeyboardWalk = hasKeyboardPattern(password);
  const hasPredictableDate = /(19\d\d|20[0-3]\d)/.test(password);

  // Estimate effective charset & entropy
  let charset = 0;
  if (hasLower) charset += 26;
  if (hasUpper) charset += 26;
  if (hasNumber) charset += 10;
  if (hasSymbol) charset += 33;
  charset = Math.max(charset, 1);

  let entropy = length * Math.log2(charset);
  if (isCommon) entropy = Math.min(entropy, 12);
  if (dictionaryMatches.length > 0) entropy *= Math.max(0.45, 1 - dictionaryMatches.length * 0.16);
  if (hasRepeatedChars) entropy -= 10;
  if (hasSequentialPattern) entropy -= 10;
  if (hasKeyboardWalk) entropy -= 14;
  if (hasPredictableDate) entropy -= 6;
  // Account for duplicate characters reducing diversity
  const uniqueRatio = new Set(password).size / length;
  entropy *= 0.65 + uniqueRatio * 0.35;
  entropy = Math.max(0, Math.round(entropy * 10) / 10);

  // Score calculation (0-100)
  let score = 0;
  if (length >= 16) score += 34;
  else if (length >= 12) score += 26;
  else if (length >= 8) score += 16;
  else score += Math.min(10, length * 1.5);

  const classesCount = [hasUpper, hasLower, hasNumber, hasSymbol].filter(Boolean).length;
  score += classesCount * 10;
  if (entropy >= 75) score += 26;
  else if (entropy >= 55) score += 18;
  else if (entropy >= 36) score += 10;

  if (isCommon) score = Math.min(score, 12);
  if (dictionaryMatches.length > 0) score -= Math.min(22, dictionaryMatches.length * 9);
  if (hasRepeatedChars) score -= 10;
  if (hasSequentialPattern) score -= 10;
  if (hasKeyboardWalk) score -= 14;
  if (hasPredictableDate) score -= 6;
  score = Math.max(0, Math.min(100, Math.round(score)));

  let category: StrengthCategory = 'weak';
  if (score >= 82 && length >= 12 && !isCommon) category = 'very-strong';
  else if (score >= 62 && !isCommon) category = 'strong';
  else if (score >= 38) category = 'medium';

  // Assumed offline fast GPU cracking rate: 10 billion guesses/sec (unsalted/weak hash worst-case)
  const guessesPerSecond = 1e10;
  const averageGuesses = Math.pow(2, Math.max(0, entropy - 1));
  const seconds = averageGuesses / guessesPerSecond;

  const issues: string[] = [];
  const suggestions: string[] = [];

  if (isCommon) {
    issues.push('Matches a well-known commonly breached password.');
    suggestions.push('Replace immediately with a uniquely generated random password.');
  }
  if (length < 12) {
    issues.push(`Password is short (${length} characters).`);
    suggestions.push('Increase length to at least 12–16 characters (longer beats clever substitutions).');
  }
  if (!hasUpper) suggestions.push('Add uppercase letters (A–Z).');
  if (!hasLower) suggestions.push('Add lowercase letters (a–z).');
  if (!hasNumber) suggestions.push('Add digits (0–9).');
  if (!hasSymbol) suggestions.push('Add special symbols (e.g., !@#$%^&*).');
  if (dictionaryMatches.length > 0) {
    issues.push(`Contains predictable word(s): ${dictionaryMatches.join(', ')}.`);
    suggestions.push('Avoid common dictionary words or simple leet-speak substitutions (like p@ssw0rd).');
  }
  if (hasRepeatedChars) {
    issues.push('Contains 3 or more repeated consecutive characters.');
    suggestions.push('Break up repeated characters like "aaa" or "111".');
  }
  if (hasSequentialPattern) {
    issues.push('Contains a sequential pattern (e.g., abc, 123, 321).');
    suggestions.push('Remove predictable alphabetical or numeric sequences.');
  }
  if (hasKeyboardWalk) {
    issues.push('Contains a keyboard walk pattern (e.g., qwerty, asdfgh).');
    suggestions.push('Avoid adjacent keyboard row sequences.');
  }
  if (hasPredictableDate) {
    issues.push('Contains a year-like number (e.g., 1995, 2024).');
    suggestions.push('Avoid birth years, anniversaries, or current years.');
  }

  return {
    score,
    category,
    length,
    hasUpper,
    hasLower,
    hasNumber,
    hasSymbol,
    isCommon,
    dictionaryMatches,
    hasRepeatedChars,
    hasSequentialPattern,
    hasKeyboardWalk,
    hasPredictableDate,
    estimatedEntropyBits: entropy,
    crackTimeDisplay: formatCrackTime(seconds),
    crackTimeAssumptions:
      'Estimated assuming an offline GPU rig performing ~10 billion guesses/second against a fast hash (worst-case). Proper Argon2/bcrypt slows attackers dramatically; online rate-limiting slows them further.',
    issues,
    suggestions: Array.from(new Set(suggestions)),
  };
}

function secureRandomInt(max: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value: number;
  do {
    crypto.getRandomValues(arr);
    value = arr[0];
  } while (value >= limit);
  return value % max;
}

export interface GeneratorOptions {
  length: number;
  upper: boolean;
  lower: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeSimilar: boolean;
}

export function generateSecurePassword(opts: GeneratorOptions): string {
  const similar = /[Il1O0oB8S5Z2]/g;
  let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let lower = 'abcdefghijklmnopqrstuvwxyz';
  let numbers = '0123456789';
  let symbols = '!@#$%^&*()-_=+[]{};:,.?/~';

  if (opts.excludeSimilar) {
    upper = upper.replace(similar, '');
    lower = lower.replace(similar, '');
    numbers = numbers.replace(similar, '');
  }

  const pools: string[] = [];
  if (opts.upper) pools.push(upper);
  if (opts.lower) pools.push(lower);
  if (opts.numbers) pools.push(numbers);
  if (opts.symbols) pools.push(symbols);

  if (pools.length === 0) return '';

  const allChars = pools.join('');
  const length = Math.max(pools.length, Math.min(128, opts.length));
  const chars: string[] = [];

  // Guarantee at least one character from each enabled pool
  for (const pool of pools) {
    chars.push(pool[secureRandomInt(pool.length)]);
  }
  while (chars.length < length) {
    chars.push(allChars[secureRandomInt(allChars.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

export function generateMemorablePassphrase(wordsCount = 4, separator = '-', capitalize = true, includeNumber = true): string {
  const picked: string[] = [];
  for (let i = 0; i < Math.max(3, Math.min(8, wordsCount)); i++) {
    let w = PASSPHRASE_WORDS[secureRandomInt(PASSPHRASE_WORDS.length)];
    if (capitalize) w = w.charAt(0).toUpperCase() + w.slice(1);
    picked.push(w);
  }
  if (includeNumber) {
    picked.push(String(secureRandomInt(90) + 10));
  }
  return picked.join(separator);
}

export interface LocalAuditItem {
  label: string;
  analysis: PasswordAnalysis;
  reusedWith: string[];
}

/**
 * Compares multiple user-entered passwords strictly in memory (never stored or sent).
 */
export function runLocalPasswordAudit(entries: Array<{ label: string; value: string }>): {
  items: LocalAuditItem[];
  averageScore: number;
  weakCount: number;
  reusedCount: number;
  worstCategory: StrengthCategory;
  totalIssues: number;
} {
  const active = entries.filter((e) => e.value.length > 0);
  const valueMap = new Map<string, string[]>();
  active.forEach((entry, idx) => {
    const lbl = entry.label.trim() || `Password #${idx + 1}`;
    const list = valueMap.get(entry.value) || [];
    list.push(lbl);
    valueMap.set(entry.value, list);
  });

  const items: LocalAuditItem[] = active.map((entry, idx) => {
    const label = entry.label.trim() || `Password #${idx + 1}`;
    const peers = (valueMap.get(entry.value) || []).filter((l) => l !== label);
    return {
      label,
      analysis: analyzePasswordLocal(entry.value),
      reusedWith: peers,
    };
  });

  const averageScore = items.length
    ? Math.round(items.reduce((sum, i) => sum + i.analysis.score, 0) / items.length)
    : 0;
  const weakCount = items.filter((i) => i.analysis.category === 'weak').length;
  const reusedCount = items.filter((i) => i.reusedWith.length > 0).length;
  const totalIssues = items.reduce((sum, i) => sum + i.analysis.issues.length + (i.reusedWith.length > 0 ? 1 : 0), 0);

  let worstCategory: StrengthCategory = 'very-strong';
  if (items.some((i) => i.analysis.category === 'weak')) worstCategory = 'weak';
  else if (items.some((i) => i.analysis.category === 'medium')) worstCategory = 'medium';
  else if (items.some((i) => i.analysis.category === 'strong')) worstCategory = 'strong';

  return { items, averageScore, weakCount, reusedCount, worstCategory, totalIssues };
}

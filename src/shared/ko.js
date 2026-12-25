/**
 * 한국어 단어 끝소리 받침에 따라 앞/뒤 조사를 고른다(예: 「을/를」, 「이/가」, 「으로/로」).
 * @param {string} word
 * @param {string} withFinal
 * @param {string} without
 * @returns {string}
 */
export function josa(word, withFinal, without) {
  if (!word) return without;
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 ? withFinal : without;
}

// BMP coverage from the bundled Noto cmaps (intersection) and the
// Sheet Symbols subset of DejaVu Sans. jsPDF has no OS font fallback.
function glyphSet(ranges: [number, number][]) {
  const glyphs = new Uint8Array(0x10000);
  for (const [first, last] of ranges) glyphs.fill(1, first, last + 1);
  return (char: string) => glyphs[char.charCodeAt(0)] === 1;
}

const isSupported = glyphSet([
  [0x0020, 0x007e], [0x00a0, 0x0377], [0x037a, 0x037f], [0x0384, 0x038a], [0x038c, 0x038c],
  [0x038e, 0x03a1], [0x03a3, 0x03e1], [0x03f0, 0x052f], [0x1ab0, 0x1ac0], [0x1c80, 0x1c88],
  [0x1d00, 0x1df9], [0x1dfb, 0x1f15], [0x1f18, 0x1f1d], [0x1f20, 0x1f45], [0x1f48, 0x1f4d],
  [0x1f50, 0x1f57], [0x1f59, 0x1f59], [0x1f5b, 0x1f5b], [0x1f5d, 0x1f5d], [0x1f5f, 0x1f7d],
  [0x1f80, 0x1fb4], [0x1fb6, 0x1fc4], [0x1fc6, 0x1fd3], [0x1fd6, 0x1fdb], [0x1fdd, 0x1fef],
  [0x1ff2, 0x1ff4], [0x1ff6, 0x1ffe], [0x2000, 0x2064], [0x2066, 0x2071], [0x2074, 0x208e],
  [0x2090, 0x209c], [0x20a0, 0x20bf], [0x20f0, 0x20f0], [0x2100, 0x215f], [0x2184, 0x2184],
  [0x2189, 0x2189], [0x25cc, 0x25cc], [0x2c60, 0x2c7f], [0x2de0, 0x2e52], [0xa640, 0xa69f],
  [0xa700, 0xa7bf], [0xa7c2, 0xa7ca], [0xa7f5, 0xa7ff], [0xa92e, 0xa92e], [0xab30, 0xab6b],
  [0xfb00, 0xfb06], [0xfe00, 0xfe00], [0xfe20, 0xfe2f], [0xfeff, 0xfeff], [0xfffc, 0xfffd],
]);

const isSymbol = glyphSet([
  [0x2190, 0x22ff], [0x2500, 0x25cb], [0x25cd, 0x269c], [0x269e, 0x26b8], [0x26c0, 0x26c3],
  [0x26e2, 0x26e2], [0x2701, 0x2704], [0x2706, 0x2709], [0x270c, 0x2727], [0x2729, 0x274b],
  [0x274d, 0x274d], [0x274f, 0x2752], [0x2756, 0x2756], [0x2758, 0x275e], [0x2761, 0x2794],
  [0x2798, 0x27af], [0x27b1, 0x27be], [0x27c5, 0x27c6], [0x27e0, 0x27e0], [0x27e6, 0x27eb],
  [0x27f0, 0x27ff],
]);

export function printablePDFText(value: string): string {
  return Array.from(value.normalize('NFC'), char => {
    if (isSupported(char) || isSymbol(char) || /[\n\r\t]/.test(char)) return char;
    if (char === '\ufe0f' || char === '\ufe0e') return '';
    return '[U+' + char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0') + ']';
  }).join('');
}

// Apply printable equivalents before measuring. Mark explicit font runs
// after splitting, since splitting oversized paragraphs recreates text nodes.
export function preparePDFText(root: HTMLElement, markSymbols = false) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const runs: Text[] = [];
  let node;
  while ((node = walker.nextNode())) {
    const text = node as Text;
    if (markSymbols) {
      if (Array.from(text.data).some(isSymbol)) runs.push(text);
    } else if (/[^\x20-\x7e]/.test(text.data)) text.data = printablePDFText(text.data);
  }
  for (const text of runs) {
    const fragment = document.createDocumentFragment();
    let pending = '';
    for (const char of text.data) {
      if (!isSymbol(char)) { pending += char; continue; }
      if (pending) fragment.append(pending);
      pending = '';
      const span = document.createElement('span');
      span.style.cssText = "font-family:'Sheet Symbols';font-weight:400;font-style:normal";
      span.textContent = char;
      fragment.append(span);
    }
    fragment.append(pending);
    text.replaceWith(fragment);
  }
}

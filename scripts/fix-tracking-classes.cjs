/**
 * Convert NativeWind `tracking-*` Tailwind classes into inline numeric
 * `letterSpacing` style props. NativeWind v2 passes letter-spacing through as
 * a string ("0.05em"), which is a fatal ClassCastException on Fabric
 * (newArchEnabled=true) when applied to a <Text>.
 *
 * em values are converted to px using the element's own text-* size class
 * (defaults to 14px, tailwind text-sm).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'mobile', 'src');

const TAILWIND_EM = {
  'tracking-tighter': -0.05,
  'tracking-tight': -0.025,
  'tracking-normal': 0,
  'tracking-wide': 0.025,
  'tracking-wider': 0.05,
  'tracking-widest': 0.1,
};

const FONT_SIZES = {
  'text-xs': 12, 'text-sm': 14, 'text-base': 16, 'text-lg': 18,
  'text-xl': 20, 'text-2xl': 24, 'text-3xl': 30, 'text-4xl': 36,
  'text-5xl': 48, 'text-6xl': 60,
};

function round1(n) { return Math.round(n * 100) / 100; }

// Resolve letterSpacing value from a tracking-* token, given the tag's text size.
function resolveSpacing(token, fontSize) {
  if (TAILWIND_EM[token] !== undefined) return round1(TAILWIND_EM[token] * fontSize);
  const m = token.match(/^tracking-\[(-?[\d.]+)(em|px|rem)\]$/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (m[2] === 'px') return round1(v);
  const em = m[2] === 'rem' ? v * 16 : v; // rem resolved at root 16px
  return round1(em * fontSize);
}

// Add letterSpacing into the style={{ ... }} prop of a tag's attribute string.
function injectStyle(attrs, value) {
  const entry = ` letterSpacing: ${value},`;
  const m = /(\s|^)style=\{\{/.exec(attrs);
  if (!m) {
    // No style prop: add one right before className= (or at end).
    const cnIdx = attrs.indexOf('className=');
    const styleProp = ` style={{ letterSpacing: ${value} }}`;
    if (cnIdx === -1) return attrs + styleProp;
    return attrs.slice(0, cnIdx) + styleProp.slice(1) + ' ' + attrs.slice(cnIdx);
  }
  const start = m.index + m[0].length - 2; // index of first '{' of '{{'
  let depth = 0, i = start;
  for (; i < attrs.length; i++) {
    if (attrs[i] === '{') depth++;
    else if (attrs[i] === '}') { depth--; if (depth === 0) break; }
  }
  // attrs.slice(start, i+1) === '{{ ... }}'; inner content sits between them.
  const innerContent = attrs.slice(start + 2, i - 1);
  if (/letterSpacing/.test(innerContent)) return attrs; // already has one — leave untouched
  let newInner;
  if (innerContent.trim() === '') {
    newInner = ` letterSpacing: ${value} `;
  } else {
    const trimmedEnd = innerContent.replace(/\s+$/, '');
    const needsComma = !/,\s*$/.test(trimmedEnd);
    newInner = trimmedEnd + (needsComma ? ',' : '') + entry;
  }
  return attrs.slice(0, start) + '{{' + newInner + '}}' + attrs.slice(i + 1);
}

function stripTracking(attrs) {
  return attrs.replace(/\s*(tracking-\[[^\]]+\]|tracking-[a-z]+)/g, '');
}

let totalTags = 0, totalFiles = 0;

function processFile(file) {
  const src = fs.readFileSync(file, 'utf8');
  let out = src;
  let changed = false;

  // Repair malformed output from an earlier run: style={{ A }, letterSpacing: N, }
  const repaired = out.replace(
    /\{\{([^{}]*)\},\s*(letterSpacing:\s*[-\d.]+),?\s*\}/g,
    '{{$1, $2 }}'
  );
  if (repaired !== out) { out = repaired; changed = true; }

  // Match opening tags (spanning newlines) that contain a tracking- class.
  out = out.replace(/<([A-Z][A-Za-z0-9.]*|Text|TextInput|Button)\b((?:[^<>"{}]|\{(?:[^{}]|\{[^{}]*\})*\}|"[^"]*")*)>/g,
    (tag, name, attrs) => {
      if (!/tracking-/.test(attrs)) return tag;
      const tokens = attrs.match(/tracking-\[[^\]]+\]|tracking-[a-z]+/g) || [];
      const fontSizeMatch = attrs.match(/text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl)\b/) ||
        attrs.match(/text-\[(\d+)px\]/);
      let fontSize = 14;
      if (fontSizeMatch) {
        fontSize = fontSizeMatch[1]
          ? parseInt(fontSizeMatch[1], 10)
          : FONT_SIZES[`text-${fontSizeMatch[1]}`] || 14;
        // note: named group handled below
      }
      // Re-derive fontSize properly (the regex above yields undefined names).
      const named = attrs.match(/text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl)(?![\w-])/);
      const px = attrs.match(/text-\[(\d+)px\]/);
      if (px) fontSize = parseInt(px[1], 10);
      else if (named) fontSize = FONT_SIZES[`text-${named[1]}`] || 14;

      let newAttrs = attrs;
      let ok = true;
      for (const token of tokens) {
        const v = resolveSpacing(token, fontSize);
        if (v === null) { ok = false; break; }
        newAttrs = injectStyle(newAttrs, v);
      }
      if (!ok) { console.warn(`  !! unresolved tracking token in ${file}: ${tokens}`); return tag; }
      newAttrs = stripTracking(newAttrs);
      if (newAttrs !== attrs) { changed = true; totalTags++; }
      return `<${name}${newAttrs}>`;
    });

  if (changed) {
    fs.writeFileSync(file, out);
    totalFiles++;
    console.log(`fixed: ${path.relative(ROOT, file)}`);
  }
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js')) processFile(p);
  }
}

walk(ROOT);
console.log(`\nDone: ${totalTags} tags fixed in ${totalFiles} files.`);

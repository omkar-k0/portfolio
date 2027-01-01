import type { Page } from '@playwright/test';

/**
 * Text elements below WCAG AA against the background behind them.
 * With a list of colours, only text in one of them is read; without one, all text.
 * With a minimum, every text must reach it; without one, large text needs only 3 to 1, as WCAG AA allows.
 */
export async function lowContrast(page: Page, colours?: string[], min?: number) {
  return page.evaluate(({ palette, min }) => {
    // A color-mix() computes to color(srgb r g b), with channels from 0 to 1.
    const parse = (c: string) => {
      const m = c.match(/(rgba?\(|color\(srgb )([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = 1] = m[2].split(/[ ,/]+/).filter(Boolean).map(Number);
      const k = m[1].startsWith('color') ? 255 : 1;
      return { r: r * k, g: g * k, b: b * k, a };
    };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el: Element | null): { r: number; g: number; b: number } => {
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c && c.a > 0.5) return c;
      }
      return parse(getComputedStyle(document.body).backgroundColor)!;
    };
    // A drawing's text sits on a shape, not on an element's background: the last filled rect under its centre.
    const shapeUnder = (text: SVGElement) => {
      const box = text.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const under = [...text.closest('svg')!.querySelectorAll('rect')].filter((rect) => {
        const r = rect.getBoundingClientRect();
        const fill = parse(getComputedStyle(rect).fill);
        const before = rect.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING;
        return before && fill && fill.a > 0.5 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      });
      return under.length ? parse(getComputedStyle(under.at(-1)!).fill) : null;
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll('body *')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || el.closest('script, style')) continue;
      const cs = getComputedStyle(el);
      // Text in a drawing is painted with its fill, and has no offsetParent.
      const drawn = el instanceof SVGElement;
      const shown = drawn ? el.getClientRects().length > 0 : !!(el as HTMLElement).offsetParent || cs.position === 'fixed';
      if (cs.visibility === 'hidden' || cs.display === 'none' || !shown) continue;
      const colour = drawn ? cs.fill : cs.color;
      if (palette && !palette.includes(colour)) continue;
      const fg = parse(colour);
      if (!fg) continue;
      const bg = (drawn && shapeUnder(el)) || bgOf(el);
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (min ?? (large ? 3 : 4.5))) bad.push(`${el.tagName}.${el.getAttribute('class')} "${el.textContent!.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    return bad;
  }, { palette: colours, min });
}

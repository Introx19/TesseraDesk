// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const indexCssPath = resolve(rootDir, 'src/index.css');
const appCssPath = resolve(rootDir, 'src/App.css');

const css = readFileSync(indexCssPath, 'utf8');

function extractRuleBlock(source: string, selectorPrefix: string): string {
  const start = source.indexOf(selectorPrefix);
  expect(start).toBeGreaterThanOrEqual(0);
  const openBrace = source.indexOf('{', start);
  expect(openBrace).toBeGreaterThan(start);
  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBrace + 1, i);
      }
    }
  }
  throw new Error(`Unclosed CSS block for ${selectorPrefix}`);
}

describe('CSS design, themes, cleanup & accessibility', () => {
  it('deletes unused src/App.css', () => {
    expect(existsSync(appCssPath)).toBe(false);
  });

  it('defines light, dark, and soft visibility tokens and --on-accent', () => {
    const darkBlock = extractRuleBlock(css, ':root {');
    const lightBlock = extractRuleBlock(css, ':root[data-theme="light"] {');
    const softBlock = extractRuleBlock(css, ':root[data-theme="soft"] {');

    for (const token of [
      '--hover-bg',
      '--hover-bg-strong',
      '--scrollbar-thumb',
      '--scrollbar-thumb-hover',
      '--placeholder-color',
      '--on-accent',
    ]) {
      expect(darkBlock).toContain(token);
      expect(lightBlock).toContain(token);
      expect(softBlock).toContain(token);
    }

    expect(darkBlock).toContain('--on-accent: #0f0f0f;');
    expect(lightBlock).toContain('--on-accent: #ffffff;');
    expect(softBlock).toContain('--on-accent: #111111;');
  });

  it('uses high-contrast --text-muted in light and soft themes', () => {
    const lightBlock = extractRuleBlock(css, ':root[data-theme="light"] {');
    const softBlock = extractRuleBlock(css, ':root[data-theme="soft"] {');

    expect(lightBlock).toContain('--text-muted: #595959;');
    expect(softBlock).toContain('--text-muted: #6b5e50;');
  });

  it('fixes --bg-card calc((var(--bg-opacity, ...) + 0.1) * 100%) in all 3 themes', () => {
    const darkBlock = extractRuleBlock(css, ':root {');
    const lightBlock = extractRuleBlock(css, ':root[data-theme="light"] {');
    const softBlock = extractRuleBlock(css, ':root[data-theme="soft"] {');

    expect(darkBlock).toContain('calc((var(--bg-opacity, 0.4) + 0.1) * 100%)');
    expect(lightBlock).toContain('calc((var(--bg-opacity, 0.6) + 0.1) * 100%)');
    expect(softBlock).toContain('calc((var(--bg-opacity, 0.6) + 0.1) * 100%)');
    expect(css).not.toMatch(/var\(--bg-opacity[^)]*\)\s*\+\s*0\.1\s*\*\s*100%/);
  });

  it('uses visibility tokens and --on-accent across interactive UI rules', () => {
    expect(css).toContain('var(--hover-bg)');
    expect(css).toContain('var(--hover-bg-strong)');
    expect(css).toContain('var(--scrollbar-thumb)');
    expect(css).toContain('var(--scrollbar-thumb-hover)');
    expect(css).toContain('var(--placeholder-color)');
    expect(css).toContain('var(--on-accent)');

    const navActive = extractRuleBlock(css, '.nav-item.active {');
    expect(navActive).toContain('color: var(--on-accent);');

    const btnPrimary = extractRuleBlock(css, '.btn-primary {');
    expect(btnPrimary).toContain('color: var(--on-accent);');

    const actionActive = extractRuleBlock(css, '.action-btn.active {');
    expect(actionActive).toContain('color: var(--on-accent);');

    const toolbarActive = extractRuleBlock(css, '.toolbar-btn.active {');
    expect(toolbarActive).toContain('color: var(--on-accent);');

    const toolbarPrimary = extractRuleBlock(css, '.toolbar-btn.primary {');
    expect(toolbarPrimary).toContain('color: var(--on-accent);');

    const scrollbarThumb = extractRuleBlock(css, '::-webkit-scrollbar-thumb {');
    expect(scrollbarThumb).toContain('var(--scrollbar-thumb)');

    const richPlaceholder = extractRuleBlock(css, '.rich-editor:empty:before {');
    expect(richPlaceholder).toContain('var(--placeholder-color)');
  });

  it('renders visible select dropdown arrow SVG in dark, light, and soft themes', () => {
    const selectRule = extractRuleBlock(css, 'select.task-input {');
    expect(selectRule).toContain("stroke='%23aaaaaa'");
    expect(css).not.toContain("stroke='currentColor'");

    expect(css).toContain(':root[data-theme="light"] select.task-input');
    expect(css).toContain(':root[data-theme="soft"] select.task-input');
    expect(css).toContain("stroke='%23555555'");
  });

  it('defines @keyframes scaleIn, .selectable, and prefers-reduced-motion', () => {
    expect(css).toContain('@keyframes scaleIn');
    const selectableBlock = extractRuleBlock(css, '.selectable,');
    expect(selectableBlock).toContain('user-select: text !important;');
    expect(selectableBlock).toContain('-webkit-user-select: text !important;');

    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    const reducedMotionStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const reducedMotionSlice = css.slice(reducedMotionStart);
    expect(reducedMotionSlice).toContain('.mini-glow-btn');
    expect(reducedMotionSlice).toContain('animation: none !important;');
  });

  it('includes all 6 [data-style="..."] themes without duplicated CSS blocks and excludes removed styles', () => {
    const styles = [
      'glassmorphism',
      'neumorphism',
      'flat-design',
      'midnight-oled',
      'claymorphism',
      'cyberpunk',
    ];

    for (const style of styles) {
      expect(css).toContain(`[data-style="${style}"]`);
    }

    const removedStyles = [
      'neo-brutalism',
      'minimalist-monochrome',
      'material-design',
    ];

    for (const style of removedStyles) {
      expect(css).not.toContain(`[data-style="${style}"]`);
    }

    expect(css.match(/^@keyframes fadeIn\s*\{/gm)?.length).toBe(1);
    expect(css.match(/^\.settings-container\s*\{/gm)?.length).toBe(1);
    expect(css.match(/^\.screenshot-toolbar\s*\{/gm)?.length).toBe(1);
    expect(css.match(/^:root\[data-style="flat-design"\]\s*\.app-container\s*\{/gm)?.length).toBe(1);
    expect(css.match(/^:root\[data-style="cyberpunk"\]\s*\{/gm)?.length).toBe(1);
  });

  it('defines semantic status tokens, radii/spacing tokens, and utility classes (Д11)', () => {
    const darkBlock = extractRuleBlock(css, ':root {');
    const lightBlock = extractRuleBlock(css, ':root[data-theme="light"] {');
    const softBlock = extractRuleBlock(css, ':root[data-theme="soft"] {');

    for (const token of [
      '--status-danger',
      '--status-danger-bg',
      '--status-success',
      '--status-success-bg',
      '--status-warning',
      '--status-warning-bg',
    ]) {
      expect(darkBlock).toContain(token);
      expect(lightBlock).toContain(token);
      expect(softBlock).toContain(token);
    }

    expect(darkBlock).toContain('--radius-md: 8px;');
    expect(darkBlock).toContain('--space-md: 12px;');
    expect(css).toContain('.panel-header {');
    expect(css).toContain('.card-box {');
    expect(css).toContain('.text-danger {');
    expect(css).toContain('.text-success {');
  });
});

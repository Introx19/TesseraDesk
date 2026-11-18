// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from '../src/utils/sanitizeHtml';

describe('sanitizeHtml', () => {
  it('returns empty string for empty or falsy input', () => {
    expect(sanitizeHtml('')).toBe('');
  });

  it('removes img with invalid or malicious src and onerror handlers', () => {
    expect(sanitizeHtml('<img src=x onerror=alert(1)>')).toBe('');
    expect(sanitizeHtml('<img src="http://evil.example/img.png">')).toBe('');
    expect(sanitizeHtml('<img src="https://evil.example/img.png">')).toBe('');
    expect(sanitizeHtml('<img src="javascript:alert(1)">')).toBe('');
    expect(sanitizeHtml('<img src="data:image/svg+xml;base64,PHN2Zz4=">')).toBe('');
    expect(sanitizeHtml('<img src="data:image/png;base64,   ">')).toBe('');
  });

  it('removes dangerous tags and their subtrees completely', () => {
    expect(sanitizeHtml('ok<script>alert(1)</script>after')).toBe('okafter');
    expect(sanitizeHtml('<style>body{color:red}</style>text')).toBe('text');
    expect(sanitizeHtml('<svg onload=alert(1)><circle onload="alert(2)"></circle></svg>safe')).toBe('safe');
    expect(sanitizeHtml('<iframe src="https://evil">fallback</iframe>done')).toBe('done');
    expect(sanitizeHtml('<object data="x">x</object><embed src="y"><math><mi>1</mi></math>')).toBe('');
    expect(sanitizeHtml('<form action="/steal"><input type="checkbox">inside</form>')).toBe('');
    expect(sanitizeHtml('<template><script>alert(1)</script></template><noscript><img src=x></noscript>')).toBe('');
    expect(sanitizeHtml('<link rel="stylesheet" href="x"><meta http-equiv="refresh"><base href="x"><applet>a</applet>')).toBe('');
    expect(sanitizeHtml('<frameset><frame src="x"></frameset>')).toBe('');
  });

  it('unwraps disallowed tags like anchor and custom elements while preserving sanitized children', () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).toBe('click');
    expect(sanitizeHtml('<a href="https://example.com"><b>bold link</b></a>')).toBe('<b>bold link</b>');
    expect(sanitizeHtml('<custom-tag onclick="alert(1)"><span>inner</span><script>bad()</script></custom-tag>')).toBe('<span>inner</span>');
  });

  it('allows only checkbox inputs and strips unsafe attributes', () => {
    expect(sanitizeHtml('<input type="text" value="abc">')).toBe('');
    expect(sanitizeHtml('<input type="password">')).toBe('');
    expect(sanitizeHtml('<input>')).toBe('');

    const sanitized = sanitizeHtml(
      '<input type="CHECKBOX" checked onclick="alert(1)" formaction="javascript:alert(1)" style="margin-right: 8px; cursor: pointer;">'
    );
    const container = document.createElement('div');
    container.innerHTML = sanitized;
    const input = container.querySelector('input');
    expect(input).not.toBeNull();
    expect(input?.getAttribute('type')).toBe('checkbox');
    expect(input?.hasAttribute('checked')).toBe(true);
    expect(input?.hasAttribute('onclick')).toBe(false);
    expect(input?.hasAttribute('formaction')).toBe(false);
    expect(input?.getAttribute('style')).toContain('margin-right: 8px');
    expect(input?.getAttribute('style')).toContain('cursor: pointer');
  });

  it('strips event handlers, unsafe attributes, and unsafe CSS while preserving safe styles', () => {
    const out = sanitizeHtml(
      '<div onclick="alert(1)" srcdoc="<script>1</script>" xlink:href="javascript:1" style="color:red; background:url(javascript:alert(1))">ok</div>'
    );
    const container = document.createElement('div');
    container.innerHTML = out;
    const div = container.querySelector('div');
    expect(div).not.toBeNull();
    expect(div?.textContent).toBe('ok');
    expect(div?.hasAttribute('onclick')).toBe(false);
    expect(div?.hasAttribute('srcdoc')).toBe(false);
    expect(div?.hasAttribute('xlink:href')).toBe(false);
    expect(div?.getAttribute('style')).toBe('color: red');

    const unsafeOnly = sanitizeHtml(
      '<span style="background: url(https://evil.com/x.png); width: expression(alert(1)); color: -moz-binding">hi</span>'
    );
    expect(unsafeOnly).toBe('<span>hi</span>');

    const obfuscated = sanitizeHtml(
      '<span style="background: u\\rl(x); color: j a v a s c r i p t:alert(1); font-weight: bold">hi</span>'
    );
    expect(obfuscated).toBe('<span style="font-weight: bold">hi</span>');
  });

  it('preserves valid rich formatting, font tags, mark elements, and base64 raster images', () => {
    const input =
      '<h1>Title</h1><p><b>bold</b> <i>italic</i> <u>under</u> <s>strike</s> <del>del</del> <strong>strong</strong> <em>em</em></p>' +
      '<ul><li><mark style="background-color: #fef08a; color: #000000">hi</mark></li></ul>' +
      '<font color="#000000" size="3" face="Arial" onclick="alert(1)">fonted</font>' +
      '<blockquote><code>const x = 1;</code></blockquote><hr><br>' +
      '<img src="data:image/png;base64,AAAA" alt="pic" width="120" height="80" onerror="alert(1)">';

    const out = sanitizeHtml(input);
    const container = document.createElement('div');
    container.innerHTML = out;

    expect(container.querySelector('h1')?.textContent).toBe('Title');
    expect(container.querySelector('b')?.textContent).toBe('bold');
    expect(container.querySelector('i')?.textContent).toBe('italic');
    expect(container.querySelector('mark')?.getAttribute('style')).toContain('background-color: #fef08a');
    expect(container.querySelector('mark')?.getAttribute('style')).toContain('color: #000000');

    const font = container.querySelector('font');
    expect(font?.getAttribute('color')).toBe('#000000');
    expect(font?.getAttribute('size')).toBe('3');
    expect(font?.getAttribute('face')).toBe('Arial');
    expect(font?.hasAttribute('onclick')).toBe(false);

    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(img?.getAttribute('alt')).toBe('pic');
    expect(img?.getAttribute('width')).toBe('120');
    expect(img?.getAttribute('height')).toBe('80');
    expect(img?.hasAttribute('onerror')).toBe(false);
  });

  it('allows jpeg, gif, webp, and bmp base64 data images', () => {
    for (const mime of ['jpeg', 'jpg', 'gif', 'webp', 'bmp']) {
      const html = `<img src="data:image/${mime};base64,QUJDRA==">`;
      expect(sanitizeHtml(html)).toBe(`<img src="data:image/${mime};base64,QUJDRA==">`);
    }
  });
});

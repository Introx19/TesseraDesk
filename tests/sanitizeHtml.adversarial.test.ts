// @vitest-environment jsdom
// Состязательные проверки sanitizeHtml: известные векторы XSS и mXSS (мутация разметки при повторном разборе).
import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from '../src/utils/sanitizeHtml';

const ALLOWED = new Set(['div','span','p','br','b','strong','i','em','u','s','strike','del','ul','ol','li','input','mark','font','img','h1','h2','h3','h4','h5','h6','blockquote','pre','code','hr','body']);

/** Проверяет инварианты безопасности для любого результата очистки. */
function assertSafe(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    const tag = el.tagName.toLowerCase();
    expect(ALLOWED.has(tag), `недопустимый тег <${tag}> в: ${html}`).toBe(true);
    for (const attr of Array.from(el.attributes)) {
      expect(attr.name.startsWith('on'), `обработчик ${attr.name} в: ${html}`).toBe(false);
      expect(/javascript:|vbscript:|data:text/i.test(attr.value), `опасное значение ${attr.name}=${attr.value}`).toBe(false);
      if (attr.name === 'style') expect(/url\s*\(|expression|@import|behavior|binding/i.test(attr.value), `опасный стиль: ${attr.value}`).toBe(false);
    }
    if (tag === 'img') expect(el.getAttribute('src') ?? '').toMatch(/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i);
    if (tag === 'input') expect(el.getAttribute('type')).toBe('checkbox');
  }
}

const VECTORS: Record<string, string> = {
  'img onerror': '<img src=x onerror=alert(1)>',
  'IMG upper': '<IMG SRC=x ONERROR=alert(1)>',
  'script': '<script>alert(1)</script>',
  'split script tag': '<scr<script>ipt>alert(1)</scr</script>ipt>',
  'a javascript': '<a href="javascript:alert(1)">x</a>',
  'a javascript entity': '<a href="&#106;avascript:alert(1)">x</a>',
  'img javascript src': '<img src="javascript:alert(1)">',
  'svg onload': '<svg onload=alert(1)>',
  'svg style img': '<svg><style><img src=x onerror=alert(1)></style></svg>',
  'math mglyph mXSS': '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;/mglyph&gt;&lt;img&Tab;src=1&Tab;onerror=alert(1)&gt;">',
  'noscript mXSS': '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  'xmp': '<xmp><img src=x onerror=alert(1)></xmp>',
  'textarea': '<textarea><img src=x onerror=alert(1)></textarea>',
  'title': '<title><img src=x onerror=alert(1)></title>',
  'noembed': '<noembed><img src=x onerror=alert(1)></noembed>',
  'plaintext': '<plaintext><img src=x onerror=alert(1)>',
  'select template': '<select><template><img src=x onerror=alert(1)></template></select>',
  'iframe srcdoc': '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  'object': '<object data="javascript:alert(1)"></object>',
  'embed': '<embed src="javascript:alert(1)">',
  'base': '<base href="//evil.example/">',
  'meta refresh': '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  'link': '<link rel=stylesheet href="//evil.example/x.css">',
  'form button': '<form action="javascript:alert(1)"><button formaction="javascript:alert(1)">x</button></form>',
  'details ontoggle': '<details open ontoggle=alert(1)>x</details>',
  'marquee': '<marquee onstart=alert(1)>x</marquee>',
  'video source': '<video><source onerror=alert(1)></video>',
  'audio': '<audio src=x onerror=alert(1)>',
  'input text onfocus': '<input type=text onfocus=alert(1) autofocus>',
  'input image': '<input type=image src=x onerror=alert(1)>',
  'checkbox onclick': '<input type=checkbox onclick=alert(1) checked>',
  'style url js': '<div style="background:url(\'javascript:alert(1)\')">x</div>',
  'style css escape': '<div style="color:red;background:\\75rl(javascript:alert(1))">x</div>',
  'style expression': '<div style="width:expression(alert(1))">x</div>',
  'style import': '<div style="@import \'//evil.example/x.css\'">x</div>',
  'style comment hide': '<div style="background:u/**/rl(//evil.example/x.png)">x</div>',
  'style position fixed': '<div style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:red">overlay</div>',
  'svg data image': '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">',
  'data text/html': '<img src="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">',
  'img src whitespace': '<img src="  data:image/png;base64,AAAA" onerror=alert(1)>',
  'img src newline tab': '<img src="java\nscript:alert(1)">',
  'font face injection': '<font face="x\' onmouseover=\'alert(1)">x</font>',
  'font color injection': '<font color="red\\" onmouseover=\\"alert(1)">x</font>',
  'attr quote break': '<div style=\'color:red" onmouseover="alert(1)\'>x</div>',
  'id name clobbering': '<div id="body" name="cookie">x</div><img name="getElementById" src=x>',
  'comment conditional': '<!--[if IE]><script>alert(1)</script><![endif]-->x',
  'cdata': '<![CDATA[<img src=x onerror=alert(1)>]]>',
  'processing instruction': '<?xml-stylesheet href="javascript:alert(1)"?>x',
  'nested unknown tags': '<foo><bar><img src=x onerror=alert(1)></bar></foo>',
  'unclosed': '<div><img src=x onerror=alert(1)',
  'entity text': '&lt;img src=x onerror=alert(1)&gt;',
  'null bytes': '<img src=x on\u0000error=alert(1)>',
  'unicode tag': '<ſcript>alert(1)</ſcript>',
  'deep nesting': '<div>'.repeat(300) + '<img src=x onerror=alert(1)>' + '</div>'.repeat(300),
};

describe('sanitizeHtml: состязательные векторы', () => {
  for (const [name, vector] of Object.entries(VECTORS)) {
    it(`${name}: результат безопасен и стабилен при повторной очистке`, () => {
      const once = sanitizeHtml(vector);
      assertSafe(once);
      // mXSS: если повторная очистка меняет результат, значит разметка «мутирует» при повторном разборе
      expect(sanitizeHtml(once)).toBe(once);
      // и ещё раз через живой DOM, как это делает редактор заметок (innerHTML)
      const host = document.createElement('div');
      host.innerHTML = once;
      assertSafe(host.innerHTML);
    });
  }

  it('обычное форматирование и чекбоксы сохраняются', () => {
    const html = '<div><b>жирный</b> <i>курсив</i> <mark style="background-color: #fef08a; color: #000000">выделение</mark></div><ul><li><input type="checkbox" checked> задача</li></ul>';
    const out = sanitizeHtml(html);
    expect(out).toContain('<b>жирный</b>');
    expect(out).toContain('<input type="checkbox" checked="">');
    expect(out).toContain('background-color: #fef08a');
  });

  it('безопасная data-картинка сохраняется', () => {
    const out = sanitizeHtml('<img src="data:image/png;base64,iVBORw0KGgo=" alt="x">');
    expect(out).toContain('data:image/png;base64,iVBORw0KGgo=');
  });
});

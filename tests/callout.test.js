import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock markdown-it globally before importing converter
global.markdownit = function(options) {
  return {
    render: vi.fn((md) => `<p>${md}</p>`),
    renderer: {
      rules: {}
    }
  };
};

// Load theme and converter via eval (simulating the plugin's dynamic loading)
const fs = require('fs');
const path = require('path');

const themePath = path.resolve(__dirname, '../themes/apple-theme.js');
const converterPath = path.resolve(__dirname, '../converter.js');

// Execute theme first (defines window.AppleTheme)
eval(fs.readFileSync(themePath, 'utf-8'));

// Execute converter (defines window.AppleStyleConverter and CALLOUT_ICONS)
eval(fs.readFileSync(converterPath, 'utf-8'));

describe('Callout Syntax Support', () => {
  let converter;
  let theme;

  beforeEach(() => {
    theme = new window.AppleTheme({
      theme: 'wechat',
      themeColor: 'blue',
      fontSize: 3,
    });
    converter = new window.AppleStyleConverter(theme, '', true, null, '');
  });

  describe('detectCallout', () => {
    it('should detect basic callout syntax [!note] and clean tokens', () => {
      // Simulate markdown-it tokens for "> [!note] Title\n> Content"
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!note] 这是标题\n内容', children: [{ type: 'text', content: '[!note] 这是标题' }, { type: 'softbreak' }, { type: 'text', content: '内容' }] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).not.toBeNull();
      expect(result.type).toBe('note');
      expect(result.title).toBe('这是标题');

      // Verification of token cleaning
      expect(tokens[2].content).toBe('内容');
      // Children after the first line break should be preserved (logic removes up to first break)
      expect(tokens[2].children.length).toBe(1);
      expect(tokens[2].children[0].content).toBe('内容');
    });

    it('should hide paragraph if marker is the only content', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!info]', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      converter.detectCallout(tokens, 0);

      expect(tokens[1].hidden).toBe(true); // paragraph_open
      expect(tokens[2].hidden).toBe(true); // inline
      expect(tokens[3].hidden).toBe(true); // paragraph_close
    });

    it('should detect callout without custom title', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!warning]', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).not.toBeNull();
      expect(result.type).toBe('warning');
      expect(result.title).toBe('Warning'); // Preserve original type name (capitalized)
      expect(result.icon).toBe('⚠️');
    });

    it('should return null for regular blockquote', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '这是普通引用块', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).toBeNull();
    });

    it('should handle various callout types with correct icons', () => {
      const testCases = [
        { type: 'tip', expectedIcon: '💡', expectedLabel: '提示' },
        { type: 'danger', expectedIcon: '🚨', expectedLabel: '危险' },
        { type: 'success', expectedIcon: '✅', expectedLabel: '成功' },
        { type: 'question', expectedIcon: '❓', expectedLabel: '问题' },
        { type: 'bug', expectedIcon: '🐛', expectedLabel: 'Bug' },
        { type: 'quote', expectedIcon: '💬', expectedLabel: '引用' },
        { type: 'example', expectedIcon: '📋', expectedLabel: '示例' },
      ];

      for (const { type, expectedIcon, expectedLabel } of testCases) {
        const tokens = [
          { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
          { type: 'paragraph_open', tag: 'p', nesting: 1 },
          { type: 'inline', content: `[!${type}]`, children: [] },
          { type: 'paragraph_close', tag: 'p', nesting: -1 },
          { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
        ];

        const result = converter.detectCallout(tokens, 0);

        expect(result.type).toBe(type);
        expect(result.icon).toBe(expectedIcon);
        expect(result.label).toBe(expectedLabel);
      }
    });

    it('should handle unknown callout type with info fallback icon', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!customtype] Custom Title', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).not.toBeNull();
      expect(result.type).toBe('customtype');
      expect(result.title).toBe('Custom Title');
      expect(result.icon).toBe('ℹ️');
    });

    it('should detect custom Chinese callout type and use info fallback icon', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!学习研究] 研究内容', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).not.toBeNull();
      expect(result.type).toBe('学习研究');
      expect(result.title).toBe('研究内容');
      expect(result.icon).toBe('ℹ️');
      expect(result.label).toBe('学习研究');
    });

    it('should not detect callout when type is only whitespace', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!   ] 标题', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);
      expect(result).toBeNull();
    });

    it('should handle callout with multiline content (only checks first inline)', () => {
      const tokens = [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '[!info] 信息', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content: '这是第二行内容', children: [] },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];

      const result = converter.detectCallout(tokens, 0);

      expect(result).not.toBeNull();
      expect(result.type).toBe('info');
      expect(result.title).toBe('信息');
    });
  });

  describe('renderCalloutOpen', () => {
    it('should generate correct HTML structure', () => {
      const calloutInfo = {
        type: 'note',
        title: '备注标题',
        icon: 'ℹ️',
        label: '备注',
      };

      const html = converter.renderCalloutOpen(calloutInfo);

      expect(html).toContain('<section');
      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #2f6fdd24');
      expect(html).toContain('background: #2f6fdd14');
      expect(html).toContain('color: #2f6fdd');

      // Check header
      expect(html).toContain('ℹ️');
      expect(html).toContain('备注标题');

      // Check content section opens
      expect(html).toContain('padding: 12px 16px');
    });

    it('should use semantic type color for styling', () => {
      const calloutInfo = {
        type: 'warning',
        title: '警告',
        icon: '⚠️',
        label: '警告',
      };

      const html = converter.renderCalloutOpen(calloutInfo);

      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #b26a0024');
      expect(html).toContain('background: #b26a0014');
      expect(html).toContain('color: #b26a00');
    });

    it('should include flex layout for header', () => {
      const calloutInfo = {
        type: 'tip',
        title: '提示',
        icon: '💡',
        label: '提示',
      };

      const html = converter.renderCalloutOpen(calloutInfo);

      expect(html).toContain('display: flex');
      expect(html).toContain('align-items: center');
    });

    it('should escape HTML in callout title', () => {
      const calloutInfo = {
        type: 'note',
        title: '<img src=x onerror=alert(1)>',
        icon: 'ℹ️',
        label: '备注',
      };

      const html = converter.renderCalloutOpen(calloutInfo);

      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).not.toContain('<img src=x onerror=alert(1)>');
    });

    it('should render neutral callout with semantic accent color for known types', () => {
      const neutralTheme = new window.AppleTheme({
        theme: 'wechat',
        themeColor: 'blue',
        fontSize: 3,
        quoteCalloutStyleMode: 'neutral',
      });
      const neutralConverter = new window.AppleStyleConverter(neutralTheme, '', true, null, '');

      const html = neutralConverter.renderCalloutOpen({
        type: 'warning',
        title: '警告',
        icon: '⚠️',
        label: '警告',
      });

      expect(html).toContain('background: #f9f9f9');
      expect(html).toContain('margin: 16px 0 16px 8px');
      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #b26a0024');
      expect(html).toContain('background: #b26a0014');
      expect(html).toContain('color: #b26a00');
    });

    it('should fall back to info semantic color for unknown type in neutral mode', () => {
      const neutralTheme = new window.AppleTheme({
        theme: 'github',
        themeColor: 'green',
        fontSize: 3,
        quoteCalloutStyleMode: 'neutral',
      });
      const neutralConverter = new window.AppleStyleConverter(neutralTheme, '', true, null, '');

      const html = neutralConverter.renderCalloutOpen({
        type: 'custom-type',
        title: '自定义',
        icon: 'ℹ️',
        label: '自定义',
      });

      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #2f6fdd24');
      expect(html).toContain('background: #2f6fdd14');
      expect(html).toContain('color: #2f6fdd');
    });
  });

  describe('renderCalloutOpen - Cross-theme Consistency', () => {
    const calloutInfo = {
      type: 'note',
      title: '备注',
      icon: 'ℹ️',
      label: '备注',
    };

    it('should render semantic card style for serif theme', () => {
      const serifTheme = new window.AppleTheme({
        theme: 'serif',
        themeColor: 'purple',
        fontSize: 3,
      });
      const serifConverter = new window.AppleStyleConverter(serifTheme, '', true, null, '');

      const html = serifConverter.renderCalloutOpen(calloutInfo);

      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #2f6fdd24');
      expect(html).toContain('margin: 16px 0 16px 8px');
      expect(html).not.toContain('text-align: center');
      expect(html).not.toContain('margin: 30px 60px');
    });

    it('should render semantic card style for github theme', () => {
      const githubTheme = new window.AppleTheme({
        theme: 'github',
        themeColor: 'blue',
        fontSize: 3,
      });
      const githubConverter = new window.AppleStyleConverter(githubTheme, '', true, null, '');

      const html = githubConverter.renderCalloutOpen(calloutInfo);

      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #2f6fdd24');
      expect(html).toContain('margin: 16px 0 16px 8px');
      expect(html).not.toContain('text-align: center');
    });

    it('should render semantic card style for wechat theme', () => {
      const wechatTheme = new window.AppleTheme({
        theme: 'wechat',
        themeColor: 'blue',
        fontSize: 3,
      });
      const wechatConverter = new window.AppleStyleConverter(wechatTheme, '', true, null, '');

      const html = wechatConverter.renderCalloutOpen(calloutInfo);

      expect(html).not.toContain('border-left:');
      expect(html).toContain('border: 1px solid #2f6fdd24');
      expect(html).toContain('margin: 16px 0 16px 8px');
      expect(html).not.toContain('text-align: center');
    });

    it('should use consistent semantic color for callout type across themes', () => {
      const wechatTheme = new window.AppleTheme({
        theme: 'wechat',
        themeColor: 'blue',
        fontSize: 3,
      });
      const githubTheme = new window.AppleTheme({
        theme: 'github',
        themeColor: 'blue',
        fontSize: 3,
      });
      const wechatConverter = new window.AppleStyleConverter(wechatTheme, '', true, null, '');
      const githubConverter = new window.AppleStyleConverter(githubTheme, '', true, null, '');

      const wechatHtml = wechatConverter.renderCalloutOpen(calloutInfo);
      const githubHtml = githubConverter.renderCalloutOpen(calloutInfo);

      expect(wechatHtml).toContain('border: 1px solid #2f6fdd24');
      expect(githubHtml).toContain('border: 1px solid #2f6fdd24');
      expect(wechatHtml).not.toContain('border-left:');
      expect(githubHtml).not.toContain('border-left:');
    });

    it('should render serif neutral callouts with the same full semantic card sizing', () => {
      const serifTheme = new window.AppleTheme({
        theme: 'serif',
        themeColor: 'purple',
        fontSize: 3,
        quoteCalloutStyleMode: 'neutral',
      });
      const serifConverter = new window.AppleStyleConverter(serifTheme, '', true, null, '');

      const html = serifConverter.renderCalloutOpen(calloutInfo);

      expect(html).not.toContain('text-align: center');
      expect(html).toContain('margin: 16px 0 16px 8px');
      expect(html).toContain('background: #f9f9f9');
      expect(html).not.toContain('background: #6f42c11F');
    });

    it('should use semantic colors for different callout types in serif theme', () => {
      const serifTheme = new window.AppleTheme({
        theme: 'serif',
        themeColor: 'purple',
        fontSize: 3,
      });
      const serifConverter = new window.AppleStyleConverter(serifTheme, '', true, null, '');

      const warningHtml = serifConverter.renderCalloutOpen({
        type: 'warning',
        title: 'Warning',
        icon: '⚠️',
        label: '警告',
      });
      const tipHtml = serifConverter.renderCalloutOpen({
        type: 'tip',
        title: '小技巧',
        icon: '💡',
        label: '提示',
      });

      expect(warningHtml).toContain('border: 1px solid #b26a0024');
      expect(warningHtml).toContain('color: #b26a00');
      expect(tipHtml).toContain('border: 1px solid #1f8c7a24');
      expect(tipHtml).toContain('color: #1f8c7a');
    });
  });

  describe('Collapsible callouts (fold markers)', () => {
    // Helper: build minimal blockquote tokens for a header line (+ optional body)
    const buildTokens = (headerLine, body = '内容') => {
      const content = body ? `${headerLine}\n${body}` : headerLine;
      const children = body
        ? [{ type: 'text', content: headerLine }, { type: 'softbreak' }, { type: 'text', content: body }]
        : [{ type: 'text', content: headerLine }];
      return [
        { type: 'blockquote_open', tag: 'blockquote', nesting: 1 },
        { type: 'paragraph_open', tag: 'p', nesting: 1 },
        { type: 'inline', content, children },
        { type: 'paragraph_close', tag: 'p', nesting: -1 },
        { type: 'blockquote_close', tag: 'blockquote', nesting: -1 },
      ];
    };

    // --- Parsing: three fold states ---
    it('parses [!note]+ as expanded (collapsed=false) and keeps the title', () => {
      const result = converter.detectCallout(buildTokens('[!note]+ 展开标题'), 0);
      expect(result).not.toBeNull();
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(false);
      expect(result.title).toBe('展开标题');
    });

    it('parses [!note]- as collapsed (collapsed=true) and keeps the title', () => {
      const result = converter.detectCallout(buildTokens('[!note]- 折叠标题'), 0);
      expect(result).not.toBeNull();
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(true);
      expect(result.title).toBe('折叠标题');
    });

    it('parses [!note] without a marker as expanded (collapsed=false)', () => {
      const result = converter.detectCallout(buildTokens('[!note] 普通标题'), 0);
      expect(result).not.toBeNull();
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(false);
      expect(result.title).toBe('普通标题');
    });

    // --- Marker must not leak into type or title ---
    it('keeps the type clean and strips the marker from the title for [!note]- 标题', () => {
      const result = converter.detectCallout(buildTokens('[!note]- 标题'), 0);
      expect(result.type).toBe('note'); // not 'note-'
      expect(result.title).toBe('标题'); // not '- 标题'
      expect(result.collapsed).toBe(true);
    });

    it('keeps the type clean for [!note]+ 标题', () => {
      const result = converter.detectCallout(buildTokens('[!note]+ 标题'), 0);
      expect(result.type).toBe('note'); // not 'note+'
      expect(result.title).toBe('标题'); // not '+ 标题'
    });

    // --- Coexistence with custom titles and custom types ---
    it('handles [!warning]- 注意事项 and removes the whole marker line from the body', () => {
      const tokens = buildTokens('[!warning]- 注意事项', '正文内容');
      const result = converter.detectCallout(tokens, 0);
      expect(result.type).toBe('warning');
      expect(result.icon).toBe('⚠️');
      expect(result.collapsed).toBe(true);
      expect(result.title).toBe('注意事项');
      // marker + title line fully stripped from body content (no leak)
      expect(tokens[2].content).toBe('正文内容');
      expect(tokens[2].content).not.toContain('注意事项');
      expect(tokens[2].content).not.toContain('-');
    });

    it('handles a collapsed custom Chinese type [!学习研究]- 研究内容', () => {
      const result = converter.detectCallout(buildTokens('[!学习研究]- 研究内容'), 0);
      expect(result.type).toBe('学习研究');
      expect(result.collapsed).toBe(true);
      expect(result.title).toBe('研究内容');
      expect(result.icon).toBe('ℹ️'); // info fallback
    });

    it('handles an expanded hyphenated custom type [!custom-type]+ 标题', () => {
      const result = converter.detectCallout(buildTokens('[!custom-type]+ 标题'), 0);
      expect(result.type).toBe('custom-type');
      expect(result.collapsed).toBe(false);
      expect(result.title).toBe('标题');
    });

    // --- Default title when folded/expanded without an explicit title ---
    it('uses the default title for [!note]- with no title (collapsed)', () => {
      const result = converter.detectCallout(buildTokens('[!note]-', ''), 0);
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(true);
      expect(result.title).toBe('Note');
    });

    it('uses the default title for [!warning]+ with no title (expanded)', () => {
      const result = converter.detectCallout(buildTokens('[!warning]+', ''), 0);
      expect(result.type).toBe('warning');
      expect(result.collapsed).toBe(false);
      expect(result.title).toBe('Warning');
    });

    // --- Malformed / boundary inputs: must not crash or misjudge ---
    it('treats a space before the marker as NOT folded ([!note] -)', () => {
      const result = converter.detectCallout(buildTokens('[!note] -'), 0);
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(false); // space before marker => not a fold
      expect(result.title).toBe('-'); // '-' becomes the title
    });

    it('does not crash and treats a repeated marker [!note]++ as expanded', () => {
      let result;
      expect(() => { result = converter.detectCallout(buildTokens('[!note]++'), 0); }).not.toThrow();
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(false); // first char is '+', so expanded
    });

    it('does not crash and treats a repeated marker [!note]-- as collapsed', () => {
      let result;
      expect(() => { result = converter.detectCallout(buildTokens('[!note]--'), 0); }).not.toThrow();
      expect(result.type).toBe('note');
      expect(result.collapsed).toBe(true); // first char is '-', so collapsed
    });

    it('still returns null for a regular blockquote', () => {
      const result = converter.detectCallout(buildTokens('普通引用，没有标记'), 0);
      expect(result).toBeNull();
    });

    it('still returns null when the type is only whitespace, even with a marker ([!   ]- 标题)', () => {
      const result = converter.detectCallout(buildTokens('[!   ]- 标题'), 0);
      expect(result).toBeNull();
    });

    // --- Regression: existing non-folding syntax keeps working ---
    it('marks plain callouts as not collapsed ([!tip] 提示)', () => {
      const result = converter.detectCallout(buildTokens('[!tip] 提示'), 0);
      expect(result.type).toBe('tip');
      expect(result.collapsed).toBe(false);
      expect(result.title).toBe('提示');
      expect(result.icon).toBe('💡');
    });

    // --- Rendering reflects fold state (inline styles only, zero-CSS) ---
    const baseInfo = { type: 'warning', title: '注意事项', icon: '⚠️', label: '警告' };

    it('renders a collapsed callout with the 展开查看 hint and a dimmed body', () => {
      const html = converter.renderCalloutOpen({ ...baseInfo, collapsed: true });
      expect(html).toContain('展开查看');
      expect(html).toContain('color: #8c8c8c'); // body dimmed
      expect(html).not.toContain('color: #595959'); // not the normal body color
      expect(html).not.toContain('class='); // zero-CSS: inline styles only
    });

    it('renders an expanded callout with a full body and no hint', () => {
      const html = converter.renderCalloutOpen({ ...baseInfo, collapsed: false });
      expect(html).not.toContain('展开查看');
      expect(html).toContain('color: #595959'); // normal body color
      expect(html).not.toContain('color: #8c8c8c');
      expect(html).not.toContain('class=');
    });

    it('renders a callout without a collapsed field as expanded', () => {
      const html = converter.renderCalloutOpen(baseInfo);
      expect(html).not.toContain('展开查看');
      expect(html).toContain('color: #595959');
    });

    it('renders a collapsed callout in neutral mode with the hint and a dimmed body', () => {
      const neutralTheme = new window.AppleTheme({
        theme: 'wechat',
        themeColor: 'blue',
        fontSize: 3,
        quoteCalloutStyleMode: 'neutral',
      });
      const neutralConverter = new window.AppleStyleConverter(neutralTheme, '', true, null, '');
      const html = neutralConverter.renderCalloutOpen({ ...baseInfo, collapsed: true });
      expect(html).toContain('展开查看');
      expect(html).toContain('color: #8c8c8c');
      expect(html).toContain('background: #f9f9f9'); // neutral background preserved
      expect(html).not.toContain('class=');
    });

    it('escapes HTML in a collapsed callout title', () => {
      const html = converter.renderCalloutOpen({
        ...baseInfo,
        title: '<img src=x onerror=alert(1)>',
        collapsed: true,
      });
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).not.toContain('<img src=x onerror=alert(1)>');
      expect(html).toContain('展开查看');
    });
  });

  describe('removeBlockquoteParagraphMargins', () => {
    it('should keep a single blockquote paragraph vertically balanced', () => {
      const html = '<blockquote style="padding: 16px;"><p style="font-size: 16px; margin: 0 0 24px 0; text-align: justify;">单段引用</p></blockquote>';

      const result = converter.removeBlockquoteParagraphMargins(html);

      expect(result).toContain('margin: 0;');
      expect(result).not.toContain('0.8em');
    });

    it('should preserve gaps created by blank lines inside blockquotes', () => {
      const html = [
        '<blockquote style="padding: 16px;">',
        '<p style="font-size: 16px; margin: 0 0 24px 0; text-align: justify;">第一段引用</p>',
        '<p style="font-size: 16px; margin: 0 0 24px 0; text-align: justify;">第二段引用</p>',
        '</blockquote>',
      ].join('');

      const result = converter.removeBlockquoteParagraphMargins(html);

      expect(result).toContain('margin: 0 0 0.8em 0; text-align: justify;">第一段引用');
      expect(result).toContain('margin: 0; text-align: justify;">第二段引用');
    });

    it('should not count nested callout paragraphs as outer blockquote paragraphs', () => {
      const html = [
        '<blockquote style="padding: 16px;">',
        '<p style="font-size: 16px; margin: 0 0 24px 0; text-align: justify;">外层引用</p>',
        '<section style="margin: 16px 0 16px 8px;">',
        '<section style="padding: 12px 16px;">',
        '<p style="font-size: 16px; margin: 0 0 24px 0; text-align: justify;">嵌套 callout</p>',
        '</section>',
        '</section>',
        '</blockquote>',
      ].join('');

      const result = converter.removeBlockquoteParagraphMargins(html);

      expect(result).toContain('margin: 0; text-align: justify;">外层引用');
      expect(result).toContain('margin: 0; text-align: justify;">嵌套 callout');
      expect(result).not.toContain('外层引用</p><section style="margin: 16px 0 16px 8px;"><section style="padding: 12px 16px;"><p style="font-size: 16px; margin: 0 0 0.8em 0;');
    });
  });

  describe('Integration: convert() and Marker Preservation', () => {
    // For these tests, we need a slightly more functional markdown-it mock
    // that actually uses our rules
    beforeEach(() => {
      const rules = {};
      const env = {};
      converter.md = {
        renderer: { rules },
        render: vi.fn((md) => {
          // Simple mock-render that simulates our rule behavior for specific test strings
          if (md.includes('> [!note]')) {
             const open = rules.blockquote_open([{type:'blockquote_open'}], 0, {}, env);
             const close = rules.blockquote_close([{type:'blockquote_close'}], 0, {}, env);
             return `${open}<p>Content</p>${close}`;
          }
          if (md.includes('[!preserve]')) {
             return `<p>[!preserve] text</p>`;
          }
          return md;
        })
      };
      // Re-setup rules on the mock
      converter.setupRenderRules();
    });

    it('should properly manage stack for nested blockquotes', () => {
      const env = { _calloutStack: [] };
      const rules = converter.md.renderer.rules;

      // Layer 1: Callout
      vi.spyOn(converter, 'detectCallout').mockReturnValueOnce({ type: 'note' });
      const html1 = rules.blockquote_open([{type:'blockquote_open'}], 0, {}, env);

      // Layer 2: Regular quote
      vi.spyOn(converter, 'detectCallout').mockReturnValueOnce(null);
      const html2 = rules.blockquote_open([{type:'blockquote_open'}], 0, {}, env);

      expect(env._calloutStack.length).toBe(2);
      expect(env._calloutStack[0]).not.toBeNull(); // note
      expect(env._calloutStack[1]).toBeNull();    // regular

      // Close layer 2
      const close2 = rules.blockquote_close([], 0, {}, env);
      expect(close2).toBe('</blockquote>');

      // Close layer 1
      const close1 = rules.blockquote_close([], 0, {}, env);
      expect(close1).toBe('</section></section>');

      expect(env._calloutStack.length).toBe(0);
    });

    it('should preserve [!type] markers in regular paragraphs (Regression Fix)', async () => {
      const markdown = 'This is [!preserve] text, not a callout.';
      const html = await converter.convert(markdown);
      expect(html).toContain('[!preserve]');
    });
  });
});

describe('Classic Theme Blockquote Style Differentiation', () => {
  it('should apply different styles for wechat theme blockquote vs H3', () => {
    const theme = new window.AppleTheme({
      theme: 'wechat',
      themeColor: 'blue',
      fontSize: 3,
    });

    const blockquoteStyle = theme.getStyle('blockquote');
    const h3Style = theme.getStyle('h3');

    expect(blockquoteStyle).toContain('background: #f8fafc');
    expect(blockquoteStyle).toContain('border-left: 3px solid #0366d699');
    expect(blockquoteStyle).not.toContain('border: 1px solid');

    expect(h3Style).toContain('border-left: 3px solid #0366d6');
    expect(h3Style).toContain('background: #0366d60A');
    expect(h3Style).toContain('padding: 6px 10px');
  });

  it('should NOT apply special blockquote style for github theme', () => {
    const theme = new window.AppleTheme({
      theme: 'github',
      themeColor: 'blue',
      fontSize: 3,
    });

    const blockquoteStyle = theme.getStyle('blockquote');

    // Github theme should use standard blockquote style without the special margin
    expect(blockquoteStyle).toContain('margin: 16px 0');
    expect(blockquoteStyle).not.toMatch(/margin.*0.*0.*4px/); // No 4px offset pattern
  });

  it('should keep regular serif blockquotes distinct from callout cards', () => {
    const theme = new window.AppleTheme({
      theme: 'serif',
      themeColor: 'purple',
      fontSize: 3,
    });

    const blockquoteStyle = theme.getStyle('blockquote');

    expect(blockquoteStyle).not.toContain('border-left:');
    expect(blockquoteStyle).toContain('font-family: \'Times New Roman\', Georgia, \'SimSun\', serif');
    expect(blockquoteStyle).toContain('width: 92%');
    expect(blockquoteStyle).toContain('border-top: 1px solid #6f42c155');
    expect(blockquoteStyle).toContain('border-bottom: 1px solid #6f42c155');
    expect(blockquoteStyle).not.toContain('text-align: center');
    expect(blockquoteStyle).not.toContain('border: 1px solid');
  });

  it('should use theme color in blockquote border', () => {
    const theme = new window.AppleTheme({
      theme: 'wechat',
      themeColor: 'green',
      fontSize: 3,
    });

    const greenColor = window.AppleTheme.THEME_COLORS.green;
    const blockquoteStyle = theme.getStyle('blockquote');

    expect(blockquoteStyle).toContain(`border-left: 3px solid ${greenColor}99`);
  });

  it('should differentiate blockquote from H3 visually in wechat theme', () => {
    const theme = new window.AppleTheme({
      theme: 'wechat',
      themeColor: 'blue',
      fontSize: 3,
    });

    const blockquoteStyle = theme.getStyle('blockquote');
    const h3Style = theme.getStyle('h3');

    expect(blockquoteStyle).toContain('background: #f8fafc');
    expect(blockquoteStyle).toContain('border-left: 3px solid #0366d699');
    expect(blockquoteStyle).not.toContain('border: 1px solid');
    expect(h3Style).toContain('border-left: 3px solid #0366d6');
    expect(h3Style).toContain('background: #0366d60A');
    expect(h3Style).not.toContain('background: #f8fafc');
  });
});

describe('Neutral Quote And Callout Style Mode', () => {
  it('should use neutral blockquote background with slight indent in wechat theme', () => {
    const theme = new window.AppleTheme({
      theme: 'wechat',
      themeColor: 'blue',
      fontSize: 3,
      quoteCalloutStyleMode: 'neutral',
    });

    const blockquoteStyle = theme.getStyle('blockquote');

    expect(blockquoteStyle).toContain('background: #f9f9f9');
    expect(blockquoteStyle).toContain('margin: 16px 0 16px 8px');
    expect(blockquoteStyle).toContain('border-left: 3px solid #d9d9d9');
    expect(blockquoteStyle).not.toContain('99');
  });

  it('should keep serif blockquote unmarked in neutral mode', () => {
    const theme = new window.AppleTheme({
      theme: 'serif',
      themeColor: 'purple',
      fontSize: 3,
      quoteCalloutStyleMode: 'neutral',
    });

    const blockquoteStyle = theme.getStyle('blockquote');

    expect(blockquoteStyle).not.toContain('border-left:');
    expect(blockquoteStyle).toContain('background: #f9f9f9');
    expect(blockquoteStyle).toContain('border-top: 1px solid #d9d9d9');
    expect(blockquoteStyle).toContain('border-bottom: 1px solid #d9d9d9');
    expect(blockquoteStyle).toContain('border-radius: 4px');
    expect(blockquoteStyle).not.toContain('border: 1px solid');
  });
});

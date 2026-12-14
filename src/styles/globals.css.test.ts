import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('globals.css theme tokens', () => {
  const cssPath = join(__dirname, 'globals.css');
  const css = readFileSync(cssPath, 'utf-8');

  it('defines all shadcn/ui semantic color tokens', () => {
    const requiredTokens = [
      '--color-background',
      '--color-foreground',
      '--color-popover',
      '--color-popover-foreground',
      '--color-primary',
      '--color-primary-foreground',
      '--color-secondary',
      '--color-secondary-foreground',
      '--color-destructive',
      '--color-destructive-foreground',
      '--color-muted',
      '--color-muted-foreground',
      '--color-accent',
      '--color-accent-foreground',
      '--color-border',
      '--color-input',
      '--color-ring',
    ];
    requiredTokens.forEach((token) => {
      expect(css).toContain(token);
    });
  });

  it('uses valid CSS color values (not bare HSL triplets)', () => {
    const themeBlock = css.match(/@theme\s*\{[\s\S]*?\}/)?.[0];
    expect(themeBlock).toBeDefined();
    if (!themeBlock) return;

    // Extract all --color-* declarations inside @theme
    const colorDeclarations = themeBlock.match(/--color-[a-z-]+:\s*([^;]+);/g);
    expect(colorDeclarations).toBeDefined();

    colorDeclarations?.forEach((decl: string) => {
      const value = decl.split(':')[1]?.replace(';', '').trim();
      // Valid CSS color: hex (#...), hsl(), rgb(), oklch(), oklab(), color(), etc.
      // Invalid: bare HSL triplet like "0 62.8% 30.6%" without hsl() wrapper
      expect(value).toMatch(
        /^(#[\da-f]{3,8}|hsl\(|rgb\(|oklch\(|oklab\(|color\(|currentcolor|transparent)/i
      );
    });
  });

  it('defines destructive semantic tokens for Button variants', () => {
    expect(css).toContain('--color-destructive');
    expect(css).toContain('--color-destructive-foreground');
    expect(css).toContain('--color-destructive-hover');
    expect(css).toContain('--color-destructive-subtle');
    expect(css).toContain('--color-destructive-text');
  });
});

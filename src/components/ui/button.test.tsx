/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from './button';

describe('Button', () => {
  it('renders default variant with base styles', () => {
    render(<Button>Default</Button>);
    const btn = screen.getByRole('button', { name: 'Default' });
    expect(btn.getAttribute('class')).toContain('cursor-pointer');
    expect(btn.getAttribute('class')).toContain('gap-1.5');
    expect(btn.getAttribute('class')).toContain('rounded-lg');
    expect(btn.getAttribute('class')).toContain('bg-primary');
    expect(btn.getAttribute('class')).toContain('text-primary-foreground');
  });

  it('renders destructive variant with solid fill', () => {
    render(<Button variant="destructive">Delete</Button>);
    const btn = screen.getByRole('button', { name: 'Delete' });
    expect(btn.getAttribute('class')).toContain('bg-destructive');
    expect(btn.getAttribute('class')).toContain('text-destructive-foreground');
  });

  it('renders destructive-subtle variant with translucent border', () => {
    render(<Button variant="destructive-subtle">Delete Subtle</Button>);
    const btn = screen.getByRole('button', { name: 'Delete Subtle' });
    expect(btn.getAttribute('class')).toContain('border');
    expect(btn.getAttribute('class')).toContain('bg-destructive-text/10');
    expect(btn.getAttribute('class')).toContain('text-destructive-text');
  });

  it('renders secondary variant', () => {
    render(<Button variant="secondary">Secondary</Button>);
    const btn = screen.getByRole('button', { name: 'Secondary' });
    expect(btn.getAttribute('class')).toContain('bg-secondary');
    expect(btn.getAttribute('class')).toContain('text-secondary-foreground');
  });

  it('renders outline variant', () => {
    render(<Button variant="outline">Outline</Button>);
    const btn = screen.getByRole('button', { name: 'Outline' });
    expect(btn.getAttribute('class')).toContain('border');
    expect(btn.getAttribute('class')).toContain('border-input');
  });

  it('renders ghost variant', () => {
    render(<Button variant="ghost">Ghost</Button>);
    const btn = screen.getByRole('button', { name: 'Ghost' });
    expect(btn.getAttribute('class')).toContain('hover:bg-accent');
  });

  it('renders disabled button', () => {
    render(<Button disabled>Disabled</Button>);
    const btn = screen.getByRole('button', { name: 'Disabled' }) as HTMLButtonElement;
    expect(btn.getAttribute('class')).toContain('disabled:cursor-not-allowed');
    expect(btn.disabled).toBe(true);
  });

  it('renders icon+text with gap', () => {
    render(
      <Button variant="destructive-subtle">
        <span>Delete</span>
      </Button>
    );
    const btn = screen.getByRole('button');
    expect(btn.getAttribute('class')).toContain('gap-1.5');
  });
});

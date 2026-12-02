import { act, cleanup, render, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { FlagIcon, FlagProvider } from '../src/ui/primitives/flag-icon-view';
import { numRuns } from './arbitraries';

const CONFIGURED = ['GB', 'UA'] as const;

afterEach(cleanup);

const renderCode = (code: string): HTMLElement => {
  const { container } = render(
    <FlagProvider codes={CONFIGURED}>
      <FlagIcon code={code} />
    </FlagProvider>,
  );
  return container.firstElementChild as HTMLElement;
};

const expectOneOf = (root: HTMLElement, expectFlag: boolean | null): void => {
  expect(root.getAttribute('aria-hidden')).toBe('true');
  const svgs = root.querySelectorAll('svg');
  expect(svgs).toHaveLength(1);
  if (expectFlag !== null) expect(root.getAttribute('data-flag') === 'fallback').toBe(!expectFlag);
};

const arbCode = fc.oneof(
  fc.string({ unit: 'binary' }),
  fc.string(),
  fc.constantFrom('gb', 'Gb', 'gB', 'GB', 'ua', 'Ua', 'UA', ' gb ', 'ZZ', '', 'GBR', 'G1'),
  fc.stringMatching(/^[a-zA-Z]{2}$/),
);

describe('ui-P63 flag-icon: FlagIcon never throws and returns a flag or the fallback', () => {
  // Feature: ui-visual-refresh, Property 4: Flag_Icon never throws and always returns a flag or the fallback
  it('ui-P63 flag-icon: any string renders exactly one flag or fallback, hidden from assistive tech', async () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 14.4, 14.5**
    await fc.assert(
      fc.asyncProperty(arbCode, async (code) => {
        const root = renderCode(code);
        // Let the provider's loading effect settle; the result is a flag or the fallback.
        await act(async () => {
          await Promise.resolve();
        });
        expectOneOf(root, null);
        cleanup();
      }),
      { numRuns },
    );
  });

  it('renders a flag for configured codes in any case', async () => {
    for (const code of ['GB', 'ua', 'Gb']) {
      const root = renderCode(code);
      await waitFor(() => expect(root.getAttribute('data-flag')).not.toBe('fallback'));
      expectOneOf(root, true);
      cleanup();
    }
  });

  it('renders the fallback for unknown, empty and over-long codes', () => {
    for (const code of ['ZZ', '', 'GBR']) {
      const root = renderCode(code);
      expectOneOf(root, false);
      cleanup();
    }
  });

  it('renders the fallback without a provider', () => {
    const { container } = render(<FlagIcon code="GB" />);
    expectOneOf(container.firstElementChild as HTMLElement, false);
  });
});

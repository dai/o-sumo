import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useArchiveDocument } from './use-archive-document';
import { primeArchiveDocuments, resetPastArchiveDocumentsForTests } from './archive-client';
import { primeCommittedArchives, readCommittedArchiveDocuments } from '../test/prime-archives';

function Probe({ monthKey }: { monthKey: string }) {
  const { document, error, loading } = useArchiveDocument(monthKey);
  if (error) return <p role="alert">error</p>;
  if (loading || !document) return <p role="status">loading</p>;
  return <p>loaded {document.monthKey}</p>;
}

describe('useArchiveDocument', () => {
  it('clears a previous month error when navigating to an already cached month', async () => {
    resetPastArchiveDocumentsForTests();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    try {
      const { rerender } = render(<Probe monthKey="202609" />);
      await screen.findByRole('alert');

      primeArchiveDocuments(
        readCommittedArchiveDocuments().filter((document) => document.monthKey === '202605'),
      );
      rerender(<Probe monthKey="202605" />);

      await waitFor(() => {
        expect(screen.getByText('loaded 202605')).toBeInTheDocument();
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      fetchMock.mockRestore();
      primeCommittedArchives();
    }
  });
});

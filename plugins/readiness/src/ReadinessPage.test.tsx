import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';
import { renderInTestApp } from '@backstage/frontend-test-utils';
import { readinessApiRef } from './api';
import { ReadinessPage } from './ReadinessPage';

describe('ReadinessPage', () => {
  it('renders the scorecard heading', async () => {
    const mockApi = {
      getScores: jest.fn().mockResolvedValue({
        ok: true,
        scores: [],
        threshold: 80,
      }),
      refreshScores: jest.fn().mockResolvedValue({ ok: true }),
    };

    renderInTestApp(<ReadinessPage />, {
      apis: [[readinessApiRef, mockApi]],
    });

    expect(
      await screen.findByText('Service Readiness Scorecard'),
    ).toBeInTheDocument();
  });
});

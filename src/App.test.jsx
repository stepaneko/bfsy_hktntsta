import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App', () => {
  it('renders application heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Výpůjčky vybavení' })).toBeInTheDocument();
  });
});

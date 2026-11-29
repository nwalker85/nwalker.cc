import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ShippedPage from '../shipped/page'

describe('Shipped page', () => {
  it('renders the executive header and metrics', () => {
    render(<ShippedPage />)
    expect(screen.getByText('Evidentiary Record')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Shipped' })).toBeTruthy()
    expect(screen.getByText('Delivery Metrics')).toBeTruthy()
    expect(screen.getByText('Dated Ships')).toBeTruthy()
    expect(screen.getByText(/320 capabilities delivered across 26 active weeks/)).toBeTruthy()
  })

  it('renders filter controls and spheres', () => {
    render(<ShippedPage />)
    expect(screen.getByPlaceholderText(/Filter by capability/i)).toBeTruthy()
    expect(screen.getByText('All Spheres')).toBeTruthy()
    expect(screen.getByText('Execution')).toBeTruthy()
    expect(screen.getByText('Platform')).toBeTruthy()
    expect(screen.getByText('Topology')).toBeTruthy()
  })

  it('renders the 12-month contribution heatmap and isolates a shipped day', () => {
    render(<ShippedPage />)
    expect(screen.getByText('Delivery Heatmap')).toBeTruthy()
    expect(screen.getByText('59,032')).toBeTruthy()
    expect(screen.getByText(/contributions in the last year/)).toBeTruthy()
    expect(screen.getByText(/20,953 GitHub · 38,079 Forgejo/)).toBeTruthy()
    expect(screen.getByText('Contributions (12 mo)')).toBeTruthy()
    expect(screen.getByText(/59,032 across GitHub and Forgejo/)).toBeTruthy()

    const day = screen.getByRole('button', { name: /November 24, 2026/ })
    fireEvent.click(day)
    expect(screen.getByText(/Showing 2 of 320 capabilities/)).toBeTruthy()

    fireEvent.click(day)
    expect(screen.getByText(/Showing 320 of 320 capabilities/)).toBeTruthy()
  })

  it('filters results when searching', () => {
    render(<ShippedPage />)
    const input = screen.getByPlaceholderText(/Filter by capability/i)
    fireEvent.change(input, { target: { value: 'Domain Intelligence Schema' } })

    expect(screen.getByText(/Showing 4 of 320 capabilities/)).toBeTruthy()
    expect(screen.getByText(/Automated Domain Intelligence Schema CDN deployment/)).toBeTruthy()
  })
})

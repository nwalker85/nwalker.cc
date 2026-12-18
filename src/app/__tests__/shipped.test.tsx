import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ShippedPage from '../shipped/page'
import shippedData from '@/data/shipped.json'

const ships = shippedData as { id: string; date: string; week: string; shipped: string; impact: string; repos: string[]; milestoneTitle?: string; milestoneShort?: string }[]
const total = ships.length
const activeWeeks = new Set(ships.map((item) => item.week)).size

describe('Shipped page', () => {
  it('renders the executive header and metrics', () => {
    render(<ShippedPage />)
    expect(screen.getByText('Evidentiary Record')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Shipped' })).toBeTruthy()
    expect(screen.getByText('Delivery Metrics')).toBeTruthy()
    expect(screen.getByText('Dated Ships')).toBeTruthy()
    expect(
      screen.getByText(
        new RegExp(`${total} capabilities delivered across ${activeWeeks} active weeks`),
      ),
    ).toBeTruthy()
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
    expect(screen.getByText('56,966')).toBeTruthy()
    expect(screen.getByText(/contributions in the last year/)).toBeTruthy()
    expect(screen.getByText(/20,954 GitHub · 36,012 Forgejo/)).toBeTruthy()
    expect(screen.getByText('Contributions (12 mo)')).toBeTruthy()
    expect(screen.getByText(/56,966 across GitHub and Forgejo/)).toBeTruthy()

    const day = screen.getByRole('button', { name: /November 24, 2026/ })
    fireEvent.click(day)
    expect(screen.getByText(new RegExp(`Showing 2 of ${total} capabilities`))).toBeTruthy()

    fireEvent.click(day)
    expect(screen.getByText(new RegExp(`Showing ${total} of ${total} capabilities`))).toBeTruthy()
  })

  it('filters results when searching', () => {
    render(<ShippedPage />)
    const input = screen.getByPlaceholderText(/Filter by capability/i)
    fireEvent.change(input, { target: { value: 'Domain Intelligence Schema' } })

    const q = 'domain intelligence schema'
    const expected = ships.filter(
      (item) =>
        item.shipped.toLowerCase().includes(q) ||
        item.impact.toLowerCase().includes(q) ||
        item.repos.some((r) => r.toLowerCase().includes(q)) ||
        ((item.milestoneTitle || '').toLowerCase().includes(q) ||
          (item.milestoneShort || '').toLowerCase().includes(q)),
    ).length
    expect(screen.getByText(new RegExp(`Showing ${expected} of ${total} capabilities`))).toBeTruthy()
    expect(screen.getByText(/Automated Domain Intelligence Schema CDN deployment/)).toBeTruthy()
  })
})

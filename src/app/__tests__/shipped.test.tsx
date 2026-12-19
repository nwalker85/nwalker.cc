import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ShippedPage from '../shipped/page'
import shippedData from '@/data/shipped.json'

const ships = shippedData as { id: string; date: string; week: string; shipped: string; impact: string; repos: string[]; milestoneTitle?: string; milestoneShort?: string }[]
const total = ships.length

describe('Shipped page', () => {
  it('leads with delivery volume and data-driven scope', () => {
    render(<ShippedPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Shipped' })).toBeTruthy()
    expect(screen.getByText('Production capability, delivered continuously.')).toBeTruthy()
    expect(screen.getByRole('img', { name: /Monthly shipped capabilities:/ })).toBeTruthy()
    expect(screen.getByText('Contributions')).toBeTruthy()
    expect(screen.getByText('Active ship days')).toBeTruthy()
    expect(screen.getByText('Repositories')).toBeTruthy()
    expect(screen.getAllByText('Annualized velocity').length).toBeGreaterThan(0)
    expect(screen.getByText('Breadth, not just volume.')).toBeTruthy()
  })

  it('renders filter controls and spheres', () => {
    render(<ShippedPage />)
    expect(screen.getByPlaceholderText(/Filter by capability/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'All Spheres', exact: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Execution', exact: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Platform', exact: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Topology', exact: true })).toBeTruthy()
  })

  it('renders the 12-month contribution heatmap and isolates a shipped day', () => {
    render(<ShippedPage />)
    expect(screen.getByText('Delivery Heatmap')).toBeTruthy()
    expect(screen.getAllByText(/\d{1,3}(,\d{3})+/).length).toBeGreaterThan(0)
    expect(screen.getByText(/contributions in the last year/)).toBeTruthy()
    expect(screen.getByText(/\d{1,3}(,\d{3})* GitHub · \d{1,3}(,\d{3})* Forgejo/)).toBeTruthy()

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

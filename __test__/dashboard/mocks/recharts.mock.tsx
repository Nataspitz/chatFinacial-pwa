import type { JSX } from 'react'
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'

type GenericProps = Record<string, unknown> & {
  children?: ReactNode
}

let latestAreaChartData: Array<Record<string, unknown>> = []
let areas: GenericProps[] = []
let tooltipPointIndex = 0

const Wrap = ({ testId, children }: { testId: string; children?: ReactNode }): JSX.Element => (
  <div data-testid={testId}>{children}</div>
)

export const __rechartsMock = {
  reset(): void {
    latestAreaChartData = []
    areas = []
    tooltipPointIndex = 0
  },
  setTooltipPointIndex(index: number): void {
    tooltipPointIndex = index
  },
  getLatestAreaChartData(): Array<Record<string, unknown>> {
    return latestAreaChartData
  },
  getAreas(): GenericProps[] {
    return areas
  }
}

export const ResponsiveContainer = ({ children }: GenericProps): JSX.Element => (
  <Wrap testId="mock-responsive-container">{children}</Wrap>
)

export const CartesianGrid = (): JSX.Element => <Wrap testId="mock-cartesian-grid" />

export const XAxis = (): JSX.Element => <Wrap testId="mock-xaxis" />

export const YAxis = (): JSX.Element => <Wrap testId="mock-yaxis" />

export const AreaChart = ({ data, children }: GenericProps): JSX.Element => {
  latestAreaChartData = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : []
  return <svg data-testid="mock-areachart"><foreignObject>{children}</foreignObject></svg>
}

export const Tooltip = ({ content }: GenericProps): JSX.Element => {
  const point = latestAreaChartData[tooltipPointIndex]
  if (point && typeof content === 'function') return content({ active: true, payload: [{ payload: point }] })
  const renderedContent =
    point && isValidElement(content)
      ? cloneElement(content as ReactElement<Record<string, unknown>>, {
          active: true,
          payload: [{ payload: point }],
          label: String(point.label ?? '')
        })
      : null

  return <Wrap testId="mock-tooltip">{renderedContent}</Wrap>
}

export const ReferenceLine = () => null
export const Area = (props: GenericProps): JSX.Element => {
  areas.push(props)
  return <Wrap testId="mock-area" />
}

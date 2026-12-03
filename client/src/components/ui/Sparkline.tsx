import { Line, LineChart, YAxis } from 'recharts'

export function Sparkline({
  data,
  color = '#10B981',
  width = 96,
  height = 30,
  label,
}: {
  data: number[]
  color?: string
  width?: number
  height?: number
  label: string
}) {
  const points = data.map((v, i) => ({ i, v }))
  return (
    <div role="img" aria-label={label} style={{ width, height }}>
      <LineChart width={width} height={height} data={points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </div>
  )
}

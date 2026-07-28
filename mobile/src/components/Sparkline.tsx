import React from 'react';
import Svg, { Polyline } from 'react-native-svg';

interface Props {
  series: number[];
  color: string;
  width: number;
  height: number;
}

/** 당일 흐름을 보여주는 미니 차트. 점이 부족하면 아무것도 그리지 않습니다. */
export function Sparkline({ series, color, width, height }: Props) {
  if (series.length < 3) return null;

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const padding = 2;

  const points = series
    .map((value, index) => {
      const x = (index / (series.length - 1)) * width;
      const y = padding + (1 - (value - min) / span) * (height - padding * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={0.55}
      />
    </Svg>
  );
}

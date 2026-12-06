import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface RatingDistributionChartProps {
  scores: number[];
}

export default function RatingDistributionChart({ scores }: RatingDistributionChartProps) {
  const buckets = Array.from({ length: 10 }, (_, idx) => {
    const target = idx + 1;
    return scores.filter((s) => Math.round(s) === target).length;
  });

  const data = {
    labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
    datasets: [
      {
        data: buckets,
        backgroundColor: buckets.map((_, idx) => (idx >= 7 ? '#20202E' : '#9E85AB')),
        hoverBackgroundColor: '#7B6189',
        borderRadius: 6,
        borderSkipped: false,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#20202E',
        titleColor: '#9E85AB',
        bodyColor: '#F5F3F8',
        padding: 8,
        cornerRadius: 8,
        displayColors: false,
        callbacks: {
          title: (items) => `${items[0].label} ★`,
          label: (ctx) => `${ctx.parsed.y} ${ctx.parsed.y === 1 ? 'álbum' : 'álbumes'}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: '#8B879E',
          font: { family: "'JetBrains Mono', monospace", size: 10 },
        },
      },
      y: {
        display: false,
        beginAtZero: true,
      },
    },
  };

  return (
    <div className="h-28 w-full">
      <Bar data={data} options={options} />
    </div>
  );
}

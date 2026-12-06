import React, { useState } from 'react';
import { Star } from 'lucide-react';

interface StarRating10Props {
  value: number | null;
  onChange?: (val: number | null) => void;
  size?: 'sm' | 'md';
  readonly?: boolean;
  accentColor?: string;
}

export default function StarRating10({
  value,
  onChange,
  size = 'sm',
  readonly = false,
  accentColor = '#7B6189',
}: StarRating10Props) {
  const [hovered, setHovered] = useState<number | null>(null);

  const activeValue = hovered ?? (value !== null ? Math.round(value) : 0);
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div
      className="inline-flex items-center gap-0.5"
      onMouseLeave={() => !readonly && setHovered(null)}
    >
      {Array.from({ length: 10 }, (_, idx) => {
        const starNum = idx + 1;
        const filled = starNum <= activeValue;

        if (readonly) {
          return (
            <Star
              key={starNum}
              style={{ color: filled ? accentColor : 'currentColor' }}
              className={`${iconSize} ${filled ? 'fill-current' : 'opacity-20'}`}
            />
          );
        }

        return (
          <button
            key={starNum}
            type="button"
            aria-label={`${starNum} de 10 estrellas`}
            onMouseEnter={() => setHovered(starNum)}
            onClick={() => onChange?.(value === starNum ? null : starNum)}
            className="p-0.5 transition-transform duration-150 hover:scale-125 cursor-pointer focus:outline-none"
          >
            <Star
              className={`${iconSize} transition-colors ${
                filled
                  ? 'fill-[#7B6189] text-[#7B6189]'
                  : 'text-[#8B879E]/35 hover:text-[#9E85AB]'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

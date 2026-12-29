import React, { useState } from 'react';
import {
  BookOpen,
  Box,
  Camera,
  Dumbbell,
  Laptop,
  Tent,
  Utensils,
  Wrench,
} from 'lucide-react';
import type { ItemCategory } from '../types';

interface Props {
  src?: string;
  alt: string;
  category: ItemCategory;
  className?: string;
}

const CATEGORY_ICON: Record<ItemCategory, React.ComponentType<{ className?: string }>> = {
  'Camera & AV': Camera,
  Tools: Wrench,
  'Camping & Outdoor': Tent,
  Electronics: Laptop,
  'Books & Media': BookOpen,
  Kitchen: Utensils,
  Sports: Dumbbell,
  Other: Box,
};

export const ItemThumbnail: React.FC<Props> = ({ src, alt, category, className = 'w-14 h-14' }) => {
  const [failed, setFailed] = useState(false);
  const Icon = CATEGORY_ICON[category] || Box;

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-[#EEF2F1] dark:bg-[#1A2E2B] text-[#134E4A] dark:text-[#2DD4BF] flex items-center justify-center shrink-0 border border-[#DCE4E2] dark:border-[#24403B]`}
        aria-label={alt}
      >
        <Icon className="w-5 h-5 opacity-85" />
      </div>
    );
  }

  return (
    <div className={`${className} rounded-xl overflow-hidden bg-[#ECEFED] dark:bg-[#1E2733] shrink-0 border border-[#E4E7EC] dark:border-[#242E3A]`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

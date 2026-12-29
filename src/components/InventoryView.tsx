import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import { CATEGORIES, type InventoryItem } from '../types';
import { ItemThumbnail } from './ItemThumbnail';

interface Props {
  items: InventoryItem[];
  loading: boolean;
  onAddItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onLendItem: (itemId: string) => void;
  onBookItem: (itemId: string) => void;
}

export const InventoryView: React.FC<Props> = ({
  items,
  loading,
  onAddItem,
  onEditItem,
  onLendItem,
  onBookItem,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [availability, setAvailability] = useState<'all' | 'available' | 'out'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (availability === 'available' && item.quantityAvailable === 0) return false;
      if (availability === 'out' && item.quantityAvailable > 0) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.assetCode.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, query, category, availability]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items, codes, or shelves..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#131920] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/20 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 bg-[#ECEEF0] dark:bg-[#131920] border border-transparent dark:border-[#242E3A] rounded-xl">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'available', label: 'Available' },
                { id: 'out', label: 'Out' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setAvailability(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  availability === opt.id
                    ? 'bg-white dark:bg-[#1E2733] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={onAddItem}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add item
          </button>
        </div>
      </div>

      {/* Category filter scroll row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {['All', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat
                ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14]'
                : 'bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="h-64 rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
            {items.length === 0 ? 'No items in your inventory yet.' : 'No items match your filters.'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            {items.length === 0
              ? 'Add cameras, tools, camping gear, or anything you lend out.'
              : 'Try clearing the search query or switching categories.'}
          </p>
          {items.length === 0 && (
            <button
              onClick={onAddItem}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] cursor-pointer"
            >
              Add item
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl divide-y divide-[#EAECF0] dark:divide-[#242E3A] overflow-hidden">
          {/* Desktop table header */}
          <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 bg-[#F9FAFB] dark:bg-[#0F141B] text-xs font-medium text-[#525866] dark:text-[#9CA3AF]">
            <div className="col-span-5">Item</div>
            <div className="col-span-2">Location</div>
            <div className="col-span-2 text-right">Stock</div>
            <div className="col-span-3 text-right">Actions</div>
          </div>

          {filtered.map((item) => {
            const isOut = item.quantityAvailable === 0;
            return (
              <div
                key={item.id}
                className="p-4 sm:px-5 sm:py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center hover:bg-[#FCFCFD] dark:hover:bg-[#18202A] transition-colors"
              >
                <div className="md:col-span-5 flex items-center gap-3.5 min-w-0">
                  <ItemThumbnail
                    src={item.imageUrl}
                    alt={item.name}
                    category={item.category}
                    className="w-14 h-14"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">{item.name}</p>
                    <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 truncate">
                      {item.assetCode ? (
                        <span className="font-mono text-[#374151] dark:text-[#CBD5E1]">{item.assetCode}</span>
                      ) : null}
                      {item.assetCode ? ' · ' : ''}
                      {item.category} · {item.condition}
                    </p>
                    <p className="md:hidden text-xs text-[#525866] dark:text-[#9CA3AF] mt-1 tabular-nums">
                      {item.location ? `${item.location} · ` : ''}
                      <span
                        className={
                          isOut
                            ? 'text-[#B45309] dark:text-[#FBBF24] font-medium'
                            : 'text-[#15803D] dark:text-[#4ADE80] font-medium'
                        }
                      >
                        {item.quantityAvailable} of {item.quantityTotal} available
                      </span>
                    </p>
                  </div>
                </div>

                <div className="hidden md:block md:col-span-2 text-sm text-[#525866] dark:text-[#9CA3AF] truncate">
                  {item.location || '—'}
                </div>

                <div className="hidden md:block md:col-span-2 text-right tabular-nums">
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                    {item.quantityAvailable} / {item.quantityTotal}
                  </p>
                  <p
                    className={`text-xs ${
                      isOut
                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                        : 'text-[#15803D] dark:text-[#4ADE80]'
                    }`}
                  >
                    {isOut ? 'All checked out' : 'Available'}
                  </p>
                </div>

                <div className="md:col-span-3 flex items-center md:justify-end gap-2">
                  <button
                    onClick={() => onLendItem(item.id)}
                    disabled={isOut}
                    className="flex-1 md:flex-none min-h-[42px] md:min-h-[38px] px-3.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    Lend
                  </button>
                  <button
                    onClick={() => onBookItem(item.id)}
                    disabled={isOut}
                    className="flex-1 md:flex-none min-h-[42px] md:min-h-[38px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-[#111827] dark:text-[#F3F4F6] text-xs font-medium hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    Book
                  </button>
                  <button
                    onClick={() => onEditItem(item)}
                    aria-label={`Edit ${item.name}`}
                    className="min-h-[42px] min-w-[42px] md:min-h-[38px] md:min-w-[38px] flex items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  CATEGORIES,
  CONDITIONS,
  LIMITS,
  type InventoryItem,
  type ItemCategory,
  type ItemCondition,
} from '../types';
import type { ItemFormPayload } from '../services/firestoreService';
import { validateItemInput } from '../utils/validation';

interface Props {
  open: boolean;
  editingItem: InventoryItem | null;
  onClose: () => void;
  onSave: (payload: ItemFormPayload, existing: InventoryItem | null) => Promise<void>;
  onDelete?: (item: InventoryItem) => Promise<void>;
}

const PRESET_PHOTOS = [
  { label: 'None', url: '' },
  { label: 'Camera', url: '/src/assets/images/item_camera_kit_1798527671275.jpg' },
  { label: 'Drill', url: '/src/assets/images/item_power_drill_1798527671654.jpg' },
  { label: 'Tent', url: '/src/assets/images/item_camping_tent_1798527671286.jpg' },
  { label: 'Projector', url: '/src/assets/images/item_projector_1798527671095.jpg' },
];

export const ItemModal: React.FC<Props> = ({ open, editingItem, onClose, onSave, onDelete }) => {
  const [name, setName] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Tools');
  const [location, setLocation] = useState('');
  const [condition, setCondition] = useState<ItemCondition>('Good');
  const [quantityTotal, setQuantityTotal] = useState('1');
  const [quantityAvailable, setQuantityAvailable] = useState('1');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setAssetCode(editingItem.assetCode);
      setCategory(editingItem.category);
      setLocation(editingItem.location);
      setCondition(editingItem.condition);
      setQuantityTotal(String(editingItem.quantityTotal));
      setQuantityAvailable(String(editingItem.quantityAvailable));
      setNotes(editingItem.notes);
      setImageUrl(editingItem.imageUrl);
    } else {
      setName('');
      setAssetCode('');
      setCategory('Tools');
      setLocation('');
      setCondition('Good');
      setQuantityTotal('1');
      setQuantityAvailable('1');
      setNotes('');
      setImageUrl('');
    }
    setError(null);
  }, [open, editingItem]);

  if (!open) return null;

  const handleTotalChange = (val: string) => {
    setQuantityTotal(val);
    if (!editingItem) {
      setQuantityAvailable(val);
    } else {
      const nextTotal = parseInt(val, 10);
      const curAvail = parseInt(quantityAvailable, 10);
      if (Number.isInteger(nextTotal) && Number.isInteger(curAvail) && curAvail > nextTotal) {
        setQuantityAvailable(String(Math.max(0, nextTotal)));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseInt(quantityTotal, 10);
    const avail = parseInt(quantityAvailable, 10);
    const validationErr = validateItemInput({
      name,
      quantityTotal: total,
      quantityAvailable: avail,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name,
          assetCode,
          category,
          location,
          condition,
          quantityTotal: total,
          quantityAvailable: avail,
          notes,
          imageUrl,
        },
        editingItem
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save item.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D0D5DD] dark:bg-[#334155]" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAECF0] dark:border-[#242E3A]">
          <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
            {editingItem ? 'Edit item' : 'Add inventory item'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Item name *
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.ITEM_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mirrorless Camera Kit"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Asset code
              </label>
              <input
                type="text"
                maxLength={LIMITS.ASSET_CODE_MAX}
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder="CAM-01"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Location / Shelf
              </label>
              <input
                type="text"
                maxLength={LIMITS.LOCATION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Shelf A2"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className={`${inputClass} px-3`}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ItemCondition)}
                className={`${inputClass} px-3`}
              >
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Total quantity *
              </label>
              <input
                type="number"
                min={LIMITS.QTY_MIN}
                max={LIMITS.QTY_MAX}
                value={quantityTotal}
                onChange={(e) => handleTotalChange(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
                Available now *
              </label>
              <input
                type="number"
                min={0}
                max={Math.max(1, parseInt(quantityTotal, 10) || 1)}
                value={quantityAvailable}
                onChange={(e) => setQuantityAvailable(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Thumbnail image
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_PHOTOS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    imageUrl === preset.url
                      ? 'bg-[#134E4A] dark:bg-[#0F766E] text-white border-[#134E4A] dark:border-[#0F766E]'
                      : 'bg-white dark:bg-[#1A222D] text-[#374151] dark:text-[#CBD5E1] border-[#D0D5DD] dark:border-[#334155] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1.5">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              maxLength={LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Included accessories, chargers, care instructions..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF] resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 pb-safe flex items-center justify-between gap-3">
            {editingItem && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(editingItem);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not delete item.');
                  } finally {
                    setSaving(false);
                  }
                }}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] text-sm font-medium text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : editingItem ? 'Save changes' : 'Add item'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

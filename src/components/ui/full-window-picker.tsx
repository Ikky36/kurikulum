import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  Check,
  CheckCheck,
  ChevronRight,
  Maximize2,
  Search,
  Trash2,
  X,
} from 'lucide-react';

export interface PickerOption {
  value: string;
  label: string;
  description?: string;
  code?: string;
  badge?: string;
  keywords?: string;
}

interface FullWindowPickerProps {
  title: string;
  description?: string;
  options: PickerOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  multiple?: boolean;
  placeholder?: string;
  emptyText?: string;
  searchPlaceholder?: string;
  columns?: 1 | 2 | 3;
  disabled?: boolean;
  className?: string;
  allowClear?: boolean;
  maxPreviewBadges?: number;
}

export const FullWindowPicker: React.FC<FullWindowPickerProps> = ({
  title,
  description,
  options,
  selectedValues,
  onChange,
  multiple = true,
  placeholder = 'Klik untuk memilih...',
  emptyText = 'Tidak ada pilihan tersedia.',
  searchPlaceholder = 'Cari pilihan...',
  columns = 2,
  disabled = false,
  className,
  allowClear = true,
  maxPreviewBadges = 6,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const selectedOptions = useMemo(
    () => options.filter((opt) => selectedSet.has(opt.value)),
    [options, selectedSet]
  );

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return options.filter((opt) => {
      if (showSelectedOnly && !selectedSet.has(opt.value)) return false;
      if (!q) return true;
      const hay = `${opt.code || ''} ${opt.label || ''} ${opt.description || ''} ${opt.badge || ''} ${opt.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, search, showSelectedOnly, selectedSet]);

  const handleToggleOption = (val: string) => {
    if (disabled) return;
    if (!multiple) {
      onChange([val]);
      setOpen(false);
      return;
    }
    if (selectedSet.has(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const handleSelectAllFiltered = () => {
    if (!multiple || disabled) return;
    const merged = new Set(selectedValues);
    filteredOptions.forEach((opt) => merged.add(opt.value));
    onChange(Array.from(merged));
  };

  const handleClearAll = () => {
    if (disabled) return;
    onChange([]);
  };

  const gridClass =
    columns === 1
      ? 'grid-cols-1'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 md:grid-cols-2';

  const previewBadges = selectedOptions.slice(0, maxPreviewBadges);
  const extraCount = Math.max(0, selectedOptions.length - maxPreviewBadges);

  return (
    <>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'group w-full rounded-lg border border-input bg-background px-3 py-2.5 text-left transition-colors',
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer hover:border-primary/60 hover:bg-muted/30 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {!multiple && selectedOptions.length > 0 ? (
              <div className="flex items-center gap-2 min-w-0">
                {selectedOptions[0].code && (
                  <Badge variant="secondary" className="shrink-0 font-mono text-xs">
                    {selectedOptions[0].code}
                  </Badge>
                )}
                <span className="text-sm font-medium text-foreground truncate">
                  {selectedOptions[0].label}
                </span>
              </div>
            ) : selectedOptions.length > 0 ? (
              <Badge variant="secondary" className="text-xs font-semibold">
                {selectedOptions.length} dipilih
              </Badge>
            ) : (
              <span className="text-sm text-muted-foreground truncate">{placeholder}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {allowClear && selectedOptions.length > 0 && !disabled && (
              <button
                type="button"
                title="Hapus pilihan"
                onClick={(e) => {
                  e.stopPropagation();
                  handleClearAll();
                }}
                className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
              <Maximize2 className="h-3 w-3" />
              <span className="hidden sm:inline">Pilih ({options.length})</span>
              <ChevronRight className="h-3 w-3 sm:hidden" />
            </span>
          </div>
        </div>

        {multiple && selectedOptions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {previewBadges.map((opt) => (
              <Badge
                key={opt.value}
                variant="outline"
                className="max-w-full text-xs font-normal bg-muted/40 pr-1 gap-1"
              >
                <span className="truncate max-w-[220px] sm:max-w-[300px]">
                  {opt.code ? `${opt.code} - ${opt.label}` : opt.label}
                </span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleOption(opt.value);
                    }}
                    className="rounded-full p-0.5 hover:bg-destructive/15 hover:text-destructive"
                    title="Hapus item ini"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </Badge>
            ))}
            {extraCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                +{extraCount} lainnya
              </Badge>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setSearch('');
            setShowSelectedOnly(false);
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-0.75rem)] sm:w-[96vw] md:w-[95vw] max-w-[1440px] h-[92dvh] max-h-[92dvh] flex flex-col p-3 sm:p-6 overflow-hidden">
          <DialogHeader className="flex-shrink-0 border-b pb-3 pr-8 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <DialogTitle className="text-base sm:text-xl font-bold">{title}</DialogTitle>
                {description && (
                  <DialogDescription className="text-xs sm:text-sm mt-0.5">
                    {description}
                  </DialogDescription>
                )}
              </div>
              <Badge variant="secondary" className="text-xs sm:text-sm px-2.5 py-1">
                {selectedValues.length} / {options.length} dipilih
              </Badge>
            </div>
          </DialogHeader>

          {/* Search & Bulk Action Toolbar */}
          <div className="flex-shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 py-2 border-b">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="pl-9 pr-8 h-9 text-sm"
                autoFocus
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {multiple && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant={showSelectedOnly ? 'default' : 'outline'}
                    className="h-9 text-xs"
                    onClick={() => setShowSelectedOnly((prev) => !prev)}
                  >
                    Terpilih ({selectedValues.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 text-xs gap-1"
                    disabled={filteredOptions.length === 0}
                    onClick={handleSelectAllFiltered}
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Pilih Semua
                  </Button>
                </>
              )}
              {allowClear && selectedValues.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-9 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                  onClick={handleClearAll}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Pilihan
                </Button>
              )}
            </div>
          </div>

          {/* Options Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto py-3 pr-1">
            {filteredOptions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground text-sm">
                <p>{options.length === 0 ? emptyText : 'Tidak ada pilihan yang cocok dengan pencarian.'}</p>
              </div>
            ) : (
              <div className={cn('grid gap-2.5', gridClass)}>
                {filteredOptions.map((opt) => {
                  const isSelected = selectedSet.has(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleToggleOption(opt.value)}
                      className={cn(
                        'w-full text-left rounded-lg border p-3 transition-all flex items-start gap-3',
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                          : 'border-border bg-card hover:bg-muted/50 hover:border-primary/40'
                      )}
                    >
                      <div
                        className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors',
                          multiple ? 'rounded' : 'rounded-full',
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-muted-foreground/40 bg-background'
                        )}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {opt.code && (
                            <Badge variant={isSelected ? 'default' : 'secondary'} className="font-mono text-xs">
                              {opt.code}
                            </Badge>
                          )}
                          <span className="text-sm font-medium text-foreground break-words">
                            {opt.label}
                          </span>
                          {opt.badge && (
                            <Badge variant="outline" className="text-[11px] ml-auto">
                              {opt.badge}
                            </Badge>
                          )}
                        </div>
                        {opt.description && (
                          <p className="text-xs text-muted-foreground leading-relaxed break-words">
                            {opt.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="flex-shrink-0 border-t pt-3 flex-row items-center justify-between gap-2">
            <span className="text-xs sm:text-sm text-muted-foreground">
              {selectedValues.length} pilihan aktif
            </span>
            <Button type="button" onClick={() => setOpen(false)} className="min-w-[120px]">
              Selesai
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
export default FullWindowPicker;

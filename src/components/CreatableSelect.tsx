import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

interface CreatableSelectProps {
  id?: string;
  value: string;
  options: string[];
  placeholder?: string;
  onChange: (val: string) => void;
  onAddOption: (newOpt: string) => void;
  className?: string;
}

export const CreatableSelect: React.FC<CreatableSelectProps> = ({
  id,
  value,
  options,
  placeholder = 'Select or type new...',
  onChange,
  onAddOption,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const trimmed = inputValue.trim();
  const filteredOptions = options.filter((opt) =>
    trimmed ? opt.toLowerCase().includes(trimmed.toLowerCase()) : true
  );
  const exactExists = options.some((opt) => opt.toLowerCase() === trimmed.toLowerCase());

  const commitValue = (raw: string) => {
    const clean = raw.trim();
    if (clean && !options.some((opt) => opt.toLowerCase() === clean.toLowerCase())) {
      onAddOption(clean);
    }
    onChange(clean);
    setInputValue(clean);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      // Auto-add typed new option to dropdown on Tab and allow normal focus progression
      if (trimmed && !exactExists) {
        onAddOption(trimmed);
      }
      onChange(trimmed);
      setOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitValue(inputValue);
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      setOpen(true);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={inputValue}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setInputValue(e.target.value);
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((v) => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          aria-label="Toggle options"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {filteredOptions.map((opt) => (
            <button
              key={opt}
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => {
                e.preventDefault();
                commitValue(opt);
              }}
              className={`flex w-full items-center px-3 py-1.5 text-left text-sm ${
                opt.toLowerCase() === value.toLowerCase()
                  ? 'bg-blue-50 font-medium text-blue-800'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {opt}
            </button>
          ))}

          {trimmed && !exactExists && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => {
                e.preventDefault();
                commitValue(trimmed);
              }}
              className="flex w-full items-center gap-1.5 border-t border-slate-100 px-3 py-1.5 text-left text-xs font-medium text-blue-700 hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add &ldquo;{trimmed}&rdquo; (or press Tab)
            </button>
          )}
        </div>
      )}
    </div>
  );
};

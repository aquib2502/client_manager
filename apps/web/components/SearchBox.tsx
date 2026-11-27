"use client";

import { Search, X } from "./icons";
import { useEffect, useState } from "react";

/** Text box that reports its value 250 ms after the user stops typing. */
export function SearchBox({
  onChange,
  placeholder = "Search name or phone",
}: {
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => onChange(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text, onChange]);

  return (
    <div className="relative">
      <label className="block">
        <span className="sr-only">Search</span>
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle"
        />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          enterKeyHint="search"
          className="field pr-11 pl-11 [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setText("")}
          className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-subtle hover:text-ink"
        >
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}

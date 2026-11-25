"use client";

import { Search } from "lucide-react";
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
    <label className="relative block">
      <span className="sr-only">Search</span>
      <Search
        size={18}
        aria-hidden
        className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
      />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="h-12 w-full rounded-xl border-0 bg-white pr-3 pl-10 text-base text-slate-900"
      />
    </label>
  );
}

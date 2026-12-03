"use client";

import { DM_Sans, Rubik } from "next/font/google";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const rubik = Rubik({ subsets: ["latin"], variable: "--font-rubik" });

type SelectionBoxProps = {
  title: string;
  options: string[];
  selectedOptions: string[];
  onSelectionChange: (selected: string[]) => void;
};

export default function SelectionBox({
  title,
  options,
  selectedOptions,
  onSelectionChange,
}: SelectionBoxProps) {
  const toggleOption = (option: string) => {
    const next = selectedOptions.includes(option)
      ? selectedOptions.filter((item) => item !== option)
      : [...selectedOptions, option];
    onSelectionChange(next);
  };

  return (
    <div
      className="mb-6 first:border-t-0 border-black pt-4"
      style={
        {
          "--font-rubik": rubik.style.fontFamily,
          "--font-dm-sans": dmSans.style.fontFamily,
        } as React.CSSProperties
      }
    >
      <div className="flex justify-between items-center mb-3">
        <h3
          className="font-sans font-semibold text-gray-900 text-xl"
          style={{ fontFamily: "var(--font-dm-sans)" }}
        >
          {title}
        </h3>
        <button
          onClick={() => onSelectionChange([])}
          className="cursor-pointer flex items-center justify-center font-bold text-[#3B9A9A]"
          style={{ fontFamily: "var(--font-rubik)" }}
        >
          Clear
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = selectedOptions.includes(option);

          return (
            <button
              key={option}
              type="button"
              onClick={() => toggleOption(option)}
              style={{ fontFamily: "var(--font-rubik)" }}
              className={`
                px-4 py-2 min-h-[40px] max-w-full leading-tight text-center text-[13px] relative cursor-pointer border rounded-[20px] text-sm transition-colors
                ${
                  isSelected
                    ? "bg-[#3B9A9A] text-white border-[#D9D9D9]"
                    : "bg-white text-[#3B9A9A] border-[#B4B4B4] hover:bg-gray-50"
                }
              `}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
